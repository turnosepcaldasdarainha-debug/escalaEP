/* Escala EP v1.1.0 — Interface, Sincronização Drive, Rendições, Chamadas e PDF */
(function () {
  'use strict';

  const CFG_KEY = 'escala_ep_cfg_v1';
  const LOCAL_ESCALA_KEY = 'escala_ep_data_v1';
  const LOCAL_TURNOS_KEY = 'escala_ep_turnos_cache_v1';

  const DEFAULT_EXEC_URL = 'https://script.google.com/macros/s/AKfycbyhES5vW4NKia7WdY8czF-CadZiViqZSixm0RKBe46JwwqKgPQoWurJjHHX2GfEov4pUA/exec';
  const DEFAULT_SECRET = 'k9mP2vL8xQ4nR7zT1wY6jH3';

  const MONTH_NAMES = [
    'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
    'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
  ];

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function extractTurnosState(raw) {
    if (!raw || typeof raw !== 'object') {
      return { elements: [], schedules: [], swapRules: [], manualOverrides: {} };
    }
    const inner = (raw.extra && raw.extra.turnosEpState && typeof raw.extra.turnosEpState === 'object')
      ? raw.extra.turnosEpState
      : raw;

    return Object.assign({}, inner, {
      elements: Array.isArray(inner.elements) ? inner.elements : (Array.isArray(raw.team) ? raw.team : []),
      schedules: Array.isArray(inner.schedules) ? inner.schedules : (Array.isArray(raw.schedules) ? raw.schedules : []),
      swapRules: Array.isArray(inner.swapRules) ? inner.swapRules : (Array.isArray(raw.swaps) ? raw.swaps : []),
      manualOverrides: (inner.manualOverrides && typeof inner.manualOverrides === 'object') ? inner.manualOverrides : {}
    });
  }

  let cfg = loadCfg();
  let turnosState = extractTurnosState(loadLocal(LOCAL_TURNOS_KEY));
  let escalaData = loadLocal(LOCAL_ESCALA_KEY) || { profiles: {}, days: {}, _updatedAt: 0 };
  let currentDate = HorasEPTurnosReader.formatDateISO(new Date());
  let currentTab = 'escala';

  function loadCfg() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          execUrl: (p.execUrl || DEFAULT_EXEC_URL).trim(),
          secret: (p.secret || DEFAULT_SECRET).trim()
        };
      }
    } catch (e) {}
    return { execUrl: DEFAULT_EXEC_URL, secret: DEFAULT_SECRET };
  }

  function saveCfg() {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  }

  function loadLocal(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function saveLocal(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function updateSyncStatus(txt) {
    const el = document.getElementById('syncStatusText');
    if (el) el.textContent = txt;
  }

  async function postGAS(payload) {
    const res = await fetch(cfg.execUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ secret: cfg.secret }, payload))
    });
    const text = await res.text();
    return JSON.parse(text);
  }

  async function syncFromDrive() {
    showToast('A sincronizar com o Google Drive...');
    try {
      const [turnosRes, escalaRes] = await Promise.all([
        postGAS({ action: 'getAll' }),
        postGAS({ action: 'getEscala' })
      ]);

      if (turnosRes && turnosRes.ok && turnosRes.data) {
        turnosState = extractTurnosState(turnosRes.data);
        saveLocal(LOCAL_TURNOS_KEY, turnosState);
      } else if (turnosRes && turnosRes.error) {
        throw new Error(turnosRes.error);
      }

      if (escalaRes && escalaRes.ok && escalaRes.escalaData) {
        escalaData = Object.assign({ profiles: {}, days: {}, _updatedAt: 0 }, escalaRes.escalaData);
        Object.keys(escalaData.days || {}).forEach((dKey) => {
          if (escalaData.days[dKey]) escalaData.days[dKey].savedOnDrive = true;
        });
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      }

      const curDay = escalaData.days[currentDate];
      if (curDay && !curDay.manualEdited && !curDay.savedOnDrive) {
        delete escalaData.days[currentDate];
      }

      updateSyncStatus(`Sincronizado (${turnosState.elements.length} elementos) às ${new Date().toLocaleTimeString('pt-PT')}`);
      showToast(`Dados carregados: ${turnosState.elements.length} elementos!`);
      renderAll();
    } catch (err) {
      console.error(err);
      updateSyncStatus('Erro na sincronização (modo offline)');
      showToast('Erro ao ligar ao Drive: ' + (err.message || 'verifique a configuração'));
    }
  }

  async function saveToDrive() {
    if (escalaData.days[currentDate]) {
      escalaData.days[currentDate].savedOnDrive = true;
    }
    saveLocal(LOCAL_ESCALA_KEY, escalaData);
    showToast('A guardar Escala EP no Drive...');
    try {
      const res = await postGAS({ action: 'saveEscala', escalaData });
      if (res && res.ok) {
        escalaData._updatedAt = res._updatedAt || Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        updateSyncStatus('Guardado no Drive às ' + new Date().toLocaleTimeString('pt-PT'));
        showToast('Escala EP guardada no Google Drive!');
      } else {
        showToast('Erro ao guardar: ' + ((res && res.error) || 'desconhecido'));
      }
    } catch (err) {
      console.error(err);
      showToast('Guardado localmente (sem ligação ao Drive).');
    }
  }

  function getOrCreateCurrentDayScale() {
    if (!escalaData.days[currentDate]) {
      const { scale } = EscalaEngine.autoFillDayScale(turnosState, currentDate, escalaData.profiles);
      escalaData.days[currentDate] = scale;
    } else {
      escalaData.days[currentDate] = EscalaEngine.ensureDayScaleShape(escalaData.days[currentDate], currentDate);
    }
    return escalaData.days[currentDate];
  }

  function getNested(obj, path) {
    return path.split('.').reduce((acc, k) => (acc ? acc[k] : ''), obj) || '';
  }

  function setNested(obj, path, val) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]]) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }

  function renderSlot(scale, path, shiftKey, postGroup, labelTitle, restrictedPaths) {
    const val = String(getNested(scale, path) || '').trim();
    const isWarn = restrictedPaths && restrictedPaths.has(path);
    const cls = ['slot-cell', val ? '' : 'empty', isWarn ? 'restricted-warn' : ''].filter(Boolean).join(' ');
    return `<td class="${cls}" data-path="${esc(path)}" data-shift="${esc(shiftKey)}" data-post="${esc(postGroup || '')}" data-title="${esc(labelTitle || '')}">${val ? esc(val) : '—'}</td>`;
  }

  function renderSummaryCells(arr, count) {
    const cells = [];
    for (let i = 0; i < count; i++) {
      cells.push(`<td>${arr[i] ? esc(arr[i].label) : ''}</td>`);
    }
    return cells.join('');
  }

  function formatAbsenceList(list) {
    if (!list || list.length === 0) return '—';
    return list
      .map((i) => (i.badge ? `${esc(i.label)} <span class="abs-tag">${esc(i.badge)}</span>` : esc(i.label)))
      .join(', ');
  }

  function renderEscalaTab() {
    const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles);
    const scale = getOrCreateCurrentDayScale();
    const validation = EscalaEngine.validateDayScale(scale, analysis);
    const rp = validation.restrictedPaths;

    // 1. Sidebar
    const sidebarEl = document.getElementById('sidebarShifts');
    const renderGroup = (title, hdrClass, list, assignedSet) => {
      const chips = list.length
        ? list.map((info) => {
            const isAlloc = assignedSet.has(info.label) || assignedSet.has(info.shortName);
            const roleBadge = info.mainRole !== 'Guarda (Geral)' ? `<span class="role-tag">${esc(info.mainRole)}</span>` : '';
            return `<span class="el-chip ${isAlloc ? 'allocated' : 'unallocated'}" title="${esc(info.el.name)}">
              <strong>${esc(info.label)}</strong> ${esc(info.shortName)} ${roleBadge}
            </span>`;
          }).join('')
        : '<span style="color:#94a3b8;font-size:12px;">Sem elementos</span>';
      return `<div class="shift-group">
        <div class="shift-group-hdr ${hdrClass}"><span>${esc(title)}</span><span>${list.length}</span></div>
        <div class="el-chip-list">${chips}</div>
      </div>`;
    };

    sidebarEl.innerHTML =
      renderGroup('T0 (00:00 - 08:00)', 'hdr-t0', analysis.byShift.T0, validation.assigned.T0) +
      renderGroup('T1 (08:00 - 16:00)', 'hdr-t1', analysis.byShift.T1, validation.assigned.DIURNO) +
      renderGroup('T2 (08:00 - 19:00)', 'hdr-t2', analysis.byShift.T2, validation.assigned.DIURNO) +
      renderGroup('Diurno (Horário Rígido)', 'hdr-diurno', analysis.byShift.DIURNO, validation.assigned.DIURNO) +
      renderGroup('T3 (16:00 - 00:00)', 'hdr-t3', analysis.byShift.T3, validation.assigned.T3);

    // 2. Avisos
    const warnBox = document.getElementById('warningsBox');
    if (validation.warnings.length > 0) {
      warnBox.classList.remove('hidden');
      warnBox.innerHTML = `<strong>⚠️ Avisos (${validation.warnings.length}):</strong><ul>` +
        validation.warnings.map((w) => `<li>${esc(w.text)}</li>`).join('') + '</ul>';
    } else {
      warnBox.classList.add('hidden');
    }

    // 3. Folha oficial
    const [y, m, d] = currentDate.split('-').map(Number);
    const dateLabel = `${d} / ${MONTH_NAMES[m - 1]} / ${y}` +
      (analysis.isWeekend ? ' (Fim de Semana)' : '') +
      (analysis.holidayName ? ` — ${analysis.holidayName}` : '');

    const sm = analysis.shiftSummary;
    const sheetEl = document.getElementById('sheetDoc');
    sheetEl.innerHTML = `
      <div class="sheet-header">
        <div class="sheet-title">
          <h2>Estabelecimento Prisional de Caldas da Rainha</h2>
          <p>Serviço de Vigilância e Segurança — Escala de Serviço</p>
        </div>
        <div class="sheet-date-box">
          <div>DATA: ${esc(dateLabel)}</div>
          <div style="font-size:11px;font-weight:400;margin-top:4px;">Visto, _____________________</div>
        </div>
      </div>

      <div class="section-bar">Chefia e Graduados de Serviço</div>
      <table class="grid-table">
        <tr>
          <th>Adjunto</th>
          <th>Graduado T0 (00-08)</th>
          <th>Graduado T1 (08-16)</th>
          <th>Graduado T2 (08-19)</th>
          <th>Graduado T3 (16-00)</th>
        </tr>
        <tr>
          ${renderSlot(scale, 'chefia.adjunto', 'DIURNO', '', 'Adjunto', rp)}
          ${renderSlot(scale, 'chefia.gradT0', 'T0', '', 'Graduado T0', rp)}
          ${renderSlot(scale, 'chefia.gradT1', 'T1', '', 'Graduado T1', rp)}
          ${renderSlot(scale, 'chefia.gradT2', 'T2', '', 'Graduado T2', rp)}
          ${renderSlot(scale, 'chefia.gradT3', 'T3', '', 'Graduado T3', rp)}
        </tr>
      </table>

      <div class="section-bar">Elementos de Serviço (Resumo por Turnos e Horário Rígido)</div>
      <div class="summary-split">
        <table class="grid-table compact-table">
          <tr>
            <th style="width:18%;">Turno</th>
            <th colspan="4">Escala</th>
            <th style="width:10%;">Mot.</th>
            <th style="width:10%;">Port.</th>
          </tr>
          <tr>
            <th>T0 (00-08)</th>
            ${renderSummaryCells(sm.t0.escala, 4)}
            <td>${sm.t0.mot.map((i) => esc(i.label)).join('/')}</td>
            <td>${sm.t0.port.map((i) => esc(i.label)).join('/')}</td>
          </tr>
          <tr>
            <th>T1 (08-16)</th>
            ${renderSummaryCells(sm.t1.escala, 4)}
            <td>${sm.t1.mot.map((i) => esc(i.label)).join('/')}</td>
            <td>${sm.t1.port.map((i) => esc(i.label)).join('/')}</td>
          </tr>
          <tr>
            <th>T2 (08-19)</th>
            ${renderSummaryCells(sm.t2.escala, 4)}
            <td>${sm.t2.mot.map((i) => esc(i.label)).join('/')}</td>
            <td>${sm.t2.port.map((i) => esc(i.label)).join('/')}</td>
          </tr>
          <tr>
            <th>T3 (16-00)</th>
            ${renderSummaryCells(sm.t3.escala, 4)}
            <td>${sm.t3.mot.map((i) => esc(i.label)).join('/')}</td>
            <td>${sm.t3.port.map((i) => esc(i.label)).join('/')}</td>
          </tr>
        </table>

        <table class="grid-table compact-table">
          <tr>
            <th style="width:36%;">Horário Rígido</th>
            <th>Elementos</th>
          </tr>
          <tr>
            <th>Guardas Masculinos</th>
            <td style="text-align:left;">${sm.hr.masc.map((i) => esc(i.label)).join(', ') || '—'}</td>
          </tr>
          <tr>
            <th>Guardas Femininas</th>
            <td style="text-align:left;">${sm.hr.fem.map((i) => esc(i.label)).join(', ') || '—'}</td>
          </tr>
          <tr>
            <th>Impedidos</th>
            <td style="text-align:left;">${sm.hr.impedidos.map((i) => esc(i.label)).join(', ') || '—'}</td>
          </tr>
          <tr>
            <th>Chefe de Ala / Mot.</th>
            <td style="text-align:left;">
              Ala: ${sm.hr.chefeAla.map((i) => esc(i.label)).join(', ') || '—'} |
              Mot: ${sm.hr.motorista.map((i) => esc(i.label)).join(', ') || '—'}
            </td>
          </tr>
        </table>
      </div>

      <div class="section-bar">Elementos de Serviço ao T0 (00:00 - 08:00)</div>
      <table class="grid-table">
        <tr>
          <th colspan="2">Zona Prisional — 1.º Piso</th>
          <th colspan="2">Zona Prisional — 2.º Piso</th>
          <th colspan="2">Posto 2</th>
          <th colspan="2">Portaria</th>
          <th>CCTV</th>
          <th>Torre</th>
        </tr>
        <tr>
          ${renderSlot(scale, 't0.piso1_1', 'T0', 'Zona Prisional', 'T0 1º Piso', rp)}
          ${renderSlot(scale, 't0.piso1_2', 'T0', 'Zona Prisional', 'T0 1º Piso (2)', rp)}
          ${renderSlot(scale, 't0.piso2_1', 'T0', 'Zona Prisional', 'T0 2º Piso', rp)}
          ${renderSlot(scale, 't0.piso2_2', 'T0', 'Zona Prisional', 'T0 2º Piso (2)', rp)}
          ${renderSlot(scale, 't0.posto2_1', 'T0', 'Posto 2', 'T0 Posto 2', rp)}
          ${renderSlot(scale, 't0.posto2_2', 'T0', 'Posto 2', 'T0 Posto 2 (2)', rp)}
          ${renderSlot(scale, 't0.portaria_1', 'T0', 'Portaria', 'T0 Portaria', rp)}
          ${renderSlot(scale, 't0.portaria_2', 'T0', 'Portaria', 'T0 Portaria (2)', rp)}
          ${renderSlot(scale, 't0.cctv_1', 'T0', 'CCTV', 'T0 CCTV', rp)}
          ${renderSlot(scale, 't0.torre_1', 'T0', 'Torre', 'T0 Torre', rp)}
        </tr>
      </table>

      <div class="section-bar">Elementos de Serviço ao T1, T2 e Horário Rígido (08:00 - 16:00 / 08:00 - 19:00)</div>
      <table class="grid-table">
        <tr>
          <th colspan="2">Chefe de Ala</th>
          <th colspan="2">1.º Piso</th>
          <th colspan="2">2.º Piso</th>
          <th colspan="3">Pátio</th>
          <th>Motorista Dia</th>
        </tr>
        <tr>
          ${renderSlot(scale, 'diurno.chefeAla_1', 'DIURNO', '', 'Chefe de Ala', rp)}
          ${renderSlot(scale, 'diurno.chefeAla_2', 'DIURNO', '', 'Chefe de Ala (2)', rp)}
          ${renderSlot(scale, 'diurno.piso1_1', 'DIURNO', 'Zona Prisional', 'Diurno 1º Piso', rp)}
          ${renderSlot(scale, 'diurno.piso1_2', 'DIURNO', 'Zona Prisional', 'Diurno 1º Piso (2)', rp)}
          ${renderSlot(scale, 'diurno.piso2_1', 'DIURNO', 'Zona Prisional', 'Diurno 2º Piso', rp)}
          ${renderSlot(scale, 'diurno.piso2_2', 'DIURNO', 'Zona Prisional', 'Diurno 2º Piso (2)', rp)}
          ${renderSlot(scale, 'diurno.patio_1', 'DIURNO', 'Pátio', 'Pátio (1)', rp)}
          ${renderSlot(scale, 'diurno.patio_2', 'DIURNO', 'Pátio', 'Pátio (2)', rp)}
          ${renderSlot(scale, 'diurno.patio_3', 'DIURNO', 'Pátio', 'Pátio (3)', rp)}
          ${renderSlot(scale, 'diurno.motoristaDia', 'DIURNO', '', 'Motorista Dia', rp)}
        </tr>
      </table>

      <table class="grid-table">
        <tr>
          <th colspan="2">CCTV</th>
          <th colspan="2">Posto 2</th>
          <th colspan="2">Posto 3</th>
          <th colspan="3">Portaria</th>
          <th>Torre 1.º T</th>
          <th>Torre 2.º T</th>
        </tr>
        <tr>
          ${renderSlot(scale, 'diurno.cctv_1', 'DIURNO', 'CCTV', 'Diurno CCTV', rp)}
          ${renderSlot(scale, 'diurno.cctv_2', 'DIURNO', 'CCTV', 'Diurno CCTV (2)', rp)}
          ${renderSlot(scale, 'diurno.posto2_1', 'DIURNO', 'Posto 2', 'Diurno Posto 2', rp)}
          ${renderSlot(scale, 'diurno.posto2_2', 'DIURNO', 'Posto 2', 'Diurno Posto 2 (2)', rp)}
          ${renderSlot(scale, 'diurno.posto3_1', 'DIURNO', 'Posto 3', 'Diurno Posto 3', rp)}
          ${renderSlot(scale, 'diurno.posto3_2', 'DIURNO', 'Posto 3', 'Diurno Posto 3 (2)', rp)}
          ${renderSlot(scale, 'diurno.portaria_1', 'DIURNO', 'Portaria', 'Diurno Portaria', rp)}
          ${renderSlot(scale, 'diurno.portaria_2', 'DIURNO', 'Portaria', 'Diurno Portaria (2)', rp)}
          ${renderSlot(scale, 'diurno.portaria_3', 'DIURNO', 'Portaria', 'Diurno Portaria (3)', rp)}
          ${renderSlot(scale, 'diurno.torre_t1', 'DIURNO', 'Torre', 'Torre 1º Turno', rp)}
          ${renderSlot(scale, 'diurno.torre_t2', 'DIURNO', 'Torre', 'Torre 2º Turno', rp)}
        </tr>
      </table>

      <table class="grid-table">
        <tr>
          <th colspan="5">Brigadas</th>
          <th colspan="4">Visitas — Acesso</th>
          <th colspan="4">Visitas — Parlatório</th>
          <th colspan="2">Sacos</th>
        </tr>
        <tr>
          <th>SANT</th><th>CAM</th><th>CHO</th><th>MAN</th><th>POLIS</th>
          <th>M 1ªH</th><th>M 2ªH</th><th>T 1ªH</th><th>T 2ªH</th>
          <th>M 1ªH</th><th>M 2ªH</th><th>T 1ªH</th><th>T 2ªH</th>
          <th>Manhã</th><th>Tarde</th>
        </tr>
        <tr>
          ${renderSlot(scale, 'diurno.brigadas.sant', 'DIURNO', '', 'Brigada SANT', rp)}
          ${renderSlot(scale, 'diurno.brigadas.cam', 'DIURNO', '', 'Brigada CAM', rp)}
          ${renderSlot(scale, 'diurno.brigadas.cho', 'DIURNO', '', 'Brigada CHO', rp)}
          ${renderSlot(scale, 'diurno.brigadas.man', 'DIURNO', '', 'Brigada MAN', rp)}
          ${renderSlot(scale, 'diurno.brigadas.polis', 'DIURNO', '', 'Brigada POLIS', rp)}
          ${renderSlot(scale, 'diurno.visitas.acesso_m1', 'DIURNO', 'Visitas', 'Visitas Acesso M 1ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.acesso_m2', 'DIURNO', 'Visitas', 'Visitas Acesso M 2ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.acesso_t1', 'DIURNO', 'Visitas', 'Visitas Acesso T 1ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.acesso_t2', 'DIURNO', 'Visitas', 'Visitas Acesso T 2ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.parl_m1', 'DIURNO', 'Visitas', 'Parlatório M 1ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.parl_m2', 'DIURNO', 'Visitas', 'Parlatório M 2ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.parl_t1', 'DIURNO', 'Visitas', 'Parlatório T 1ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.parl_t2', 'DIURNO', 'Visitas', 'Parlatório T 2ªH', rp)}
          ${renderSlot(scale, 'diurno.visitas.sacos_m', 'DIURNO', 'Visitas', 'Sacos Manhã', rp)}
          ${renderSlot(scale, 'diurno.visitas.sacos_t', 'DIURNO', 'Visitas', 'Sacos Tarde', rp)}
        </tr>
      </table>

      <div class="extras-grid">
        <table class="grid-table compact-table">
          <tr>
            <th style="width:36%;">Rendições</th>
            <th style="width:32%;">12h00</th>
            <th style="width:32%;">13h00</th>
          </tr>
          <tr>
            <th>Portaria</th>
            ${renderSlot(scale, 'diurno.rendicoes.portaria_12', 'DIURNO', 'Portaria', 'Rendição Portaria 12h00', rp)}
            ${renderSlot(scale, 'diurno.rendicoes.portaria_13', 'DIURNO', 'Portaria', 'Rendição Portaria 13h00', rp)}
          </tr>
          <tr>
            <th>Zona Prisional</th>
            ${renderSlot(scale, 'diurno.rendicoes.zp_12', 'DIURNO', 'Zona Prisional', 'Rendição ZP 12h00', rp)}
            ${renderSlot(scale, 'diurno.rendicoes.zp_13', 'DIURNO', 'Zona Prisional', 'Rendição ZP 13h00', rp)}
          </tr>
          <tr>
            <th>Posto 2</th>
            ${renderSlot(scale, 'diurno.rendicoes.posto2_12', 'DIURNO', 'Posto 2', 'Rendição Posto 2 12h00', rp)}
            ${renderSlot(scale, 'diurno.rendicoes.posto2_13', 'DIURNO', 'Posto 2', 'Rendição Posto 2 13h00', rp)}
          </tr>
          <tr>
            <th>CCTV</th>
            ${renderSlot(scale, 'diurno.rendicoes.cctv_12', 'DIURNO', 'CCTV', 'Rendição CCTV 12h00', rp)}
            ${renderSlot(scale, 'diurno.rendicoes.cctv_13', 'DIURNO', 'CCTV', 'Rendição CCTV 13h00', rp)}
          </tr>
        </table>

        <div class="dilig-box">
          <label for="diligenciasInput">Diligências:</label>
          <textarea id="diligenciasInput" class="obs-textarea mini-textarea" placeholder="Indique diligências do dia...">${esc(scale.diurno.diligencias || '')}</textarea>
          <label for="outrosServicosInput" style="margin-top:6px;">Outros Serviços:</label>
          <textarea id="outrosServicosInput" class="obs-textarea mini-textarea" placeholder="Outros serviços atribuídos...">${esc(scale.diurno.outrosServicos || '')}</textarea>
        </div>
      </div>

      <div class="section-bar">Elementos de Serviço ao T3 (16:00 - 00:00) — Zona Prisional após as 19:00</div>
      <table class="grid-table">
        <tr>
          <th colspan="2">Zona Prisional — 1.º Piso</th>
          <th colspan="2">Zona Prisional — 2.º Piso</th>
          <th colspan="2">Posto 2</th>
          <th colspan="2">Portaria</th>
          <th>CCTV</th>
          <th>Torre</th>
        </tr>
        <tr>
          ${renderSlot(scale, 't3.piso1_1', 'T3', 'Zona Prisional', 'T3 1º Piso', rp)}
          ${renderSlot(scale, 't3.piso1_2', 'T3', 'Zona Prisional', 'T3 1º Piso (2)', rp)}
          ${renderSlot(scale, 't3.piso2_1', 'T3', 'Zona Prisional', 'T3 2º Piso', rp)}
          ${renderSlot(scale, 't3.piso2_2', 'T3', 'Zona Prisional', 'T3 2º Piso (2)', rp)}
          ${renderSlot(scale, 't3.posto2_1', 'T3', 'Posto 2', 'T3 Posto 2', rp)}
          ${renderSlot(scale, 't3.posto2_2', 'T3', 'Posto 2', 'T3 Posto 2 (2)', rp)}
          ${renderSlot(scale, 't3.portaria_1', 'T3', 'Portaria', 'T3 Portaria', rp)}
          ${renderSlot(scale, 't3.portaria_2', 'T3', 'Portaria', 'T3 Portaria (2)', rp)}
          ${renderSlot(scale, 't3.cctv_1', 'T3', 'CCTV', 'T3 CCTV', rp)}
          ${renderSlot(scale, 't3.torre_1', 'T3', 'Torre', 'T3 Torre', rp)}
        </tr>
      </table>

      <div class="section-bar">Trocas de Serviço / Folgas / Faltas / Férias (Automático da Turnos EP)</div>
      <table class="grid-table">
        <tr>
          <th style="width:14%;">Trocas T0</th>
          <td style="text-align:left;width:19%;">${esc(analysis.swaps.t0.join(' | ') || '—')}</td>
          <th style="width:17%;">Trocas T1/T2/Dia</th>
          <td style="text-align:left;width:20%;">${esc(analysis.swaps.diurno.join(' | ') || '—')}</td>
          <th style="width:12%;">Trocas T3</th>
          <td style="text-align:left;width:18%;">${esc(analysis.swaps.t3.join(' | ') || '—')}</td>
        </tr>
        <tr>
          <th>Folgas (O/GF/GT/DC)</th>
          <td colspan="5" style="text-align:left;">${formatAbsenceList(analysis.byShift.FOLGAS)}</td>
        </tr>
        <tr>
          <th>Faltas / Outros (A/AS/PAT)</th>
          <td colspan="2" style="text-align:left;">${formatAbsenceList(analysis.byShift.FALTAS)}</td>
          <th>Férias (F)</th>
          <td colspan="2" style="text-align:left;">${formatAbsenceList(analysis.byShift.FERIAS)}</td>
        </tr>
      </table>

      <div style="margin-top:8px;">
        <label style="font-weight:700;font-size:12px;display:block;margin-bottom:3px;" for="obsInput">Observações:</label>
        <textarea id="obsInput" class="obs-textarea">${esc(scale.observacoes || '')}</textarea>
      </div>
      <div class="sign-line">O Chefe: ______________________________________________</div>
    `;

    sheetEl.querySelectorAll('.slot-cell').forEach((td) => {
      td.addEventListener('click', () => {
        openSlotPicker(
          td.dataset.path,
          td.dataset.shift,
          td.dataset.post,
          td.dataset.title,
          analysis
        );
      });
    });

    const bindText = (id, setter) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        setter(el.value);
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    };

    bindText('obsInput', (v) => { scale.observacoes = v; });
    bindText('diligenciasInput', (v) => { scale.diurno.diligencias = v; });
    bindText('outrosServicosInput', (v) => { scale.diurno.outrosServicos = v; });
  }

  function openSlotPicker(path, shiftKey, postGroup, title, analysis) {
    document.getElementById('modalTitle').textContent = `Atribuir: ${title}`;

    let pool = [];
    if (shiftKey === 'T0') pool = analysis.byShift.T0;
    else if (shiftKey === 'T1') pool = analysis.byShift.T1;
    else if (shiftKey === 'T2') pool = analysis.byShift.T2;
    else if (shiftKey === 'T3') pool = analysis.byShift.T3;
    else pool = analysis.diurnoAll;

    const useShortName = path.startsWith('chefia.');
    const body = document.getElementById('modalBody');
    let html = `<div style="margin-bottom:10px;display:flex;gap:6px;">
      <input id="manualSlotInput" type="text" placeholder="Escrever manualmente (ex: 11\\14)..." style="flex:1;padding:6px 8px;border:1px solid #cbd5e1;border-radius:5px;" value="${esc(getNested(getOrCreateCurrentDayScale(), path))}" />
      <button class="btn btn-accent" id="btnManualApply">OK</button>
      <button class="btn btn-light" id="btnSlotClear">Limpar</button>
    </div>`;

    if (pool.length === 0) {
      html += `<p style="color:#64748b;font-size:13px;">Sem elementos de serviço neste turno (${esc(shiftKey)}).</p>`;
    } else {
      html += pool.map((info) => {
        const restr = postGroup && info.restricted.includes(postGroup);
        const valToSet = useShortName ? info.shortName : info.label;
        return `<div class="pick-item ${restr ? 'restricted' : ''}" data-val="${esc(valToSet)}">
          <div>
            <strong>${esc(info.label)}</strong> — ${esc(info.shortName)}
            <span class="role-tag">${esc(info.mainRole)}</span>
          </div>
          <div style="font-size:11px;color:${restr ? '#b91c1c' : '#059669'};font-weight:700;">
            ${restr ? '⚠️ Restrição' : 'Disponível'}
          </div>
        </div>`;
      }).join('');
    }

    body.innerHTML = html;
    document.getElementById('slotModal').classList.remove('hidden');

    const applyVal = (v) => {
      const scale = getOrCreateCurrentDayScale();
      setNested(scale, path, v);
      scale.manualEdited = true;
      scale.updatedAt = Date.now();
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
      closeModal();
      renderEscalaTab();
    };

    body.querySelectorAll('.pick-item').forEach((item) => {
      item.addEventListener('click', () => applyVal(item.dataset.val));
    });
    document.getElementById('btnManualApply').onclick = () => {
      applyVal(document.getElementById('manualSlotInput').value.trim());
    };
    document.getElementById('btnSlotClear').onclick = () => applyVal('');
  }

  function closeModal() {
    document.getElementById('slotModal').classList.add('hidden');
  }

  function renderProfilesTab() {
    const tbody = document.getElementById('profilesTbody');
    const elements = Array.isArray(turnosState && turnosState.elements) ? [...turnosState.elements] : [];
    elements.sort((a, b) => EscalaEngine.getScaleNumValue(a) - EscalaEngine.getScaleNumValue(b));

    if (elements.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:20px;">Clique em "Sincronizar" para carregar os elementos da Turnos EP.</td></tr>';
      return;
    }

    tbody.innerHTML = elements.map((el) => {
      const id = String(el.id);
      const prof = escalaData.profiles[id] || { mainRole: 'Guarda (Geral)', restricted: [] };
      const roleOpts = EscalaEngine.MAIN_ROLES.map(
        (r) => `<option value="${esc(r)}" ${prof.mainRole === r ? 'selected' : ''}>${esc(r)}</option>`
      ).join('');
      const restrHtml = EscalaEngine.RESTRICTED_POSTS.map((p) => {
        const checked = (prof.restricted || []).includes(p);
        return `<label class="${checked ? 'checked' : ''}">
          <input type="checkbox" data-el="${esc(id)}" data-post="${esc(p)}" ${checked ? 'checked' : ''} /> ${esc(p)}
        </label>`;
      }).join('');

      return `<tr>
        <td><strong>${esc(el.scaleNum || '—')}</strong></td>
        <td>${esc(el.name)} <span style="color:#64748b;font-size:12px;">(${esc(el.scaleName || '')})</span></td>
        <td><select data-role-el="${esc(id)}">${roleOpts}</select></td>
        <td><div class="restr-checks">${restrHtml}</div></td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('select[data-role-el]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const id = sel.dataset.roleEl;
        if (!escalaData.profiles[id]) escalaData.profiles[id] = { mainRole: 'Guarda (Geral)', restricted: [] };
        escalaData.profiles[id].mainRole = sel.value;
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    tbody.querySelectorAll('input[type="checkbox"][data-el]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.el;
        const post = cb.dataset.post;
        if (!escalaData.profiles[id]) escalaData.profiles[id] = { mainRole: 'Guarda (Geral)', restricted: [] };
        const arr = new Set(escalaData.profiles[id].restricted || []);
        if (cb.checked) arr.add(post);
        else arr.delete(post);
        escalaData.profiles[id].restricted = Array.from(arr);
        cb.parentElement.classList.toggle('checked', cb.checked);
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });
  }

  function buildChamadaCard(key, title, list, swapsList, graduadoName, scale, dateStr) {
    const meta = scale.chamada[key] || { presencas: '', faltas: '', dispensado: '', obs: '' };
    const swapRows = swapsList.length
      ? swapsList.map((sw) => `
        <tr>
          <td style="text-align:left;">${esc(sw.ownerName || '—')}</td>
          <td><strong>${esc(sw.ownerLabel)}</strong></td>
          <td style="text-align:left;">${esc(sw.doerName || '—')}</td>
          <td><strong>${esc(sw.doerLabel)}</strong></td>
          <td>${esc(sw.dn || '')}</td>
        </tr>`).join('')
      : '<tr><td colspan="5" style="color:#64748b;">Sem trocas registadas para este turno</td></tr>';

    return `
      <div class="card chamada-sheet">
        <div class="chamada-hdr">
          <h3>ESTABELECIMENTO PRISIONAL REGIONAL DE CALDAS DA RAINHA</h3>
          <p class="chamada-sub">${esc(title)}</p>
          <p class="chamada-date"><strong>Chamada:</strong> ${esc(dateStr)}</p>
        </div>

        <table class="grid-table">
          <tr>
            <th style="width:10%;">Nr. Esc.</th>
            <th style="width:40%;">Nome</th>
            <th style="width:16%;">Turnos</th>
            <th style="width:34%;">Assinatura</th>
          </tr>
          ${list.length
            ? list.map((i) => `<tr style="height:28px;"><td><strong>${esc(i.label)}</strong></td><td style="text-align:left;">${esc(i.el.name)}</td><td>${esc(i.codes.join(' + '))}</td><td></td></tr>`).join('')
            : '<tr><td colspan="4">Sem elementos</td></tr>'}
        </table>

        <div class="chamada-obs-box">
          <label>Obs.</label>
          <textarea class="obs-textarea mini-textarea" data-chamada-obs="${esc(key)}">${esc(meta.obs || '')}</textarea>
        </div>

        <div class="chamada-footer-grid">
          <table class="grid-table compact-table">
            <tr><th colspan="2">Totais</th></tr>
            <tr>
              <th style="text-align:left;">Escalados</th>
              <td><strong>${list.length}</strong></td>
            </tr>
            <tr>
              <th style="text-align:left;">Presenças</th>
              <td><input type="text" class="stat-input" data-chamada-stat="${esc(key)}.presencas" value="${esc(meta.presencas)}" /></td>
            </tr>
            <tr>
              <th style="text-align:left;">Faltas</th>
              <td><input type="text" class="stat-input" data-chamada-stat="${esc(key)}.faltas" value="${esc(meta.faltas)}" /></td>
            </tr>
            <tr>
              <th style="text-align:left;">Dispensado</th>
              <td><input type="text" class="stat-input" data-chamada-stat="${esc(key)}.dispensado" value="${esc(meta.dispensado)}" /></td>
            </tr>
          </table>

          <table class="grid-table compact-table">
            <tr><th colspan="5">Trocas de Serviço</th></tr>
            <tr>
              <th>Escalado</th>
              <th style="width:11%;">Nº Esc.</th>
              <th>Efectua o Serviço</th>
              <th style="width:11%;">Nº Esc.</th>
              <th style="width:10%;">D/N</th>
            </tr>
            ${swapRows}
          </table>
        </div>

        <div class="sign-line">
          O Graduado de Serviço${graduadoName ? ` (${esc(graduadoName)})` : ''}: ______________________________________
        </div>
      </div>`;
  }

  function renderChamadaTab() {
    const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles);
    const scale = getOrCreateCurrentDayScale();
    const [y, m, d] = currentDate.split('-').map(Number);
    const dateStr = `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
    const gradDiurno = [scale.chefia.gradT1, scale.chefia.gradT2].filter(Boolean).join(' / ');

    const container = document.getElementById('chamadaContainer');
    container.innerHTML = `
      <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button class="btn btn-accent" id="btnPrintChamadasOnly">🖨️ Imprimir só Folhas de Chamada</button>
        <button class="btn btn-light" id="btnPrintEscalaAndChamadas">🖨️ Imprimir Escala + Chamadas</button>
      </div>
      <div class="chamada-sheets-wrap">
        ${buildChamadaCard('T0', 'Serviço de Vigilância 1.º Turno — T0 (00:00 - 08:00)', analysis.byShift.T0, analysis.swapDetails.t0, scale.chefia.gradT0, scale, dateStr)}
        ${buildChamadaCard('DIURNO', 'Serviço de Vigilância T1, T2 e Horário Rígido (08:00 - 16:00 e 08:00 - 19:00)', analysis.diurnoAll, analysis.swapDetails.diurno, gradDiurno, scale, dateStr)}
        ${buildChamadaCard('T3', 'Serviço de Vigilância 4.º Turno — T3 (16:00 - 00:00)', analysis.byShift.T3, analysis.swapDetails.t3, scale.chefia.gradT3, scale, dateStr)}
      </div>
    `;

    container.querySelectorAll('textarea[data-chamada-obs]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const k = ta.dataset.chamadaObs;
        scale.chamada[k].obs = ta.value;
        scale.manualEdited = true;
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    container.querySelectorAll('input[data-chamada-stat]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const [k, field] = inp.dataset.chamadaStat.split('.');
        scale.chamada[k][field] = inp.value;
        scale.manualEdited = true;
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    document.getElementById('btnPrintChamadasOnly').onclick = () => triggerPrint('chamada');
    document.getElementById('btnPrintEscalaAndChamadas').onclick = () => triggerPrint('all');
  }

  function triggerPrint(mode) {
    if (mode === 'all') {
      renderEscalaTab();
      renderChamadaTab();
    } else if (mode === 'chamada') {
      renderChamadaTab();
    } else {
      renderEscalaTab();
    }
    document.body.dataset.printMode = mode || 'escala';
    window.print();
  }

  function renderAll() {
    document.getElementById('datePicker').value = currentDate;
    document.getElementById('tabEscala').classList.toggle('hidden', currentTab !== 'escala');
    document.getElementById('tabPerfis').classList.toggle('hidden', currentTab !== 'perfis');
    document.getElementById('tabChamada').classList.toggle('hidden', currentTab !== 'chamada');
    document.getElementById('tabConfig').classList.toggle('hidden', currentTab !== 'config');
    document.body.dataset.printMode = currentTab === 'chamada' ? 'chamada' : 'escala';

    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === currentTab);
    });

    if (currentTab === 'escala') renderEscalaTab();
    else if (currentTab === 'perfis') renderProfilesTab();
    else if (currentTab === 'chamada') renderChamadaTab();
    else if (currentTab === 'config') {
      document.getElementById('cfgUrlInput').value = cfg.execUrl;
      document.getElementById('cfgSecretInput').value = cfg.secret;
    }
  }

  function init() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentTab = btn.dataset.tab;
        renderAll();
      });
    });

    document.getElementById('btnPrevDay').onclick = () => {
      currentDate = HorasEPTurnosReader.addDaysISO(currentDate, -1);
      renderAll();
    };
    document.getElementById('btnNextDay').onclick = () => {
      currentDate = HorasEPTurnosReader.addDaysISO(currentDate, 1);
      renderAll();
    };
    document.getElementById('btnToday').onclick = () => {
      currentDate = HorasEPTurnosReader.formatDateISO(new Date());
      renderAll();
    };
    document.getElementById('datePicker').onchange = (e) => {
      if (e.target.value) {
        currentDate = e.target.value;
        renderAll();
      }
    };

    document.getElementById('btnSync').onclick = syncFromDrive;
    document.getElementById('btnSaveDrive').onclick = saveToDrive;
    document.getElementById('btnSaveProfiles').onclick = saveToDrive;

    document.getElementById('btnAutoFill').onclick = () => {
      const existing = escalaData.days[currentDate];
      const { scale } = EscalaEngine.autoFillDayScale(turnosState, currentDate, escalaData.profiles, existing);
      escalaData.days[currentDate] = scale;
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
      showToast('Escala preenchida automaticamente com base nas regras!');
      renderAll();
    };

    document.getElementById('btnPrint').onclick = () => {
      triggerPrint(currentTab === 'chamada' ? 'chamada' : 'escala');
    };
    document.getElementById('btnCloseModal').onclick = closeModal;
    document.getElementById('slotModal').onclick = (e) => {
      if (e.target.id === 'slotModal') closeModal();
    };

    document.getElementById('btnSaveCfg').onclick = () => {
      cfg.execUrl = document.getElementById('cfgUrlInput').value.trim();
      cfg.secret = document.getElementById('cfgSecretInput').value.trim();
      saveCfg();
      showToast('Configuração guardada!');
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    renderAll();
    syncFromDrive();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
