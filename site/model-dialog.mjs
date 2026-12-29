// Modell-Dialog: ZIP-Upload, Prüfansicht, Installieren & Testen, Liste/Aktionen.
// Vertrag: docs/rhcharting-model-package-v1.md (Abschnitt 11).

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);
}

function fmtBytes(n) {
  const num = Number(n || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function createModelDialogController({
  fetchImpl = (url, opts) => fetch(url, opts),
  confirmImpl = (message) => window.confirm(message),
  getDatasetId = () => '',
  onOpenDataset = (id) => { window.location.href = '/?set=' + encodeURIComponent(id); },
  getAppliedModelIds = () => [],
  onApplyModel = null,
  onRemoveModelFromChart = null,
  elements = {},
} = {}) {
  const el = elements;
  let models = [];
  let staged = null;
  let pollTimer = null;

  function setStatus(text, isError = false) {
    if (!el.status) return;
    el.status.textContent = text;
    el.status.classList.toggle('err', !!isError);
  }

  async function api(url, opts = {}) {
    const res = await fetchImpl(url, opts);
    let data = {};
    try { data = await res.json(); } catch (_) { data = {}; }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || data.message || `HTTP ${res.status}`);
    }
    return data;
  }

  function renderReview() {
    if (!el.review || !el.reviewBody) return;
    if (!staged) {
      el.review.hidden = true;
      el.reviewBody.innerHTML = '';
      return;
    }
    const m = staged.model || {};
    const deps = staged.dependencies || {};
    const reqs = Array.isArray(deps.requirements) ? deps.requirements : [];
    const sys = Array.isArray(deps.systemPackages) ? deps.systemPackages : [];
    const arts = Array.isArray(m.artifacts) ? m.artifacts : [];
    const warnings = Array.isArray(staged.warnings) ? staged.warnings : [];
    el.review.hidden = false;
    el.reviewBody.innerHTML = `
      <div class="model-review-title"><strong>${esc(m.name || m.id)}</strong>
        <span class="muted">${esc(m.id)} · ${esc(m.version)}</span></div>
      <div class="model-review-meta">Provider: ${esc(m.provider || '–')} · Task: ${esc(m.task || '–')}
        · Timeframes: ${esc((m.timeframes || []).join(', ') || '–')} · Warmup: ${esc(m.warmup_bars ?? '–')} Bars</div>
      <div class="model-review-meta">Artefakte: ${arts.length} Dateien
        (${fmtBytes(arts.reduce((a, x) => a + Number(x.bytes || 0), 0))}) · Hashes OK</div>
      ${reqs.length ? `<div class="model-review-meta">Python-Pakete: ${esc(reqs.join(', '))}</div>` : ''}
      ${sys.length ? `<div class="model-review-meta">Systempakete: ${esc(sys.map((p) => p.name + (p.apt ? ` (apt: ${p.apt})` : '')).join(', '))}</div>` : ''}
      ${warnings.length ? `<div class="model-warning">${warnings.map((w) => esc(w)).join('<br>')}</div>` : ''}
    `;
    if (el.installLog) {
      el.installLog.hidden = true;
      el.installLog.textContent = '';
    }
    if (el.installBtn) el.installBtn.disabled = false;
  }

  function renderList() {
    if (!el.list) return;
    if (!models.length) {
      el.list.innerHTML = '<p class="muted">Noch keine Modelle installiert.</p>';
      return;
    }
    const appliedIds = new Set(
      typeof getAppliedModelIds === 'function' ? (getAppliedModelIds() || []) : [],
    );
    el.list.innerHTML = models.map((m) => {
      const status = m.status || 'unbekannt';
      const ready = status === 'bereit';
      const isApplied = appliedIds.has(m.id);
      const evalCfg = m.evaluation || {};
      const ts = evalCfg.threshold ?? 0.5;
      const cd = evalCfg.cooldown_bars ?? 5;
      return `
        <article class="model-card" data-model-id="${esc(m.id)}">
          <div class="model-card-head">
            <strong>${esc(m.name || m.id)}</strong>
            <span class="muted">${esc(m.id)} · ${esc(m.version || '')}</span>
            <span class="pill ${ready ? '' : 'model-pill-err'}" data-role="status">${esc(status)}</span>
          </div>
          <div class="model-card-meta">${esc(m.task || '')} · ${esc((m.timeframes || []).join('/') || '–')}
            ${m.provider ? ' · ' + esc(m.provider) : ''}</div>
          ${m.error ? `<div class="model-warning">${esc(m.error)}</div>` : ''}
          <div class="model-card-params">
            <label>Threshold <input type="number" step="0.01" min="0" max="1" value="${esc(ts)}" data-param="threshold"></label>
            <label>Cooldown <input type="number" step="1" min="0" max="100" value="${esc(cd)}" data-param="cooldown_bars"></label>
          </div>
          <div class="model-card-actions">
            <button type="button" class="btn" data-act="run" ${ready ? '' : 'disabled'}>${isApplied ? 'Im Chart aktualisieren' : 'Im Chart anwenden'}</button>
            ${isApplied ? '<button type="button" class="btn" data-act="unapply">Aus Chart entfernen</button>' : ''}
            <button type="button" class="btn" data-act="evaluate" ${ready ? '' : 'disabled'}>Bewerten</button>
            <button type="button" class="btn" data-act="details">Details</button>
            <button type="button" class="btn" data-act="remove">Entfernen</button>
          </div>
          <div class="model-result" data-role="result"></div>
        </article>`;
    }).join('');
  }

  function cardParams(card) {
    const params = {};
    const t = card.querySelector('[data-param="threshold"]');
    const c = card.querySelector('[data-param="cooldown_bars"]');
    if (t && t.value !== '') params.threshold = Number(t.value);
    if (c && c.value !== '') params.cooldown_bars = Number(c.value);
    return params;
  }

  async function refresh() {
    try {
      const out = await api('/api/models');
      models = Array.isArray(out.models) ? out.models : [];
      renderList();
    } catch (e) {
      setStatus('Modelle konnten nicht geladen werden: ' + e.message, true);
    }
  }

  async function uploadFile(file) {
    if (!file) return;
    if (!/\.zip$/i.test(file.name || '') && file.type !== 'application/zip') {
      setStatus('Bitte eine Modell-ZIP auswählen.', true);
      return;
    }
    setStatus('Lade ZIP hoch und prüfe Paket …');
    try {
      const res = await fetchImpl('/api/models/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip',
          'X-Filename': encodeURIComponent(file.name || 'model.zip'),
        },
        body: file,
      });
      let data = {};
      try { data = await res.json(); } catch (_) { data = {}; }
      if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
      staged = data;
      renderReview();
      setStatus('Paket geprüft – bitte Installation bestätigen.');
    } catch (e) {
      staged = null;
      renderReview();
      setStatus('Prüfung fehlgeschlagen: ' + e.message, true);
    }
  }

  async function pollInstall(jobId) {
    clearTimeout(pollTimer);
    try {
      const out = await api('/api/models/jobs/' + encodeURIComponent(jobId));
      const job = out.job || {};
      if (el.installLog) {
        el.installLog.hidden = false;
        el.installLog.textContent = (job.log || []).join('\n');
      }
      if (job.status === 'done') {
        setStatus('Modell installiert und Smoke-Test erfolgreich.');
        staged = null;
        renderReview();
        await refresh();
        return;
      }
      if (job.status === 'error') {
        setStatus('Installation fehlgeschlagen: ' + (job.error || 'Fehler'), true);
        await refresh();
        return;
      }
      pollTimer = setTimeout(() => pollInstall(jobId), 500);
    } catch (e) {
      setStatus('Installationsstatus nicht lesbar: ' + e.message, true);
    }
  }

  async function installStaged() {
    if (!staged || !staged.stagedId) return;
    if (el.installBtn) el.installBtn.disabled = true;
    setStatus('Installiere Modell in isolierter Umgebung und teste …');
    try {
      const out = await api('/api/models/install/' + encodeURIComponent(staged.stagedId), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      pollInstall(out.jobId);
    } catch (e) {
      if (el.installBtn) el.installBtn.disabled = false;
      setStatus('Installation konnte nicht gestartet werden: ' + e.message, true);
    }
  }

  async function cancelStaged() {
    if (staged && staged.stagedId) {
      try {
        await api('/api/models/discard/' + encodeURIComponent(staged.stagedId), { method: 'POST' });
      } catch (_) { /* bereits verworfen */ }
    }
    staged = null;
    renderReview();
    setStatus('Auswahl verworfen.');
  }

  async function handleListClick(ev) {
    const btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    const card = btn.closest('.model-card');
    if (!card) return;
    const modelId = card.dataset.modelId;
    const resultEl = card.querySelector('[data-role="result"]');
    const act = btn.dataset.act;
    if (act === 'details') {
      const model = models.find((m) => m.id === modelId);
      if (resultEl) {
        resultEl.textContent = JSON.stringify({
          id: model?.id, name: model?.name, version: model?.version, task: model?.task,
          timeframes: model?.timeframes, outputs: model?.outputs,
          reference_metrics: model?.reference_metrics, training: model?.training,
          dependencies: model?.dependencies, error: model?.error,
        }, null, 2);
        resultEl.hidden = false;
      }
      return;
    }
    if (act === 'remove') {
      if (!confirmImpl(`Modell ${modelId} wirklich entfernen? Paket, Umgebung und erzeugte Ergebnisse werden gelöscht.`)) return;
      setStatus('Entferne Modell …');
      try {
        await api('/api/models/' + encodeURIComponent(modelId) + '?confirm=1', { method: 'DELETE' });
        await refresh();
        setStatus(`Modell ${modelId} entfernt.`);
      } catch (e) {
        setStatus('Entfernen fehlgeschlagen: ' + e.message, true);
      }
      return;
    }
    const params = cardParams(card);
    const datasetId = getDatasetId();
    if (!datasetId) {
      setStatus('Kein Dataset ausgewählt.', true);
      return;
    }
    if (act === 'unapply') {
      setStatus(`Entferne Modell ${modelId} aus dem Chart …`);
      try {
        const removeImpl = typeof onRemoveModelFromChart === 'function'
          ? onRemoveModelFromChart : async () => ({ removed: true });
        await removeImpl(modelId);
        await refresh();
        setStatus(`Modell ${modelId} aus dem Chart entfernt.`);
      } catch (e) {
        setStatus('Entfernen aus dem Chart fehlgeschlagen: ' + e.message, true);
      }
      return;
    }
    if (act === 'run') {
      setStatus(`Wende Modell ${modelId} auf ${datasetId} an …`);
      if (resultEl) { resultEl.hidden = false; resultEl.textContent = 'Läuft …'; }
      try {
        let res;
        if (typeof onApplyModel === 'function') {
          res = await onApplyModel(modelId, params);
        } else {
          res = await api('/api/models/' + encodeURIComponent(modelId) + '/apply', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ datasetId, params }),
          });
        }
        const summary = res && res.summary ? res.summary : {};
        const signalCount = res && res.signalCount != null
          ? res.signalCount : (summary.signals ?? (Array.isArray(res?.signals) ? res.signals.length : '–'));
        await refresh();
        setStatus(`Modell ${modelId} im bestehenden Chart ergänzt.`);
        const html = `<div>Im bestehenden Chart aktiv: <strong>${esc(modelId)}</strong>
          · Signale: ${esc(signalCount)} / ${esc(summary.bars ?? '–')} Bars
          · gültig: ${esc(summary.validRate ?? '–')} %
          <br><span class="muted">Preis-Chart-Marker: rot ▼ Hoch · grün ▲ Tief</span></div>`;
        const newCard = el.list && typeof el.list.querySelector === 'function'
          ? el.list.querySelector(`.model-card[data-model-id="${esc(modelId)}"]`) : null;
        const newResult = newCard && typeof newCard.querySelector === 'function'
          ? newCard.querySelector('[data-role="result"]') : resultEl;
        if (newResult) {
          newResult.hidden = false;
          newResult.innerHTML = html;
        }
      } catch (e) {
        setStatus('Anwenden fehlgeschlagen: ' + e.message, true);
        if (resultEl) resultEl.textContent = 'Fehler: ' + e.message;
      }
      return;
    }
    if (act === 'evaluate') {
      setStatus(`Bewerte Modell ${modelId} auf ${datasetId} …`);
      if (resultEl) { resultEl.hidden = false; resultEl.textContent = 'Bewertung läuft …'; }
      try {
        const res = await api('/api/models/' + encodeURIComponent(modelId) + '/evaluate', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ datasetId, params }),
        });
        const m = res.report?.metrics || {};
        setStatus(`Bewertung fertig (${res.report?.reportDir || 'Report'} gespeichert).`);
        if (resultEl) {
          resultEl.innerHTML = `<pre class="model-result-pre">Turn-F1: ${m.turnF1}
Precision/Recall: ${m.turnPrecision} / ${m.turnRecall}
Event-F1: ${m.event_f1} · Hit-Ø: ${m.hit_avg}
Extra-Rate: ${m.extra_rate} · Signale: ${m.signals} (${m.signalRate} %)
Report: ${esc(res.report?.mdPath || '')}
${(res.report?.warnings || []).map((w) => 'Warnung: ' + w).join('\n')}</pre>`;
        }
      } catch (e) {
        setStatus('Bewertung fehlgeschlagen: ' + e.message, true);
        if (resultEl) resultEl.textContent = 'Fehler: ' + e.message;
      }
    }
  }

  function handleListResultClick(ev) {
    const btn = ev.target.closest('button[data-act="open-result"]');
    if (!btn) return;
    const resultEl = btn.closest('[data-role="result"]');
    const id = resultEl?.dataset.openId;
    if (id && typeof onOpenDataset === 'function') onOpenDataset(id);
  }

  function bind() {
    if (el.pickBtn && el.fileInput) {
      el.pickBtn.addEventListener('click', () => el.fileInput.click());
      el.fileInput.addEventListener('change', (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (file) uploadFile(file);
        ev.target.value = '';
      });
    }
    if (el.dropZone) {
      ['dragenter', 'dragover'].forEach((name) => el.dropZone.addEventListener(name, (ev) => {
        ev.preventDefault();
        el.dropZone.classList.add('dragging');
      }));
      ['dragleave', 'drop'].forEach((name) => el.dropZone.addEventListener(name, (ev) => {
        ev.preventDefault();
        el.dropZone.classList.remove('dragging');
      }));
      el.dropZone.addEventListener('drop', (ev) => {
        const file = ev.dataTransfer?.files?.[0];
        if (file) uploadFile(file);
      });
    }
    if (el.installBtn) el.installBtn.addEventListener('click', installStaged);
    if (el.cancelStageBtn) el.cancelStageBtn.addEventListener('click', cancelStaged);
    if (el.list) {
      el.list.addEventListener('click', (ev) => {
        if (ev.target.closest('button[data-act="open-result"]')) {
          handleListResultClick(ev);
          return;
        }
        handleListClick(ev);
      });
    }
  }

  function open() {
    if (el.dialog) {
      if (typeof el.dialog.showModal === 'function') {
        if (!el.dialog.open) el.dialog.showModal();
      } else if (typeof el.dialog.setAttribute === 'function') {
        el.dialog.setAttribute('open', '');
      }
    }
    setStatus('Bereit');
    refresh();
  }

  function close() {
    clearTimeout(pollTimer);
    if (el.dialog) {
      if (el.dialog.close) el.dialog.close();
      else el.dialog.removeAttribute('open');
    }
  }

  bind();
  return {
    open, close, refresh, uploadFile, installStaged, cancelStaged,
    getModels: () => models,
    getStaged: () => staged,
    destroy: () => clearTimeout(pollTimer),
  };
}
