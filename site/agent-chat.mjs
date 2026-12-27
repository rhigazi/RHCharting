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
  const extra = sec >= 20 ? ' · läuft noch' : '';
  return `<div class="chat-msg chat-progress" data-role="progress" aria-live="polite">`
    + `<span class="chat-spinner" aria-hidden="true"></span>`
    + `<span class="chat-tag">Arbeitet</span> `
    + `<span class="chat-progress-text">${escapeHtml(label)} · ${sec}s${extra}</span></div>`;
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
  const state = { items: [], busy: false, sessionId: null, source: null, progress: null };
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
    state.progress = { label, startedAt: Date.now() };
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
    state.busy = false;
    if (els.send) els.send.disabled = false;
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
        finishProgress();
        setBusy(false);
        if (ev.status === 'permission_required') setStatus('Berechtigung erforderlich – Session bleibt offen', 'warn');
        else if (ev.status === 'timeout') setStatus('Zeitüberschreitung – Antwort unvollständig', 'warn');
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
    state, send, handleEvent, loadConfig, loadHistory, resetSession,
    clearChat, openClearDialog, closeClearDialog, cancelClear, confirmClear,
    setStatus, render, closeSource, dispose,
    get busy() { return state.busy; },
  };
}
