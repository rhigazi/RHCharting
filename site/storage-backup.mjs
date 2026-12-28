// Lokales Backup/Ziel: UI-Controller für den Speicher-Dialog (A23).

export const BACKUP_SCOPES = [
  { id: 'state', label: 'Workspace-State' },
  { id: 'pine', label: 'Pine-Skripte (pine/)' },
  { id: 'results', label: 'Ergebnisse (results/)' },
  { id: 'datasets', label: 'Datasets (site/datasets/)' },
  { id: 'config', label: 'Daten-Konfiguration (config/data.json)' },
  { id: 'data', label: 'Rohdaten (data/)' },
  { id: 'cache', label: 'Cache (cache/ – optional, ggf. groß)' },
];

export function formatBytes(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return Math.round(n) + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

export function createStorageBackupController({ fetchImpl, elements = {}, confirmImpl, downloadImpl } = {}) {
  const scopeEls = elements.scopes || {};
  const defaultConfirm = (msg) => (typeof globalThis.confirm === 'function' ? globalThis.confirm(msg) : true);
  const confirmFn = confirmImpl || defaultConfirm;
  const fetchFn = fetchImpl || ((...args) => globalThis.fetch(...args));
  let pendingImport = null;
  let lastSummary = null;

  function setStatus(text, isErr = false, isOk = false) {
    const el = elements.status;
    if (!el) return;
    el.textContent = text || '';
    if (el.classList) {
      if (typeof el.classList.toggle === 'function') {
        el.classList.toggle('err', !!isErr);
        el.classList.toggle('ok', !!isOk);
      }
    }
    if ('style' in el && el.style) {
      el.style.color = isErr ? '#fca5a5' : isOk ? '#86efac' : '';
    }
  }

  function renderStatus(backup = {}) {
    const b = backup || {};
    if (elements.summary) {
      const scopes = Array.isArray(b.scopes) ? b.scopes.join(', ') : '';
      const parts = [
        b.path ? `Ziel: ${b.path}` : 'Ziel: nicht konfiguriert',
        b.lastBackup ? `Letzte Sicherung: ${b.lastBackup}` : 'Letzte Sicherung: –',
        b.lastBackup || b.files ? `${b.files || 0} Datei(en), ${formatBytes(b.bytes || 0)}` : '',
        scopes ? `Bereiche: ${scopes}` : '',
        b.auto ? `Auto: an (alle ${b.intervalMinutes || 30} Min.)` : 'Auto: aus',
      ];
      elements.summary.textContent = parts.filter(Boolean).join(' · ');
    }
    if (elements.status && b.state === 'error' && b.error) {
      setStatus('Fehler: ' + b.error, true);
    } else if (elements.status && b.state === 'ok' && b.message && !elements.status.textContent) {
      setStatus(b.message, false, true);
    }
  }

  function fill(cfg, backup) {
    const lb = (cfg && cfg.localBackup) || {};
    if (elements.path) elements.path.value = lb.path || '';
    const selected = Array.isArray(lb.scopes)
      ? lb.scopes
      : ['state', 'pine', 'results', 'datasets', 'config', 'data'];
    for (const scope of BACKUP_SCOPES) {
      const el = scopeEls[scope.id];
      if (el) el.checked = selected.includes(scope.id);
    }
    if (elements.auto) elements.auto.checked = !!lb.auto;
    if (elements.interval) elements.interval.value = String(lb.intervalMinutes || 30);
    renderStatus(backup || { path: lb.path || '', scopes: selected, auto: !!lb.auto,
      intervalMinutes: lb.intervalMinutes || 30 });
  }

  function read() {
    const scopes = BACKUP_SCOPES.filter((s) => scopeEls[s.id] && scopeEls[s.id].checked).map((s) => s.id);
    let interval = parseInt(elements.interval && elements.interval.value, 10);
    if (!Number.isFinite(interval) || interval < 1) interval = 30;
    interval = Math.min(1440, interval);
    return {
      path: String((elements.path && elements.path.value) || '').trim(),
      scopes,
      auto: !!(elements.auto && elements.auto.checked),
      intervalMinutes: interval,
    };
  }

  async function jsonFetch(url, opts) {
    const r = await fetchFn(url, opts);
    let out = {};
    try { out = await r.json(); } catch { out = {}; }
    if (!r.ok || out.ok === false) {
      throw new Error(out.error || out.message || ('HTTP ' + r.status));
    }
    return out;
  }

  async function backupNow() {
    const payload = { scopes: read().scopes };
    setStatus('Sichere lokal …');
    try {
      const out = await jsonFetch('/api/storage/backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      renderStatus(out.backupStatus || {});
      if (elements.status) {
        setStatus(`Lokal gesichert: ${out.copied || 0} neu, ${out.skipped || 0} unverändert · ${out.path || ''}`, false, true);
      }
      return out;
    } catch (e) {
      setStatus('Lokales Sichern fehlgeschlagen: ' + e.message, true);
      return { ok: false, error: e.message };
    }
  }

  async function restore() {
    const scopes = read().scopes;
    if (!confirmFn('Lokales Backup wiederherstellen? Die gewählten Bereiche werden aus dem Backup-Ziel überschrieben. Der aktuelle Stand wird vorher gesichert (Rollback möglich).')) {
      setStatus('Wiederherstellung abgebrochen.');
      return { ok: false, cancelled: true };
    }
    setStatus('Stelle lokales Backup wieder her …');
    try {
      const out = await jsonFetch('/api/storage/restore', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, scopes }),
      });
      renderStatus(out.backupStatus || {});
      if (elements.status) {
        setStatus(`Wiederhergestellt: ${out.files || 0} Datei(en) · Rollback: ${out.rollbackPath || '–'}`, false, true);
      }
      return out;
    } catch (e) {
      setStatus('Wiederherstellen fehlgeschlagen: ' + e.message, true);
      return { ok: false, error: e.message };
    }
  }

  async function exportBackup() {
    const scopes = read().scopes;
    setStatus('Erstelle Backup-Export …');
    try {
      const url = '/api/storage/backup/export?scopes=' + encodeURIComponent(scopes.join(','));
      const r = await fetchFn(url);
      if (!r.ok) {
        let msg = 'HTTP ' + r.status;
        try { const err = await r.json(); msg = err.error || err.message || msg; } catch { /* ignore */ }
        throw new Error(msg);
      }
      const blob = typeof r.blob === 'function' ? await r.blob()
        : (typeof r.arrayBuffer === 'function' ? await r.arrayBuffer() : null);
      const bytes = blob && (blob.size !== undefined ? blob.size : blob.byteLength) || 0;
      const filename = 'rhcharting-backup.zip';
      if (downloadImpl) downloadImpl(blob, filename);
      setStatus(`Backup exportiert (${formatBytes(bytes)})`, false, true);
      return { ok: true, bytes, filename };
    } catch (e) {
      setStatus('Export fehlgeschlagen: ' + e.message, true);
      return { ok: false, error: e.message };
    }
  }

  async function inspectImport(file) {
    if (!file) return { ok: false, error: 'Keine Backup-Datei ausgewählt' };
    setStatus('Prüfe Backup-Archiv …');
    try {
      const out = await jsonFetch('/api/storage/backup/import', {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file,
      });
      pendingImport = file;
      lastSummary = out.summary || {};
      const scopes = (lastSummary.scopes || []).join(', ');
      setStatus(`Archiv gültig: ${lastSummary.files || 0} Datei(en), ${formatBytes(lastSummary.bytes || 0)}, Bereiche: ${scopes}. Noch nicht angewendet.`, false, true);
      return out;
    } catch (e) {
      pendingImport = null;
      lastSummary = null;
      setStatus('Import-Prüfung fehlgeschlagen: ' + e.message, true);
      return { ok: false, error: e.message };
    }
  }

  async function applyImport(file) {
    const f = file || pendingImport;
    if (!f) {
      setStatus('Keine Backup-Datei ausgewählt.', true);
      return { ok: false, error: 'Keine Backup-Datei ausgewählt' };
    }
    const summary = lastSummary || {};
    const msg = `Backup importieren? ${summary.files || 0} Datei(en) (${formatBytes(summary.bytes || 0)}, Bereiche: ${(summary.scopes || []).join(', ')}). Der aktuelle Stand wird vorher gesichert (Rollback möglich).`;
    if (!confirmFn(msg)) {
      setStatus('Import abgebrochen.');
      return { ok: false, cancelled: true };
    }
    setStatus('Importiere Backup …');
    try {
      const out = await jsonFetch('/api/storage/backup/import?apply=1&confirm=1', {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: f,
      });
      renderStatus(out.backupStatus || {});
      setStatus(`Importiert: ${out.files || 0} Datei(en) · Rollback: ${out.rollbackPath || '–'}`, false, true);
      return out;
    } catch (e) {
      setStatus('Import fehlgeschlagen: ' + e.message, true);
      return { ok: false, error: e.message };
    }
  }

  async function importBackup(file) {
    const inspected = await inspectImport(file);
    if (!inspected.ok) return inspected;
    return applyImport(file);
  }

  return { fill, read, renderStatus, setStatus, backupNow, restore, exportBackup,
    inspectImport, applyImport, importBackup };
}
