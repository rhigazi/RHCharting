// Eingebetteter Agent-Dialog (A4) – Chat-Panel-Controller, DOM-unabhängig testbar.

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderProgressHtml(progress) {
  if (!progress) return '';
  const sec = Math.max(0, Math.floor((Date.now() - (progress.startedAt || Date.now())) / 1000));
  const label = String(progress.label || 'Agent arbeitet …');
  const parts = [`${label} · ${sec}s`];
  const timeoutSeconds = Number(progress.timeoutSeconds);
  if (Number.isFinite(timeoutSeconds) && timeoutSeconds > 0) {
    const remaining = Math.max(0, Math.floor(timeoutSeconds - sec));
    if (sec >= timeoutSeconds * 0.8) {
      parts.push(`noch ${remaining}s – Abbrechen möglich`);
    } else if (sec >= 20) {
      parts.push('läuft noch');
    }
  } else if (sec >= 20) {
    parts.push('läuft noch');
  }
  if (progress.lastTool && progress.lastTool.name) {
    parts.push(`letzter Schritt: ${progress.lastTool.name}`);
  }
  return `<div class="chat-msg chat-progress" data-role="progress" aria-live="polite">`
    + `<span class="chat-spinner" aria-hidden="true"></span>`
    + `<span class="chat-tag">Arbeitet</span> `
    + `<span class="chat-progress-text">${escapeHtml(parts.join(' · '))}</span></div>`;
}

export function renderChatItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => {
    const role = String(item.role || 'assistant');
    if (role === 'status') {
      return `<div class="chat-msg chat-tool" data-role="status"><span class="chat-tag">Status</span> `
        + `${escapeHtml(item.text || '')}</div>`;
    }
    if (role === 'progress') {
      return renderProgressHtml(item);
    }
    if (role === 'tool') {
      const label = item.name || 'Tool';
      const status = item.status || 'running';
      return `<div class="chat-msg chat-tool" data-role="tool"><span class="chat-tag">Tool</span> `
        + `${escapeHtml(label)} <span class="chat-tool-status">${escapeHtml(status)}</span></div>`;
    }
    if (role === 'attachment') {
      const a = (item.attachment && typeof item.attachment === 'object') ? item.attachment : item;
      const sent = a.sent !== false && a.status !== 'missing' && a.status !== 'unsupported';
      const kindLabel = a.kind === 'focus' ? 'Fokus-Ausschnitt' : 'Vollchart';
      const details = [];
      if (a.width && a.height) details.push(`${a.width}×${a.height} px`);
      if (a.capturedAt) details.push(String(a.capturedAt));
      if (a.fallback) details.push('Fallback');
      const summary = sent
        ? `Bild gesendet: ${kindLabel}${details.length ? ' · ' + details.join(' · ') : ''}`
        : `Kein Bild gesendet${a.reason ? ' · ' + a.reason : ''}`;
      const thumb = (sent && typeof a.previewUrl === 'string' && a.previewUrl.startsWith('/'))
        ? `<img class="chat-attachment-thumb" src="${escapeHtml(a.previewUrl)}" alt="Gesendetes Bild">`
        : '';
      return `<div class="chat-msg chat-attachment" data-role="attachment" data-sent="${sent ? 'true' : 'false'}"`
        + ` data-kind="${escapeHtml(a.kind || 'none')}"><span class="chat-tag">Bild</span> `
        + `${escapeHtml(summary)}${thumb}</div>`;
    }
    if (role === 'permission') {
      return `<div class="chat-msg chat-permission" data-role="permission"><span class="chat-tag">Berechtigung</span> `
        + `${escapeHtml(item.text || item.message || 'Berechtigung erforderlich')}</div>`;
    }
    if (role === 'error') {
      return `<div class="chat-msg chat-error" data-role="error"><span class="chat-tag">Fehler</span> `
        + `${escapeHtml(item.text || item.message || 'Unbekannter Fehler')}</div>`;
    }
    const tag = role === 'user' ? 'Du' : 'Agent';
    return `<div class="chat-msg chat-${escapeHtml(role)}" data-role="${escapeHtml(role)}">`
      + `<span class="chat-tag">${tag}</span> <span class="chat-text">${escapeHtml(item.text || '')}</span></div>`;
  }).join('');
}

export function historyToItems(entries) {
  const out = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== 'object') continue;
    const role = entry.role;
    if (role === 'user' || role === 'assistant') out.push({ role, text: entry.text || '' });
    else if (role === 'tool') out.push({ role: 'tool', name: entry.name, status: entry.status });
    else if (role === 'attachment') out.push({ role: 'attachment', attachment: entry.attachment || entry });
    else if (role === 'status') out.push({ role: 'status', text: entry.text || '' });
    else if (role === 'permission') out.push({ role: 'permission', text: entry.message || entry.text || '' });
    else if (role === 'error') out.push({ role: 'error', text: entry.message || entry.text || '' });
  }
  return out;
}

export function chatPopoutUrl({ datasetId, baseUrl = '/chat.html' } = {}) {
  const ds = typeof datasetId === 'string' ? datasetId.trim() : '';
  if (!ds) return baseUrl;
  const sep = baseUrl.includes('?') ? '&' : '?';
  return baseUrl + sep + 'dataset=' + encodeURIComponent(ds);
}

export function openChatPopout({
  windowImpl = (typeof window !== 'undefined' ? window : null),
  datasetId,
  baseUrl = '/chat.html',
  onBlocked,
} = {}) {
  const url = chatPopoutUrl({ datasetId, baseUrl });
  let win = null;
  try {
    if (!windowImpl || typeof windowImpl.open !== 'function') throw new Error('window.open nicht verfügbar');
    win = windowImpl.open(url, 'rhcharting-chat', 'popup=yes,width=520,height=760,noopener=no');
  } catch {
    win = null;
  }
  if (!win || win.closed) {
    const message = 'Chat-Fenster wurde vom Browser blockiert. Bitte Pop-ups für diese Seite erlauben '
      + 'und erneut öffnen (oder den Chat im Chart-Tab weiter nutzen).';
    if (typeof onBlocked === 'function') onBlocked(message);
    return { ok: false, blocked: true, url, message };
  }
  try { if (typeof win.focus === 'function') win.focus(); } catch { /* ignore */ }
  return { ok: true, blocked: false, url, window: win };
}

export function createChatPanel({ fetchImpl, EventSourceCtor, elements, datasetId, apiBase = '/api/chat', syncChannel = null }) {
  const els = elements || {};
  const state = {
    items: [], busy: false, sessionId: null, source: null, progress: null,
    timeoutSeconds: null, jobId: null,
  };
  let currentAssistant = null;
  let progressTimer = null;
  let epoch = 0;

  const setStatus = (text, tone = '') => {
    const el = els.status;
    if (!el) return;
    el.textContent = text;
    if (el.classList) {
      el.classList.remove('ok', 'warn', 'err');
      if (tone) el.classList.add(tone);
    }
  };
  const paintSession = () => {
    const el = els.session;
    if (!el) return;
    el.textContent = state.sessionId ? ('Session: ' + state.sessionId.slice(0, 16) + '…') : 'Neue Session';
  };
  const render = () => {
    if (els.log) {
      els.log.innerHTML = renderChatItems(state.items) + renderProgressHtml(state.progress);
    }
    if (els.log && typeof els.log.scrollTop === 'number') els.log.scrollTop = els.log.scrollHeight || 0;
  };
  const progressStatusText = () => {
    if (!state.progress) return '';
    const sec = Math.max(0, Math.floor((Date.now() - (state.progress.startedAt || Date.now())) / 1000));
    return `${state.progress.label || 'Agent arbeitet …'} · ${sec}s`;
  };
  const stopProgressTimer = () => {
    if (progressTimer !== null) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
  };
  const ensureProgressTimer = () => {
    if (progressTimer !== null) return;
    progressTimer = setInterval(() => {
      if (!state.progress) { stopProgressTimer(); return; }
      render();
      const status = progressStatusText();
      if (status) setStatus(status);
    }, 500);
  };
  const startProgress = (label = 'Anfrage wird gesendet …') => {
    state.progress = {
      label, startedAt: Date.now(), timeoutSeconds: state.timeoutSeconds, lastTool: null,
    };
    ensureProgressTimer();
    setStatus(label);
    render();
  };
  const updateProgress = (label) => {
    if (!state.progress) startProgress(label);
    else state.progress.label = String(label || state.progress.label);
    setStatus(progressStatusText());
    render();
  };
  const finishProgress = () => {
    stopProgressTimer();
    state.progress = null;
    render();
  };
  const setBusy = (busy) => {
    state.busy = !!busy;
    if (els.send) els.send.disabled = !!busy;
    if (els.cancel) els.cancel.disabled = !busy;
  };
  const closeSource = () => {
    if (state.source && typeof state.source.close === 'function') {
      try { state.source.close(); } catch { /* ignore */ }
    }
    state.source = null;
  };
  const resetLocalChat = (message = 'Chat geleert – Session gelöscht', tone = 'ok') => {
    epoch += 1;
    stopProgressTimer();
    state.progress = null;
    currentAssistant = null;
    closeSource();
    state.items = [];
    state.sessionId = null;
    state.jobId = null;
    state.busy = false;
    if (els.send) els.send.disabled = false;
    if (els.cancel) els.cancel.disabled = true;
    setStatus(message, tone);
    paintSession();
    render();
  };
  const SYNC_KEY = 'rhcharting-chat-clear';
  let sync = syncChannel;
  let ownsSync = false;
  if (!sync && typeof BroadcastChannel === 'function' && typeof window !== 'undefined') {
    try {
      sync = new BroadcastChannel('rhcharting-chat');
      ownsSync = true;
    } catch { sync = null; }
  }
  const onSyncMessage = (ev) => {
    const data = (ev && typeof ev === 'object' && 'data' in ev) ? ev.data : ev;
    if (!data || data.type !== 'clear') return;
    resetLocalChat();
  };
  if (sync) {
    if (typeof sync.addEventListener === 'function') sync.addEventListener('message', onSyncMessage);
    else sync.onmessage = onSyncMessage;
  }
  let onStorage = null;
  if (typeof window !== 'undefined' && window && typeof window.addEventListener === 'function') {
    onStorage = (ev) => { if (ev && ev.key === SYNC_KEY) resetLocalChat(); };
    window.addEventListener('storage', onStorage);
  }
  const notifyCleared = () => {
    const msg = { type: 'clear', at: Date.now() };
    if (sync && typeof sync.postMessage === 'function') {
      try { sync.postMessage(msg); } catch { /* ignore */ }
    }
    try {
      if (typeof localStorage !== 'undefined' && localStorage
          && typeof localStorage.setItem === 'function') {
        localStorage.setItem(SYNC_KEY, String(msg.at));
      }
    } catch { /* ignore */ }
  };
  const readPermissions = () => ({
    read: els.permRead ? !!els.permRead.checked : true,
    write: els.permWrite ? !!els.permWrite.checked : false,
    execute: els.permExecute ? !!els.permExecute.checked : false,
  });
  const readFocusMode = () => !!(els.focusMode && els.focusMode.checked);
  const applyPermissions = (perms) => {
    if (!perms) return;
    if (els.permRead) els.permRead.checked = !!perms.read;
    if (els.permWrite) els.permWrite.checked = !!perms.write;
    if (els.permExecute) els.permExecute.checked = !!perms.execute;
  };

  const handleEvent = (ev) => {
    if (!ev || typeof ev !== 'object') return;
    if (ev.sessionId) {
      state.sessionId = ev.sessionId;
      paintSession();
    }
    switch (ev.type) {
      case 'session':
        state.sessionId = ev.sessionId || state.sessionId;
        paintSession();
        break;
      case 'status': {
        updateProgress(String(ev.text || 'Agent arbeitet …'));
        break;
      }
      case 'text': {
        const text = String(ev.text || '');
        if (!currentAssistant) {
          currentAssistant = { role: 'assistant', text };
          state.items.push(currentAssistant);
        } else {
          currentAssistant.text += text;
        }
        render();
        break;
      }
      case 'tool':
        currentAssistant = null;
        state.items.push({ role: 'tool', name: ev.name, status: ev.status });
        if (state.progress) {
          state.progress.lastTool = { name: ev.name || 'Tool', status: ev.status || 'running' };
        }
        render();
        break;
      case 'attachment':
        currentAssistant = null;
        state.items.push({ role: 'attachment', attachment: ev.attachment || ev });
        render();
        break;
      case 'permission': {
        currentAssistant = null;
        const msg = ev.message || (ev.permission && ev.permission.message) || 'Berechtigung erforderlich';
        state.items.push({ role: 'permission', text: msg });
        setStatus('Berechtigung erforderlich – Session bleibt offen', 'warn');
        render();
        break;
      }
      case 'error':
        currentAssistant = null;
        state.items.push({ role: 'error', text: ev.message || ev.code || 'Fehler' });
        setStatus('Fehler: ' + (ev.message || ev.code || 'unbekannt'), 'err');
        render();
        break;
      case 'done':
        currentAssistant = null;
        state.jobId = null;
        finishProgress();
        setBusy(false);
        if (ev.status === 'permission_required') setStatus('Berechtigung erforderlich – Session bleibt offen', 'warn');
        else if (ev.status === 'timeout') setStatus('Zeitüberschreitung – Antwort unvollständig', 'warn');
        else if (ev.status === 'cancelled') setStatus('Abgebrochen – Antwort unvollständig', 'warn');
        else if (ev.status === 'error') setStatus('Fehler bei der Agent-Antwort', 'err');
        else setStatus('Bereit', 'ok');
        closeSource();
        break;
      default:
        break;
    }
  };

  const loadConfig = async () => {
    try {
      const resp = await fetchImpl(apiBase + '/config', { cache: 'no-store', credentials: 'same-origin' });
      if (!resp || !resp.ok) {
        setStatus('Chat nicht erreichbar (Anmeldung/Chart-Tab prüfen).', 'warn');
        return null;
      }
      const body = await resp.json();
      if (!body || body.ok !== true) {
        setStatus('Chat-Konfiguration ungültig.', 'warn');
        return null;
      }
      state.sessionId = body.sessionId || null;
      state.permissions = body.permissions || {};
      if (Number.isFinite(Number(body.timeoutSeconds))) {
        state.timeoutSeconds = Number(body.timeoutSeconds);
      }
      applyPermissions(state.permissions);
      paintSession();
      return body;
    } catch {
      setStatus('Chat nicht erreichbar (Server/Chart-Tab prüfen).', 'warn');
      return null;
    }
  };

  const loadHistory = async () => {
    try {
      const resp = await fetchImpl(apiBase + '/history?limit=50', { cache: 'no-store' });
      if (!resp || !resp.ok) return [];
      const body = await resp.json();
      if (!body || body.ok !== true) return [];
      state.items = historyToItems(body.entries || []);
      render();
      return body.entries || [];
    } catch {
      return [];
    }
  };

  const send = async (messageArg) => {
    if (state.busy) return { ok: false, error: { code: 'BUSY', message: 'Nachricht läuft bereits' } };
    const input = els.input;
    const message = String(messageArg != null ? messageArg : (input && input.value) || '').trim();
    if (!message) {
      setStatus('Bitte eine Nachricht eingeben.', 'warn');
      return { ok: false, error: { code: 'EMPTY', message: 'Nachricht leer' } };
    }
    if (messageArg == null && input) input.value = '';
    const permissions = readPermissions();
    const focus = readFocusMode();
    const myEpoch = epoch;
    state.items.push({ role: 'user', text: message });
    currentAssistant = null;
    setBusy(true);
    startProgress('Anfrage wird an den Agenten gesendet …');
    let body = null;
    try {
      const resp = await fetchImpl(apiBase + '/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, dataset: datasetId || null, permissions, focus }),
        credentials: 'same-origin',
      });
      body = await resp.json().catch(() => ({}));
      if (!resp.ok || !body || body.ok !== true) {
        const errMsg = (body && body.error && body.error.message) || ('HTTP ' + (resp.status || '?'));
        finishProgress();
        state.items.push({ role: 'error', text: errMsg });
        setBusy(false);
        setStatus('Fehler: ' + errMsg, 'err');
        render();
        return body && typeof body === 'object' ? body : { ok: false };
      }
    } catch (err) {
      finishProgress();
      const errMsg = 'Netzwerkfehler: ' + (err && err.message ? err.message : String(err));
      state.items.push({ role: 'error', text: errMsg });
      setBusy(false);
      setStatus(errMsg, 'err');
      render();
      return { ok: false, error: { code: 'NETWORK', message: String(err) } };
    }
    if (myEpoch !== epoch) {
      return { ok: false, error: { code: 'CLEARED', message: 'Chat wurde geleert' } };
    }
    if (body.sessionId) {
      state.sessionId = body.sessionId;
      paintSession();
    }
    state.jobId = body.jobId || null;
    if (typeof EventSourceCtor === 'function') {
      const url = apiBase + '/events?job=' + encodeURIComponent(body.jobId || '');
      const source = new EventSourceCtor(url);
      state.source = source;
      const onChat = (ev) => {
        if (myEpoch !== epoch || state.source !== source) return;
        try { handleEvent(JSON.parse(ev.data)); } catch { /* ignore */ }
      };
      if (typeof source.addEventListener === 'function') source.addEventListener('chat', onChat);
      else source.onmessage = onChat;
      source.onerror = () => {
        if (state.source !== source) return;
        if (!state.busy) return;
        closeSource();
        finishProgress();
        setBusy(false);
        state.items.push({ role: 'error', text: 'Verbindung zum Agent-Stream getrennt.' });
        setStatus('Verbindung zum Agent-Stream getrennt.', 'err');
        render();
      };
    }
    return body;
  };

  const resetSession = async () => {
    try {
      const resp = await fetchImpl(apiBase + '/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
        credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && body && body.ok) {
        state.sessionId = body.sessionId || null;
        state.items.push({ role: 'permission', text: 'Neue Agent-Session gestartet.' });
        setStatus('Neue Session bereit', 'ok');
        paintSession();
        render();
        return body;
      }
    } catch { /* ignore */ }
    return null;
  };

  const openClearDialog = () => {
    const dlg = els.clearDialog;
    if (!dlg) return false;
    if (typeof dlg.showModal === 'function') {
      try { if (!dlg.open) dlg.showModal(); } catch { /* ignore */ }
    } else if (typeof dlg.setAttribute === 'function') {
      dlg.setAttribute('open', '');
    }
    return true;
  };
  const closeClearDialog = () => {
    const dlg = els.clearDialog;
    if (!dlg) return;
    if (typeof dlg.close === 'function') {
      try { dlg.close(); } catch { /* ignore */ }
    } else if (typeof dlg.removeAttribute === 'function') {
      dlg.removeAttribute('open');
    }
  };
  const clearChat = async ({ includeLog = false } = {}) => {
    try {
      const resp = await fetchImpl(apiBase + '/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeLog: !!includeLog }),
        credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp || !resp.ok || !body || body.ok !== true) {
        const errMsg = (body && body.error && body.error.message) || ('HTTP ' + ((resp && resp.status) || '?'));
        finishProgress();
        setBusy(false);
        setStatus('Fehler beim Leeren: ' + errMsg, 'err');
        return body && typeof body === 'object' ? body : { ok: false };
      }
      const warnings = Array.isArray(body.warnings) ? body.warnings.filter(Boolean) : [];
      const text = warnings.length
        ? 'Chat geleert – Session gelöscht (Warnung: ' + warnings.join('; ') + ')'
        : 'Chat geleert – Session gelöscht';
      resetLocalChat(text, warnings.length ? 'warn' : 'ok');
      notifyCleared();
      return body;
    } catch (err) {
      finishProgress();
      setBusy(false);
      setStatus('Fehler beim Leeren: ' + (err && err.message ? err.message : String(err)), 'err');
      return { ok: false, error: { code: 'NETWORK', message: String(err) } };
    }
  };
  const cancel = async () => {
    const jobId = state.jobId;
    if (!state.busy || !jobId) return { ok: false, error: { code: 'NO_JOB', message: 'Kein laufender Auftrag' } };
    try {
      const resp = await fetchImpl(apiBase + '/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId }),
        credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp || !resp.ok || !body || body.ok !== true) {
        const errMsg = (body && body.error && body.error.message) || ('HTTP ' + ((resp && resp.status) || '?'));
        setStatus('Abbruch fehlgeschlagen: ' + errMsg, 'err');
        return body && typeof body === 'object' ? body : { ok: false };
      }
      setStatus('Abbruch angefordert …', 'warn');
      return body;
    } catch (err) {
      setStatus('Abbruch fehlgeschlagen: ' + (err && err.message ? err.message : String(err)), 'err');
      return { ok: false, error: { code: 'NETWORK', message: String(err) } };
    }
  };

  const cancelClear = () => { closeClearDialog(); };
  const confirmClear = async () => {
    const includeLog = !!(els.clearIncludeLog && els.clearIncludeLog.checked);
    const res = await clearChat({ includeLog });
    closeClearDialog();
    return res;
  };

  const dispose = () => {
    stopProgressTimer();
    closeSource();
    if (sync) {
      if (typeof sync.removeEventListener === 'function') {
        try { sync.removeEventListener('message', onSyncMessage); } catch { /* ignore */ }
      } else if (sync.onmessage === onSyncMessage) {
        sync.onmessage = null;
      }
      if (ownsSync && typeof sync.close === 'function') {
        try { sync.close(); } catch { /* ignore */ }
      }
    }
    if (onStorage && typeof window !== 'undefined' && window
        && typeof window.removeEventListener === 'function') {
      try { window.removeEventListener('storage', onStorage); } catch { /* ignore */ }
    }
  };

  return {
    state, send, cancel, handleEvent, loadConfig, loadHistory, resetSession,
    clearChat, openClearDialog, closeClearDialog, cancelClear, confirmClear,
    setStatus, render, closeSource, dispose,
    get busy() { return state.busy; },
  };
}

export function createKiConfigDialog({
  fetchImpl,
  elements,
  onSaved,
} = {}) {
  const els = elements || {};
  const apiBase = '/api/chat';
  const state = { loaded: null, busy: false, lastTest: null };
  const text = (el, value) => { if (el) el.textContent = String(value == null ? '' : value); };
  const valueOf = (el, fallback = '') => (el && typeof el.value === 'string' ? el.value : fallback);
  const checked = (el) => !!(el && el.checked);
  const setStatus = (message, tone = '') => {
    if (!els.status) return;
    els.status.textContent = String(message || '');
    if (els.status.classList) {
      els.status.classList.remove('ok', 'warn', 'err');
      if (tone) els.status.classList.add(tone);
    }
  };
  const setDialogOpen = (open) => {
    const dlg = els.dialog;
    if (!dlg) return;
    if (open) {
      if (typeof dlg.showModal === 'function') {
        try { if (!dlg.open) dlg.showModal(); } catch { /* ignore */ }
      } else if (typeof dlg.setAttribute === 'function') {
        dlg.setAttribute('open', '');
      }
    } else if (typeof dlg.close === 'function') {
      try { dlg.close(); } catch { /* ignore */ }
    } else if (typeof dlg.removeAttribute === 'function') {
      dlg.removeAttribute('open');
    }
  };
  const renderSummary = (body) => {
    if (!els.summary || !body || !body.active) return;
    const active = body.active;
    const parts = [
      `Adapter: ${active.adapterLabel || active.adapter || '–'}`,
      `Agent: ${active.agent || active.agentLabel || '–'}`,
      `Provider: ${active.provider || '–'}`,
      `Modell: ${active.model || '–'}`,
      `Timeout: ${active.timeoutSeconds != null ? active.timeoutSeconds + ' s' : '–'}${active.timeoutFromEnv ? ' (ENV)' : ''}`,
      `Bild: ${active.supportsImages ? 'ja' : 'nein'}${active.supportsImagesReason ? ' (' + active.supportsImagesReason + ')' : ''}`,
    ];
    els.summary.innerHTML = parts.map((p) => `<span class="ki-summary-item">${escapeHtml(p)}</span>`).join(' · ');
  };
  const renderModels = (providers) => {
    const select = els.modelSelect;
    if (!select) return;
    const current = valueOf(els.modelInput) || (state.loaded && state.loaded.config && state.loaded.config.model) || '';
    const opts = ['<option value="">Bitte Modell wählen …</option>'];
    const grouped = providers && typeof providers === 'object' ? providers : {};
    for (const [provider, list] of Object.entries(grouped)) {
      opts.push(`<optgroup label="${escapeHtml(provider)}">`);
      for (const model of Array.isArray(list) ? list : []) {
        opts.push(`<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`);
      }
      opts.push('</optgroup>');
    }
    opts.push('<option value="__manual__">Manuelle Eingabe …</option>');
    select.innerHTML = opts.join('');
    const known = Object.values(grouped).some((list) => Array.isArray(list) && list.includes(current));
    select.value = known ? current : (current ? '__manual__' : '');
  };
  const setSecretField = (input, clearBox, hasKey, masked, label) => {
    if (input) {
      input.value = '';
      input.placeholder = hasKey ? `gespeichert (${masked || '••••'}) – leer lassen zum Behalten` : 'nicht gesetzt';
    }
    if (clearBox) clearBox.checked = false;
    const note = label;
    if (note) text(note, hasKey ? `API-Key gespeichert (${masked || 'maskiert'})` : 'Kein API-Key gespeichert');
  };
  const renderConfig = (body) => {
    state.loaded = body;
    const cfg = (body && body.config) || {};
    const local = cfg.local || {};
    const acpx = cfg.acpx || {};
    renderSummary(body);
    if (els.adapter) els.adapter.value = cfg.adapter || 'opencode';
    if (els.acpxAgent) els.acpxAgent.value = acpx.agent || 'pi';
    if (els.acpxCliPath) els.acpxCliPath.value = acpx.cliPath || '';
    if (els.acpxModel) els.acpxModel.value = acpx.model || '';
    if (els.acpxBaseUrl) els.acpxBaseUrl.value = acpx.baseUrl || '';
    if (els.localBaseUrl) els.localBaseUrl.value = local.baseUrl || '';
    if (els.localModel) els.localModel.value = local.model || '';
    if (els.providerMode) {
      els.providerMode.value = (cfg.provider === 'rh-local' || String(cfg.model || '').startsWith('rh-local/')) ? 'rh-local' : '';
    }
    if (els.modelInput) els.modelInput.value = cfg.model || '';
    if (els.timeout) els.timeout.value = cfg.timeoutSeconds != null ? String(cfg.timeoutSeconds) : '';
    if (els.images) els.images.value = cfg.supportsImages === true ? 'true' : (cfg.supportsImages === false ? 'false' : '');
    renderModels(body && body.providers);
    setSecretField(els.localApiKey, els.localClearKey, !!local.hasApiKey, local.apiKeyMasked, els.localKeyNote);
    setSecretField(els.acpxApiKey, els.acpxClearKey, !!acpx.hasApiKey, acpx.apiKeyMasked, els.acpxKeyNote);
    if (els.health) {
      const health = body && body.health && body.health.acpx;
      const msg = health && health.message ? health.message : '';
      text(els.health, msg);
      if (els.health.classList) {
        els.health.classList.remove('ok', 'warn', 'err');
        if (msg) els.health.classList.add(health && health.ok ? 'ok' : 'warn');
      }
    }
  };
  const collectPayload = () => {
    const mode = valueOf(els.providerMode, '') || '';
    const modelRaw = valueOf(els.modelInput, '').trim();
    const localModel = valueOf(els.localModel, '').trim();
    const payload = {
      adapter: valueOf(els.adapter, 'opencode'),
      timeoutSeconds: valueOf(els.timeout, ''),
      supportsImages: valueOf(els.images, '') === '' ? null : valueOf(els.images, '') === 'true',
      local: {
        baseUrl: valueOf(els.localBaseUrl, '').trim(),
        model: localModel,
      },
      acpx: {
        agent: valueOf(els.acpxAgent, 'pi'),
        cliPath: valueOf(els.acpxCliPath, '').trim(),
        model: valueOf(els.acpxModel, '').trim(),
        baseUrl: valueOf(els.acpxBaseUrl, '').trim(),
      },
    };
    if (mode === 'rh-local') {
      payload.provider = 'rh-local';
      payload.model = localModel ? ('rh-local/' + localModel) : '';
    } else if (modelRaw) {
      payload.model = modelRaw;
      if (modelRaw.includes('/')) payload.provider = modelRaw.split('/', 1)[0];
    }
    const localKey = valueOf(els.localApiKey, '');
    if (localKey) payload.local.apiKey = localKey;
    if (checked(els.localClearKey)) payload.local.clearApiKey = true;
    const acpxKey = valueOf(els.acpxApiKey, '');
    if (acpxKey) payload.acpx.apiKey = acpxKey;
    if (checked(els.acpxClearKey)) payload.acpx.clearApiKey = true;
    const acpxImages = valueOf(els.acpxImages, '');
    if (acpxImages !== '') payload.acpx.supportsImages = acpxImages === 'true';
    return payload;
  };
  const load = async () => {
    try {
      const resp = await fetchImpl(apiBase + '/providers', { cache: 'no-store', credentials: 'same-origin' });
      const body = await resp.json().catch(() => ({}));
      if (!resp || !resp.ok || !body || body.ok !== true) {
        const msg = (body && body.error && body.error.message) || ('HTTP ' + ((resp && resp.status) || '?'));
        setStatus('KI-Konfiguration nicht ladbar: ' + msg, 'err');
        return null;
      }
      renderConfig(body);
      setStatus('KI-Konfiguration geladen.', '');
      return body;
    } catch (err) {
      setStatus('KI-Konfiguration nicht erreichbar: ' + (err && err.message ? err.message : String(err)), 'err');
      return null;
    }
  };
  const open = async () => {
    setDialogOpen(true);
    return load();
  };
  const close = () => {
    if (els.localApiKey) els.localApiKey.value = '';
    if (els.acpxApiKey) els.acpxApiKey.value = '';
    setDialogOpen(false);
  };
  const cancel = () => {
    close();
    if (state.loaded) renderConfig(state.loaded);
    return state.loaded;
  };
  const test = async () => {
    const payload = collectPayload();
    setStatus('Verbindung wird getestet …', 'warn');
    try {
      const resp = await fetchImpl(apiBase + '/config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp || !resp.ok) {
        const msg = (body && body.error && body.error.message) || ('HTTP ' + ((resp && resp.status) || '?'));
        setStatus('Test fehlgeschlagen: ' + msg, 'err');
        return body && typeof body === 'object' ? body : { ok: false };
      }
      state.lastTest = body;
      setStatus(body.ok ? ('Verbindung ok: ' + (body.message || '')) : ('Test fehlgeschlagen: ' + (body.message || 'unbekannt')), body.ok ? 'ok' : 'err');
      return body;
    } catch (err) {
      setStatus('Test fehlgeschlagen: ' + (err && err.message ? err.message : String(err)), 'err');
      return { ok: false, message: String(err) };
    }
  };
  const save = async () => {
    const payload = collectPayload();
    setStatus('Speichere KI-Konfiguration …', 'warn');
    try {
      const resp = await fetchImpl(apiBase + '/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp || !resp.ok || !body || body.ok !== true) {
        const msg = (body && body.error && body.error.message) || ('HTTP ' + ((resp && resp.status) || '?'));
        setStatus('Speichern fehlgeschlagen: ' + msg, 'err');
        return body && typeof body === 'object' ? body : { ok: false };
      }
      if (els.localApiKey) els.localApiKey.value = '';
      if (els.acpxApiKey) els.acpxApiKey.value = '';
      const cfg = body.config || {};
      setSecretField(els.localApiKey, els.localClearKey, !!(cfg.local && cfg.local.hasApiKey),
        cfg.local && cfg.local.apiKeyMasked, els.localKeyNote);
      setSecretField(els.acpxApiKey, els.acpxClearKey, !!(cfg.acpx && cfg.acpx.hasApiKey),
        cfg.acpx && cfg.acpx.apiKeyMasked, els.acpxKeyNote);
      await load();
      close();
      setStatus('KI-Konfiguration gespeichert.', 'ok');
      if (typeof onSaved === 'function') onSaved(body);
      return body;
    } catch (err) {
      setStatus('Speichern fehlgeschlagen: ' + (err && err.message ? err.message : String(err)), 'err');
      return { ok: false, error: { code: 'NETWORK', message: String(err) } };
    }
  };
  return {
    state, open, close, cancel, load, test, save, collectPayload,
    setStatus, renderConfig,
  };
}
