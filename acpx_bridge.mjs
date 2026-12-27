// Node-Bridge für ACP-Agenten über das npm-Paket `acpx` (A21).
//
// Liest einen Request als JSON von stdin und gibt normalisierte JSON-Events
// (NDJSON) auf stdout aus. Permission-Requests werden über `acpx_policy.py`
// serverseitig gegen die A12-Allowlist geprüft; es gibt kein pauschales
// Auto-Approve. Die Bridge läuft in der Prozessgruppe des Python-Adapters,
// damit Timeout/Abbruch (A17) auch den Agentenprozess zuverlässig beendet.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function readInput() {
  const raw = readFileSync(0, 'utf8');
  return raw.trim() ? JSON.parse(raw) : {};
}

function emit(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function safeMessage(err) {
  if (!err) return 'Unbekannter ACP-Fehler';
  if (typeof err === 'string') return err;
  const msg = err.message || String(err);
  return String(msg).slice(0, 800);
}

function decidePermission(input, request) {
  const script = input.policyScript || path.join(HERE, 'acpx_policy.py');
  const payload = JSON.stringify({
    baseDir: input.baseDir || process.cwd(),
    permissions: input.permissions || {},
    toolCall: (request && request.raw && request.raw.toolCall) || {},
  });
  try {
    const proc = spawnSync('python3', [script], {
      cwd: input.baseDir || process.cwd(),
      input: payload,
      encoding: 'utf8',
      timeout: 8000,
      env: process.env,
    });
    if (proc.status !== 0) throw new Error('policy exit');
    const decision = JSON.parse((proc.stdout || '').trim().split('\n').pop() || '{}');
    if (!decision || decision.allowed !== true) {
      return {
        allowed: false,
        decision: { outcome: 'reject_once' },
        action: decision.action || 'tool',
        code: decision.code || 'PERMISSION_DENIED',
        reason: decision.reason || 'Aktion im Agentenmodus nicht erlaubt',
        resource: decision.resource || null,
      };
    }
    return {
      allowed: true,
      decision: { outcome: 'allow_once' },
      action: decision.action || 'tool',
      code: decision.code || null,
      reason: null,
      resource: decision.resource || null,
    };
  } catch {
    return {
      allowed: false,
      decision: { outcome: 'reject_once' },
      action: 'tool',
      code: 'PERMISSION_DENIED',
      reason: 'Permission-Prüfung fehlgeschlagen (fail-closed)',
      resource: null,
    };
  }
}

function buildRuntime(input, policyState) {
  return Promise.all([
    import('acpx/runtime'),
    import('acpx/agent-registry'),
  ]).then(([runtimeMod, registryMod]) => {
    const { createAcpRuntime, createRuntimeStore } = runtimeMod;
    const { createAgentRegistry } = registryMod;
    const agent = String(input.agent || 'pi').trim().toLowerCase() || 'pi';
    const overrides = {};
    if (input.cliPath) overrides[agent] = String(input.cliPath);
    const registry = createAgentRegistry({ overrides });
    const stateDir = input.stateDir || path.join(input.baseDir || '.', '.rhcharting', 'acpx_state');
    const store = createRuntimeStore({ stateDir });
    const envAllow = [
      'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE',
      'TERM', 'TMPDIR', 'TMP', 'TEMP', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
      'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'NODE_PATH', 'NPM_CONFIG_CACHE',
    ];
    const agentProcessEnv = {};
    if (input.baseUrl) {
      if (agent === 'claude') agentProcessEnv.ANTHROPIC_BASE_URL = String(input.baseUrl);
      else agentProcessEnv.OPENAI_BASE_URL = String(input.baseUrl);
    }
    if (input.apiKey) {
      if (agent === 'claude') agentProcessEnv.ANTHROPIC_API_KEY = String(input.apiKey);
      else agentProcessEnv.OPENAI_API_KEY = String(input.apiKey);
    }
    const runtime = createAcpRuntime({
      cwd: input.baseDir || process.cwd(),
      sessionStore: store,
      agentRegistry: registry,
      permissionMode: 'deny-all',
      nonInteractivePermissions: 'deny',
      agentProcessEnvAllow: envAllow,
      ...(Object.keys(agentProcessEnv).length ? { agentProcessEnv } : {}),
      async onPermissionRequest(request) {
        const result = decidePermission(input, request);
        policyState.decisions.push(result);
        const callId = request && request.raw && request.raw.toolCall
          ? request.raw.toolCall.toolCallId : null;
        emit({
          type: 'permission',
          callId: callId || undefined,
          permission: {
            action: result.action,
            message: result.allowed
              ? 'ACP-Berechtigung serverseitig erlaubt'
              : result.reason,
            decision: result.allowed ? 'allowed' : 'denied',
            code: result.code,
            resource: result.resource,
          },
          message: result.reason || 'ACP-Berechtigung erlaubt',
        });
        return result.decision;
      },
    });
    return { runtime, agent };
  });
}

function readAttachments(input) {
  const out = [];
  for (const item of Array.isArray(input.attachments) ? input.attachments : []) {
    const p = typeof item === 'string' ? item : (item && item.path);
    if (!p) continue;
    try {
      const mediaType = (item && item.mimeType) || 'image/png';
      const data = readFileSync(p).toString('base64');
      out.push({ mediaType, data, optional: true });
    } catch {
      // Fehlende Dateien werden vom Python-Adapter bereits vorab gemeldet.
    }
  }
  return out;
}

async function runPrompt(input) {
  const policyState = { decisions: [] };
  const { runtime, agent } = await buildRuntime(input, policyState);
  try {
    const sessionId = String(input.sessionId || '').trim();
    if (!sessionId) throw new Error('Session-ID fehlt');
    const sessionKey = `rh-${sessionId}-${agent}`;
    const handle = await runtime.ensureSession({
      sessionKey,
      agent,
      mode: 'persistent',
      cwd: input.baseDir || process.cwd(),
    });
    emit({
      type: 'session',
      sessionId,
      agentSessionId: handle.agentSessionId || handle.backendSessionId || null,
    });
    const requestId = `rh-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const turn = runtime.startTurn({
      handle,
      text: String(input.prompt || ''),
      mode: 'prompt',
      requestId,
      attachments: readAttachments(input),
    });
    const toolMeta = new Map();
    for await (const event of turn.events) {
      if (!event) continue;
      if (event.type === 'text_delta' && event.stream === 'thought') continue;
      if (event.type === 'tool_call' || event.type === 'tool_call_update') {
        const id = event.toolCallId;
        if (id) {
          const prev = toolMeta.get(id) || {};
          const merged = { ...prev, ...event };
          if (!merged.title && prev.title) merged.title = prev.title;
          if (!merged.kind && prev.kind) merged.kind = prev.kind;
          if (!merged.rawInput && prev.rawInput) merged.rawInput = prev.rawInput;
          toolMeta.set(id, merged);
          emit(merged);
          continue;
        }
      }
      emit(event);
    }
    let result;
    try {
      result = await turn.result;
    } catch (err) {
      emit({ type: 'error', code: 'ACP_ERROR', message: safeMessage(err) });
      return;
    }
    if (result && result.status === 'completed') {
      emit({ type: 'done', status: 'ok', stopReason: result.stopReason || null });
    } else if (result && result.status === 'cancelled') {
      emit({ type: 'error', code: 'CANCELLED', message: 'ACP-Auftrag abgebrochen' });
    } else {
      const err = (result && result.error) || {};
      const message = err.message || 'ACP-Auftrag fehlgeschlagen';
      const code = err.code === 'PERMISSION_DENIED' ? 'PERMISSION_DENIED' : 'ACP_ERROR';
      emit({ type: 'error', code, message: String(message).slice(0, 800) });
    }
  } finally {
    try { await runtime.shutdown(); } catch { /* ignore */ }
  }
}

async function runDelete(input) {
  const policyState = { decisions: [] };
  const { runtime, agent } = await buildRuntime(input, policyState);
  try {
    const sessionId = String(input.sessionId || '').trim();
    if (!sessionId) {
      emit({ ok: false, message: 'Ungültige Session-ID' });
      return;
    }
    const sessionKey = `rh-${sessionId}-${agent}`;
    const handle = await runtime.findSession({ sessionKey, agent });
    if (!handle) {
      emit({ ok: true, message: 'Keine ACP-Session gespeichert' });
      return;
    }
    await runtime.close({ handle, reason: 'Chat geleert', discardPersistentState: true });
    emit({ ok: true, message: 'ACP-Session gelöscht' });
  } catch (err) {
    emit({ ok: false, message: safeMessage(err) });
  } finally {
    try { await runtime.shutdown(); } catch { /* ignore */ }
  }
}

async function main() {
  let input;
  try {
    input = readInput();
  } catch {
    emit({ type: 'error', code: 'ACPX_CONFIG', message: 'Ungültige Bridge-Anfrage' });
    return;
  }
  const op = input.op || 'prompt';
  try {
    if (op === 'delete') {
      await runDelete(input);
    } else {
      await runPrompt(input);
    }
  } catch (err) {
    const message = safeMessage(err);
    if (/Cannot find package|ERR_MODULE_NOT_FOUND/i.test(message)) {
      emit({
        type: 'error',
        code: 'ACPX_MISSING',
        message: 'acpx nicht installiert – im Projektordner `npm install` ausführen',
      });
    } else {
      emit({ type: 'error', code: 'ADAPTER_UNAVAILABLE', message });
    }
  }
}

main().catch((err) => {
  emit({ type: 'error', code: 'ADAPTER_UNAVAILABLE', message: safeMessage(err) });
});
