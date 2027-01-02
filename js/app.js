/* Escala EP v1.2.70 — Interface, Login (Turnos EP), 4 Níveis de Acesso, Sincronização Drive, Diligências, Chamadas, Relatórios e Modelos de Impressão Modernos */
(function () {
  'use strict';

  const CFG_KEY = 'escala_ep_cfg_v1';
  const LOCAL_ESCALA_KEY = 'escala_ep_data_v1';
  const LOCAL_TURNOS_KEY = 'escala_ep_turnos_cache_v1';
  const SESSION_KEY = 'escala_ep_session_v1';
  const SIMPLEX_KEY = 'escala_ep_force_simplex_v1';
  const SUPABASE_URL = 'https://zauzqdnppzayqwngpaog.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_gX5hkGh8Ny3tnL2FBDJ-XA_sezNpsM7';
  const sbClient = (typeof window !== 'undefined' && window.supabase)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

  const DEFAULT_EXEC_URL = 'https://script.google.com/macros/s/AKfycbyhES5vW4NKia7WdY8czF-CadZiViqZSixm0RKBe46JwwqKgPQoWurJjHHX2GfEov4pUA/exec';
  const DEFAULT_SECRET = 'k9mP2vL8xQ4nR7zT1wY6jH3';

  const MONTH_NAMES = [
    'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
    'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
  ];

  const ROLE_LABELS = {
    '1': 'Nível 1 · Admin',
    '1a': 'Nível 1a · Escalador',
    '2': 'Nível 2 · Graduado',
    '3': 'Nível 3 · Elemento'
  };

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getElementFirstLastName(infoOrEl, fallbackName) {
    const el = (infoOrEl && infoOrEl.el) ? infoOrEl.el : infoOrEl;
    const full = String((el && el.name) || fallbackName || '').trim();
    if (full) {
      return (window.HorasEPTurnosReader && HorasEPTurnosReader.getFirstAndLastName)
        ? HorasEPTurnosReader.getFirstAndLastName(full)
        : full;
    }
    return String((infoOrEl && infoOrEl.shortName) || (el && el.scaleName) || '').trim();
  }

  function extractTurnosState(raw) {
    if (!raw || typeof raw !== 'object') {
      return { elements: [], guests: [], schedules: [], swapRules: [], manualOverrides: {}, escaladorNotes: {}, escaladorShiftNotes: {} };
    }
    const inner = (raw.extra && raw.extra.turnosEpState && typeof raw.extra.turnosEpState === 'object')
      ? raw.extra.turnosEpState
      : raw;

    const mergedEscNotes = Object.assign(
      {},
      (raw.escaladorShiftNotes && typeof raw.escaladorShiftNotes === 'object') ? raw.escaladorShiftNotes : {},
      (inner.escaladorShiftNotes && typeof inner.escaladorShiftNotes === 'object') ? inner.escaladorShiftNotes : {},
      (raw.escaladorNotes && typeof raw.escaladorNotes === 'object') ? raw.escaladorNotes : {},
      (inner.escaladorNotes && typeof inner.escaladorNotes === 'object') ? inner.escaladorNotes : {}
    );

    return Object.assign({}, inner, {
      elements: Array.isArray(inner.elements) ? inner.elements : (Array.isArray(raw.team) ? raw.team : []),
      guests: Array.isArray(inner.guests) ? inner.guests : (Array.isArray(raw.guests) ? raw.guests : []),
      schedules: Array.isArray(inner.schedules) ? inner.schedules : (Array.isArray(raw.schedules) ? raw.schedules : []),
      swapRules: Array.isArray(inner.swapRules) ? inner.swapRules : (Array.isArray(raw.swaps) ? raw.swaps : []),
      manualOverrides: (inner.manualOverrides && typeof inner.manualOverrides === 'object') ? inner.manualOverrides : {},
      escaladorNotes: mergedEscNotes,
      escaladorShiftNotes: mergedEscNotes,
      roleOverrides: Array.isArray(inner.roleOverrides)
        ? inner.roleOverrides
        : (Array.isArray(raw.roleOverrides) ? raw.roleOverrides : [])
    });
  }

  function appendUniqueObsLines(existingText, incomingLines) {
    const base = String(existingText || '').trim();
    const cleanIncoming = (Array.isArray(incomingLines) ? incomingLines : [])
      .map((l) => String(l || '').trim())
      .filter(Boolean);
    if (cleanIncoming.length === 0) return { changed: false, value: base };

    const existingSet = new Set(
      base ? base.split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter(Boolean) : []
    );
    const toAppend = [];
    cleanIncoming.forEach((line) => {
      const norm = line.toLowerCase();
      if (!existingSet.has(norm)) {
        existingSet.add(norm);
        toAppend.push(line);
      }
    });
    if (toAppend.length === 0) return { changed: false, value: base };
    return {
      changed: true,
      value: base ? `${base}\n${toAppend.join('\n')}` : toAppend.join('\n')
    };
  }

  function mapNoteToRelatorioKey(rawTurno, rawShiftCode, elId, dateISO, turnosReaderRef) {
    const mapCode = (val) => {
      const c = String(val || '').trim().toUpperCase();
      if (c === 'T0') return 'T0';
      if (c === 'T1_T2' || c === 'T1T2' || c === 'T1' || c === 'T2' || c === 'DIURNO' || c === 'DIA' || c === 'PAT') return 'T1T2';
      if (c === 'T3') return 'T3';
      return '';
    };

    const direct = mapCode(rawTurno) || mapCode(rawShiftCode);
    if (direct) return direct;

    // Fallback: verifica o turno efetivo do elemento nesse dia na Turnos EP
    if (turnosReaderRef && elId && dateISO) {
      const items = turnosReaderRef.getDayItemsForElement(Number(elId), dateISO) || [];
      for (let i = 0; i < items.length; i++) {
        const mapped = mapCode(items[i] && items[i].code);
        if (mapped) return mapped;
      }
    }
    return 'T1T2';
  }

  function applyEscaladorNotesToScale(scale, dateISO) {
    if (!scale || !dateISO) return false;
    const notesMap = Object.assign(
      {},
      (turnosState && turnosState.escaladorShiftNotes) || {},
      (turnosState && turnosState.escaladorNotes) || {}
    );
    const elements = Array.isArray(turnosState && turnosState.elements) ? turnosState.elements : [];
    const elById = new Map(elements.map((e) => [String(e.id), e]));

    const dayEntries = [];
    Object.entries(notesMap).forEach(([key, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      const sendDiaria = Boolean(entry.sendToEscalaDiaria || entry.sendToEscalaEp);
      const sendRelatorio = Boolean(entry.sendToRelatorioGraduado);
      if (!sendDiaria && !sendRelatorio) return;

      const text = String(entry.text || '').trim();
      if (!text) return;

      const parts = String(key).split('|');
      if (parts[0] !== dateISO) return;

      const elIdStr = String(parts[1] || '');
      const el = elById.get(elIdStr);
      const scaleNumVal = el && window.EscalaEngine ? EscalaEngine.getScaleNumValue(el) : 999999;
      const elName = el
        ? String(el.scaleName || el.usualName || el.name || '').trim()
        : (elIdStr ? `El.${elIdStr}` : '');
      const srhTag = el && String(el.srh || '').trim() ? ` · SRH ${String(el.srh).trim()}` : '';
      const elTag = el
        ? `${el.scaleNum ? `[${el.scaleNum}] ` : ''}${elName}${srhTag}`.trim()
        : elName;
      const rawShiftTag = String(entry.shiftCode || (parts[2] ? String(parts[2]).split('_')[0] : '')).trim().toUpperCase();
      const shiftTag = rawShiftTag && rawShiftTag !== 'SEM' ? rawShiftTag : '';
      const formattedLine = elTag
        ? `${elTag}${shiftTag ? ` (${shiftTag})` : ''}: ${text}`
        : text;

      dayEntries.push({
        elIdStr,
        scaleNumVal,
        elName,
        sendDiaria,
        sendRelatorio,
        relatorioTurno: entry.relatorioTurno || '',
        rawShiftTag,
        formattedLine
      });
    });

    if (dayEntries.length === 0) return false;

    dayEntries.sort((a, b) => {
      if (a.scaleNumVal !== b.scaleNumVal) return a.scaleNumVal - b.scaleNumVal;
      return a.elName.localeCompare(b.elName, 'pt', { sensitivity: 'base' });
    });

    let changed = false;

    // 1. Acrescentar nas "Observações:" da Escala Diária (sem apagar o que já existe)
    const diariaLines = dayEntries.filter((e) => e.sendDiaria).map((e) => e.formattedLine);
    if (diariaLines.length > 0) {
      const resDiaria = appendUniqueObsLines(scale.observacoes, diariaLines);
      if (resDiaria.changed) {
        scale.observacoes = resDiaria.value;
        changed = true;
      }
    }

    // 2. Acrescentar na "Obs." da Pág. 1 do Relatório do Graduado de Serviço (turno correspondente)
    const relEntries = dayEntries.filter((e) => e.sendRelatorio);
    if (relEntries.length > 0) {
      let turnosReaderRef = null;
      if (window.HorasEPTurnosReader && typeof HorasEPTurnosReader.createTurnosReader === 'function') {
        turnosReaderRef = HorasEPTurnosReader.createTurnosReader(turnosState);
      }

      const relLinesByKey = { T0: [], T1T2: [], T3: [] };
      relEntries.forEach((item) => {
        const repKey = mapNoteToRelatorioKey(item.relatorioTurno, item.rawShiftTag, item.elIdStr, dateISO, turnosReaderRef);
        if (relLinesByKey[repKey]) {
          relLinesByKey[repKey].push(item.formattedLine);
        }
      });

      if (!scale.relatorios || typeof scale.relatorios !== 'object') {
        scale.relatorios = {};
      }
      ['T0', 'T1T2', 'T3'].forEach((repKey) => {
        if (relLinesByKey[repKey].length === 0) return;
        const rep = window.EscalaEngine
          ? EscalaEngine.ensureReportShape(scale.relatorios[repKey], repKey)
          : (scale.relatorios[repKey] || { obs: '' });
        const resRep = appendUniqueObsLines(rep.obs, relLinesByKey[repKey]);
        if (resRep.changed) {
          rep.obs = resRep.value;
          scale.relatorios[repKey] = rep;
          changed = true;
        }
      });
    }

    return changed;
  }

  let cfg = loadCfg();
  let turnosState = extractTurnosState(loadLocal(LOCAL_TURNOS_KEY));
  let escalaData = loadLocal(LOCAL_ESCALA_KEY) || { profiles: {}, days: {}, _updatedAt: 0 };
  let currentUser = loadLocal(SESSION_KEY) || null;
  let currentDate = HorasEPTurnosReader.formatDateISO(new Date());
  let currentTab = 'escala';
  let currentReportShift = 'T0';
  const UNDO_AUTOFILL_KEY = 'escala_ep_autofill_undo_v1';
  let profilesDirty = false;
  let profilesAutoSaveTimer = null;
  const autoFillUndoStack = loadAutoFillUndoMap(); // dateISO -> array of previous day snapshots

  function loadAutoFillUndoMap() {
    try {
      const raw = localStorage.getItem(UNDO_AUTOFILL_KEY);
      if (!raw) return new Map();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return new Map();
      const m = new Map();
      Object.entries(parsed).forEach(([dKey, arr]) => {
        if (Array.isArray(arr) && arr.length > 0) {
          m.set(dKey, arr.slice(-10));
        }
      });
      return m;
    } catch (e) {
      return new Map();
    }
  }

  function saveAutoFillUndoMap() {
    try {
      const obj = {};
      autoFillUndoStack.forEach((arr, dKey) => {
        if (Array.isArray(arr) && arr.length > 0) {
          obj[dKey] = arr.slice(-10);
        }
      });
      localStorage.setItem(UNDO_AUTOFILL_KEY, JSON.stringify(obj));
    } catch (e) {}
  }

  function updateAutoFillUndoButtonUI() {
    const btn = document.getElementById('btnUndoAutoFill');
    if (!btn) return;
    const perms = getPermissions();
    const stack = autoFillUndoStack.get(currentDate) || [];
    const show = Boolean(perms.canAutoFill && stack.length > 0);
    btn.classList.toggle('hidden', !show);
    if (show) {
      btn.title = `Reverter Auto-Preencher (${stack.length} versão/ões anterior(es) disponível(eis))`;
    }
  }

  function updateProfilesSaveButtonUI() {
    const btn = document.getElementById('btnSaveProfiles');
    if (!btn) return;
    if (profilesDirty) {
      btn.classList.add('btn-save-attention');
      btn.textContent = '💾 Guardar Perfis na Base *';
    } else {
      btn.classList.remove('btn-save-attention');
      btn.textContent = '💾 Guardar Perfis na Base';
    }
  }

  function scheduleProfilesAutoSave() {
    profilesDirty = true;
    updateProfilesSaveButtonUI();
    clearTimeout(profilesAutoSaveTimer);
    if (!getPermissions().canSaveDrive) return;
    profilesAutoSaveTimer = setTimeout(() => {
      if (!profilesDirty) return;
      saveToDrive({ officializeCurrentDay: false, isProfilesAutoSave: true });
    }, 1200);
  }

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

  function isForceSimplexEnabled() {
    const v = localStorage.getItem(SIMPLEX_KEY);
    return v === null ? true : v === '1';
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function updateSyncStatus(txt) {
    const el = document.getElementById('syncStatusText');
    if (el) el.textContent = txt;
  }

  function updateOfficializeUI(scaleArg) {
    const banner = document.getElementById('officializeBanner');
    const btnSave = document.getElementById('btnSaveDrive');
    const sheetEl = document.getElementById('sheetDoc');
    const perms = getPermissions();
    const scale = scaleArg || escalaData.days[currentDate];

    const isBlank = !scale || Boolean(scale.isBlankDraft);
    const isOfficial = Boolean(scale && (scale.officialized || scale.savedOnDrive));
    const isDirty = Boolean(scale && scale.dirty);

    // 1. Destaque no botão Guardar Drive
    if (btnSave) {
      if (!isBlank && !isOfficial && perms.canEditEscala) {
        btnSave.classList.add('btn-save-attention');
        btnSave.textContent = '💾 Oficializar Base';
      } else if (!isBlank && isOfficial && isDirty && perms.canSaveDrive) {
        btnSave.classList.add('btn-save-attention');
        btnSave.textContent = '💾 Guardar Base *';
      } else {
        btnSave.classList.remove('btn-save-attention');
        btnSave.textContent = '💾 Guardar Base';
      }
    }

    // 2. Borda de rascunho na folha
    if (sheetEl) {
      sheetEl.classList.toggle('draft-sheet', !isBlank && !isOfficial && perms.canEditEscala);
    }

    // 3. Faixa visual no topo da Escala Diária (apenas para Admin / Escalador)
    if (!banner) return;
    if (!perms.canEditEscala || isBlank) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }

    banner.classList.remove('hidden', 'is-draft', 'is-dirty', 'is-official');

    if (!isOfficial) {
      banner.classList.add('is-draft');
      banner.innerHTML = `
        <span>⚠️ <strong>Rascunho local — Falta oficializar na Base.</strong> Esta escala ainda não está guardada na Base.</span>
        <button type="button" class="btn-officialize-now" id="btnBannerOfficialize">💾 Oficializar agora</button>
      `;
    } else if (isDirty) {
      banner.classList.add('is-dirty');
      banner.innerHTML = `
        <span>ℹ️ <strong>Alterações locais por guardar.</strong> Guarde na Base para atualizar a escala oficial.</span>
        <button type="button" class="btn-officialize-now" id="btnBannerOfficialize">💾 Guardar alterações</button>
      `;
    } else {
      banner.classList.add('is-official');
      banner.innerHTML = `<span>✅ <strong>Escala oficializada na Base.</strong></span>`;
    }

    const btnNow = document.getElementById('btnBannerOfficialize');
    if (btnNow) {
      btnNow.onclick = () => saveToDrive({ officializeCurrentDay: true });
    }
  }

  // ==================== AUTENTICAÇÃO E PERMISSÕES ====================
  function normalizeRoleLevel(rawRole) {
    const r = String(rawRole == null ? '' : rawRole).trim().toLowerCase();
    if (r === '1' || r === 'admin' || r === 'administrador' || r === 'nivel 1' || r === 'nível 1') return '1';
    if (r === '1a' || r === 'escalador' || r === 'chefia' || r === 'chefe' || r === 'nivel 1a' || r === 'nível 1a') return '1a';
    if (r === '2' || r === 'graduado' || r === 'nivel 2' || r === 'nível 2') return '2';
    return '3';
  }

  function getPermissions() {
    const lvl = currentUser ? normalizeRoleLevel(currentUser.level) : '3';
    return {
      level: lvl,
      label: ROLE_LABELS[lvl] || ROLE_LABELS['3'],
      canEditEscala: lvl === '1' || lvl === '1a',
      canAutoFill: lvl === '1' || lvl === '1a',
      canViewWarnings: lvl === '1' || lvl === '1a',
      canViewSidebar: lvl === '1' || lvl === '1a' || lvl === '2',
      canViewProfiles: lvl === '1' || lvl === '1a',
      canViewChamada: lvl === '1' || lvl === '1a' || lvl === '2',
      canViewRelatorios: lvl === '1' || lvl === '1a' || lvl === '2',
      canViewConfig: lvl === '1',
      canEditReportsAndChamada: lvl === '1' || lvl === '1a' || lvl === '2',
      canSaveDrive: lvl === '1' || lvl === '1a' || lvl === '2'
    };
  }

  function getTurnosUsersList() {
    const list = [];
    if (Array.isArray(turnosState && turnosState.elements)) list.push(...turnosState.elements);
    if (Array.isArray(turnosState && turnosState.guests)) list.push(...turnosState.guests);
    return list;
  }

  function getUserStoredPassword(u) {
    if (!u || typeof u !== 'object') return '';
    return String(u.password ?? u.pass ?? u.pwd ?? u.senha ?? u.pin ?? u.passwordHash ?? '').trim();
  }

  function getUserStoredLevel(u) {
    if (!u || typeof u !== 'object') return '3';
    return normalizeRoleLevel(u.accessLevel ?? u.role ?? u.level ?? u.nivel ?? u.perfil ?? '3');
  }

  function applyPermissionsUI() {
    const overlay = document.getElementById('loginOverlay');
    const badge = document.getElementById('userBadge');
    const isLogged = Boolean(currentUser && currentUser.email);

    if (overlay) overlay.classList.toggle('hidden', isLogged);
    if (!isLogged) {
      if (badge) badge.classList.add('hidden');
      const hint = document.getElementById('loginSyncHint');
      if (hint) {
        const count = getTurnosUsersList().length;
        hint.textContent = count > 0
          ? `${count} utilizadores sincronizados da Turnos EP`
          : 'Sem utilizadores em cache. Clique em Atualizar Lista.';
      }
      return;
    }

    const perms = getPermissions();
    if (badge) {
      badge.classList.remove('hidden');
      const nameEl = document.getElementById('userBadgeName');
      if (nameEl) nameEl.textContent = currentUser.name || currentUser.email;
      const roleEl = document.getElementById('userBadgeRole');
      if (roleEl) {
        roleEl.textContent = perms.label;
        roleEl.className = `user-role-pill lvl-${perms.level}`;
      }
    }

    const btnAutoFill = document.getElementById('btnAutoFill');
    updateAutoFillUndoButtonUI();
    const btnSaveDrive = document.getElementById('btnSaveDrive');
    const btnSaveProfiles = document.getElementById('btnSaveProfiles');
    if (btnAutoFill) btnAutoFill.classList.toggle('hidden', !perms.canAutoFill);
    if (btnSaveDrive) btnSaveDrive.classList.toggle('hidden', !perms.canSaveDrive);
    if (btnSaveProfiles) btnSaveProfiles.classList.toggle('hidden', !perms.canViewProfiles);

    const tabPerfisBtn = document.querySelector('.tab-btn[data-tab="perfis"]');
    const tabChamadaBtn = document.querySelector('.tab-btn[data-tab="chamada"]');
    const tabRelatoriosBtn = document.querySelector('.tab-btn[data-tab="relatorios"]');
    const tabConfigBtn = document.querySelector('.tab-btn[data-tab="config"]');

    if (tabPerfisBtn) tabPerfisBtn.classList.toggle('hidden', !perms.canViewProfiles);
    if (tabChamadaBtn) tabChamadaBtn.classList.toggle('hidden', !perms.canViewChamada);
    if (tabRelatoriosBtn) tabRelatoriosBtn.classList.toggle('hidden', !perms.canViewRelatorios);
    if (tabConfigBtn) tabConfigBtn.classList.toggle('hidden', !perms.canViewConfig);

    const sidebarEl = document.querySelector('.sidebar-panel');
    const layoutGrid = document.querySelector('#tabEscala .layout-grid');
    if (sidebarEl) sidebarEl.classList.toggle('hidden', !perms.canViewSidebar);
    if (layoutGrid) layoutGrid.classList.toggle('no-sidebar', !perms.canViewSidebar);

    if (!perms.canViewWarnings) {
      const warnBox = document.getElementById('warningsBox');
      if (warnBox) warnBox.classList.add('hidden');
    }

    document.body.classList.toggle('readonly-escala', !perms.canEditEscala);
    document.body.classList.toggle('readonly-all', !perms.canEditReportsAndChamada);

    if (
      (currentTab === 'perfis' && !perms.canViewProfiles) ||
      (currentTab === 'chamada' && !perms.canViewChamada) ||
      (currentTab === 'relatorios' && !perms.canViewRelatorios) ||
      (currentTab === 'config' && !perms.canViewConfig)
    ) {
      currentTab = 'escala';
    }
  }

  async function sha256Hex(str) {
    if (!window.crypto || !window.crypto.subtle) return str;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const pass = document.getElementById('loginPassword').value;
    if (errEl) errEl.classList.add('hidden');

    const showErr = (msg) => {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    };

    if (!sbClient) {
      return showErr('Ligação ao Supabase indisponível.');
    }
    if (!email) {
      return showErr('Introduza o seu email.');
    }

    let loginRes = null;
    try {
      const { data, error } = await sbClient.rpc('rpc_login', {
        p_email: email,
        p_password: pass
      });
      if (error) {
        return showErr(error.message || 'Erro ao validar credenciais no servidor.');
      }
      loginRes = data;
    } catch (err) {
      return showErr('Falha de rede ao contactar o servidor.');
    }

    if (!loginRes || !loginRes.ok) {
      return showErr((loginRes && loginRes.error) || 'Credenciais inválidas.');
    }

    if (loginRes.needsPasswordSetup) {
      return showErr('Esta conta ainda não tem palavra-passe definida. Entre primeiro na app Turnos EP para definir a sua palavra-passe.');
    }

    if (getTurnosUsersList().length === 0) {
      await syncFromDrive(true);
    }
    const matchedUser = getTurnosUsersList().find(
      (u) => Number(u.id) === Number(loginRes.id) && String(u.email || '').trim().toLowerCase() === email
    ) || getTurnosUsersList().find(
      (u) => String(u.email || '').trim().toLowerCase() === email
    );

    const resolvedLevel = normalizeRoleLevel(loginRes.level || (matchedUser ? getUserStoredLevel(matchedUser) : '3'));
    currentUser = {
      id: Number(loginRes.id),
      email: String(loginRes.email || email).trim(),
      name: (matchedUser && (matchedUser.scaleName || matchedUser.usualName || matchedUser.name)) || email,
      level: resolvedLevel
    };
    saveLocal(SESSION_KEY, currentUser);
    document.getElementById('loginPassword').value = '';
    showToast(`Bem-vindo, ${currentUser.name} (${ROLE_LABELS[currentUser.level]})`);
    renderAll();
  }

  function updateNavDayBadge() {
    const badge = document.getElementById('navDayBadge');
    if (!badge) return;
    const di = EscalaEngine.getDayTypeInfo(currentDate);
    badge.className = 'day-badge ' + di.kind;
    if (di.isHoliday) {
      badge.textContent = `${di.weekdayShort} · Feriado`;
      badge.title = `${di.weekday} — Feriado: ${di.holidayName}`;
    } else if (di.isWeekend) {
      badge.textContent = di.weekdayShort;
      badge.title = `${di.weekday} (Fim de Semana)`;
    } else {
      badge.textContent = di.weekdayShort;
      badge.title = di.weekday;
    }
  }

async function syncFromDrive(silentArg) {
  const silent = silentArg === true;
  if (profilesDirty && getPermissions().canSaveDrive) {
    clearTimeout(profilesAutoSaveTimer);
    await saveToDrive({ officializeCurrentDay: false, isProfilesAutoSave: true });
  }
  if (!sbClient) {
    showToast('Biblioteca do Supabase não carregada no index.html.');
    return;
  }
  if (!silent) showToast('A sincronizar com o Supabase...');
  const hint = document.getElementById('loginSyncHint');
  if (hint) hint.textContent = 'A sincronizar com o Supabase...';
  try {
    const minDateISO = HorasEPTurnosReader.addDaysISO(
      HorasEPTurnosReader.formatDateISO(new Date()),
      -90
    );
    const [
      resEl, resGuests, resSch, resSwaps, resManual, resEscNotes,
      resMeta, resProfiles, resDays
    ] = await Promise.all([
      sbClient.from('elements').select('id, name, category, scale_num, scale_name, usual_name, srh, email, level, gender'),
      sbClient.from('guests').select('id, name, email, notes, level, host_element_id, preferred_element_id, created_by_level'),
      sbClient.from('schedules').select('*'),
      sbClient.from('swap_rules').select('*'),
      sbClient.from('manual_overrides').select('*'),
      sbClient.from('escalador_notes').select('*'),
      sbClient.from('app_meta').select('*').eq('key', 'global_state').maybeSingle(),
      sbClient.from('escala_profiles').select('*'),
      sbClient.from('escala_days').select('*').or(`date_iso.gte.${minDateISO},date_iso.eq.${currentDate}`)
    ]);

    for (const r of [resEl, resGuests, resSch, resSwaps, resManual, resEscNotes, resMeta, resProfiles, resDays]) {
      if (r.error) throw r.error;
    }

    const elements = (resEl.data || []).map((r) => ({
      id: Number(r.id),
      name: r.name || '',
      category: r.category || 'Guarda',
      scaleNum: r.scale_num || '',
      scaleName: r.scale_name || '',
      usualName: r.usual_name || '',
      srh: r.srh || '',
      email: r.email || '',
      level: r.level || '3',
      password: '',
      gender: r.gender || ''
    }));

    const guests = (resGuests.data || []).map((g) => ({
      id: Number(g.id),
      name: g.name || '',
      email: g.email || '',
      notes: g.notes || '',
      password: '',
      level: g.level || '4',
      hostElementId: g.host_element_id ? Number(g.host_element_id) : null,
      preferredElementId: g.preferred_element_id ? Number(g.preferred_element_id) : null,
      createdByLevel: g.created_by_level || '3'
    }));

    const schedules = (resSch.data || []).map((s) => ({
      id: Number(s.id),
      elementId: Number(s.element_id),
      startDate: s.start_date,
      endDate: s.end_date,
      startCycleIndex: /^\d+$/.test(String(s.start_cycle_index)) ? Number(s.start_cycle_index) : s.start_cycle_index,
      autoRolling: Boolean(s.auto_rolling)
    }));

    const swapRules = (resSwaps.data || []).map((r) => r.data).filter(Boolean);

    const manualOverrides = {};
    (resManual.data || []).forEach((m) => {
      manualOverrides[m.override_key] = Array.isArray(m.items) ? m.items : [];
    });

    const escaladorNotes = {};
    (resEscNotes.data || []).forEach((en) => {
      escaladorNotes[en.esc_note_key] = en.payload || {};
    });

    const metaVal = (resMeta.data && resMeta.data.value) || {};
    const roleOverrides = Array.isArray(metaVal.roleOverrides) ? metaVal.roleOverrides : [];

    turnosState = extractTurnosState({
      elements,
      guests,
      schedules,
      swapRules,
      manualOverrides,
      escaladorNotes,
      escaladorShiftNotes: escaladorNotes,
      roleOverrides
    });
    saveLocal(LOCAL_TURNOS_KEY, turnosState);

    const profiles = {};
    (resProfiles.data || []).forEach((p) => {
      profiles[String(p.element_id)] = {
        mainRole: p.main_role || 'Guarda (Geral)',
        restricted: Array.isArray(p.restricted) ? p.restricted : []
      };
    });

    const days = {};
    (resDays.data || []).forEach((d) => {
      if (d.data && typeof d.data === 'object') {
        days[d.date_iso] = Object.assign({}, d.data, {
          savedOnDrive: true,
          officialized: true,
          isBlankDraft: false,
          dirty: false
        });
      }
    });

    escalaData = { profiles, days, _updatedAt: Date.now() };
    saveLocal(LOCAL_ESCALA_KEY, escalaData);

    updateSyncStatus(`Supabase OK (${turnosState.elements.length} elementos) às ${new Date().toLocaleTimeString('pt-PT')}`);
    if (!silent) {
      const toastEl = document.getElementById('toast');
      if (toastEl) { clearTimeout(toastEl._t); toastEl.classList.add('hidden'); }
    }
    renderAll();
  } catch (err) {
    console.error(err);
    updateSyncStatus('Erro na sincronização Supabase (modo offline)');
    showToast('Erro ao ligar ao Supabase: ' + (err.message || err));
    applyPermissionsUI();
  }
}

async function saveToDrive(options) {
  if (!getPermissions().canSaveDrive) {
    showToast('Sem permissão para guardar.');
    return;
  }
  if (!sbClient) {
    showToast('Biblioteca do Supabase não carregada.');
    return;
  }
  const opts = options || {};
  const officializeCurrentDay = opts.officializeCurrentDay !== false;
  const isProfilesAutoSave = Boolean(opts.isProfilesAutoSave);

  if (officializeCurrentDay && escalaData.days[currentDate]) {
    escalaData.days[currentDate].isBlankDraft = false;
    escalaData.days[currentDate].savedOnDrive = true;
    escalaData.days[currentDate].officialized = true;
    escalaData.days[currentDate].dirty = false;
    escalaData.days[currentDate].updatedAt = Date.now();
  }

  saveLocal(LOCAL_ESCALA_KEY, escalaData);
  showToast(isProfilesAutoSave ? 'A guardar Perfis no Supabase...' : 'A guardar Escala EP no Supabase...');

  try {
    // 1. Gravar Perfis e Restrições (apenas se houver alterações ou gravação explícita de perfis)
    if (profilesDirty || !officializeCurrentDay) {
      const profRows = Object.entries(escalaData.profiles || {}).map(([elId, p]) => ({
        element_id: String(elId),
        main_role: (p && p.mainRole) || 'Guarda (Geral)',
        restricted: (p && Array.isArray(p.restricted)) ? p.restricted : [],
        updated_at: new Date().toISOString()
      }));
      if (profRows.length > 0) {
        const { error } = await sbClient.from('escala_profiles').upsert(profRows, { onConflict: 'element_id' });
        if (error) throw error;
      }
    }

    // 2. Gravar o dia atual (se oficializado)
    if (officializeCurrentDay && escalaData.days[currentDate] && !escalaData.days[currentDate].isBlankDraft) {
      const dayPayload = Object.assign({}, escalaData.days[currentDate], {
        savedOnDrive: true,
        officialized: true,
        isBlankDraft: false,
        dirty: false
      });
      const { error } = await sbClient.from('escala_days').upsert([{
        date_iso: currentDate,
        data: dayPayload,
        officialized: true,
        updated_at: new Date().toISOString()
      }], { onConflict: 'date_iso' });
      if (error) throw error;
    }

    escalaData._updatedAt = Date.now();
    profilesDirty = false;
    updateProfilesSaveButtonUI();
    saveLocal(LOCAL_ESCALA_KEY, escalaData);
    updateSyncStatus('Guardado no Supabase às ' + new Date().toLocaleTimeString('pt-PT'));
    showToast(isProfilesAutoSave ? 'Perfis guardados automaticamente no Supabase!' : 'Escala EP guardada no Supabase!');
    updateOfficializeUI();
    updateAutoFillUndoButtonUI();

  } catch (err) {
    console.error(err);
    showToast('Erro ao guardar no Supabase (guardado localmente): ' + (err.message || err));
  }
}

  function getReportShortLabel(shiftKey) {
    if (shiftKey === 'T0') return 'T0';
    if (shiftKey === 'T3') return 'T3';
    return 'T1 e T2';
  }

  function updateReportSaveButtonsUI(shiftKey) {
    const sk = shiftKey || currentReportShift;
    const scale = escalaData.days[currentDate];
    const rep = scale && scale.relatorios && scale.relatorios[sk];
    const isDirty = Boolean(rep && rep._dirty);
    const label = getReportShortLabel(sk);

    document.querySelectorAll(`[data-save-rel="${sk}"]`).forEach((btn) => {
      btn.classList.toggle('btn-save-attention', isDirty);
      btn.textContent = isDirty
        ? `💾 Guardar Relatório ${label} *`
        : `💾 Guardar Relatório ${label}`;
    });
  }

  async function saveSingleReportToSupabase(shiftKey) {
    const perms = getPermissions();
    if (!perms.canEditReportsAndChamada || !perms.canSaveDrive) {
      showToast('Sem permissão para guardar relatórios.');
      return;
    }
    if (!sbClient) {
      showToast('Biblioteca do Supabase não carregada.');
      return;
    }

    const sk = shiftKey || currentReportShift;
    const label = getReportShortLabel(sk);
    const scale = getOrCreateCurrentDayScale();
    const localRep = EscalaEngine.ensureReportShape(scale.relatorios[sk], sk);
    const cleanRep = Object.assign({}, JSON.parse(JSON.stringify(localRep)), {
      _dirty: false,
      _savedAt: Date.now()
    });

    scale.relatorios[sk] = cleanRep;
    saveLocal(LOCAL_ESCALA_KEY, escalaData);
    showToast(`A guardar Relatório ${label} no Supabase...`);

    try {
      // 1. Ler a versão mais recente do dia no Supabase para não sobrescrever a Escala nem os relatórios dos outros turnos
      const { data: remoteRow, error: fetchErr } = await sbClient
        .from('escala_days')
        .select('data, officialized')
        .eq('date_iso', currentDate)
        .maybeSingle();
      if (fetchErr) throw fetchErr;

      let mergedDay;
      let isOfficial;
      if (remoteRow && remoteRow.data && typeof remoteRow.data === 'object') {
        mergedDay = EscalaEngine.ensureDayScaleShape(remoteRow.data, currentDate);
        mergedDay.relatorios[sk] = cleanRep;
        isOfficial = Boolean(remoteRow.officialized || mergedDay.officialized);
        mergedDay.savedOnDrive = true;
        mergedDay.officialized = isOfficial;
        mergedDay.isBlankDraft = false;
        mergedDay.dirty = false;
      } else {
        mergedDay = EscalaEngine.ensureDayScaleShape(scale, currentDate);
        mergedDay.relatorios[sk] = cleanRep;
        isOfficial = Boolean(mergedDay.officialized);
        mergedDay.savedOnDrive = true;
        mergedDay.isBlankDraft = false;
        mergedDay.dirty = false;
      }
      mergedDay.updatedAt = Date.now();

      // 2. Gravar apenas o relatório atualizado no registo do dia
      const { error: upsertErr } = await sbClient.from('escala_days').upsert([{
        date_iso: currentDate,
        data: mergedDay,
        officialized: isOfficial,
        updated_at: new Date().toISOString()
      }], { onConflict: 'date_iso' });
      if (upsertErr) throw upsertErr;

      // 3. Atualizar estado local preservando eventuais alterações locais noutros relatórios ainda por guardar
      const prevRelatorios = (escalaData.days[currentDate] && escalaData.days[currentDate].relatorios) || {};
      ['T0', 'T1T2', 'T3'].forEach((otherSk) => {
        if (otherSk !== sk && prevRelatorios[otherSk] && prevRelatorios[otherSk]._dirty) {
          mergedDay.relatorios[otherSk] = prevRelatorios[otherSk];
        }
      });
      const anyOtherReportDirty = ['T0', 'T1T2', 'T3'].some(
        (k) => mergedDay.relatorios[k] && mergedDay.relatorios[k]._dirty
      );
      mergedDay.dirty = anyOtherReportDirty;

      escalaData.days[currentDate] = mergedDay;
      escalaData._updatedAt = Date.now();
      saveLocal(LOCAL_ESCALA_KEY, escalaData);

      updateSyncStatus(`Relatório ${label} guardado no Supabase às ${new Date().toLocaleTimeString('pt-PT')}`);
      showToast(`Relatório ${label} guardado no Supabase!`);
      updateReportSaveButtonsUI(sk);
      updateOfficializeUI();
    } catch (err) {
      console.error(err);
      scale.relatorios[sk]._dirty = true;
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
      updateReportSaveButtonsUI(sk);
      showToast(`Erro ao guardar Relatório ${label} (guardado localmente): ` + (err.message || err));
    }
  }

  // ==================== SUPABASE REALTIME ====================
  let realtimeChannel = null;
  let realtimeTurnosTimer = null;

  let realtimeRenderTimer = null;

  function scheduleIncrementalRender() {
    clearTimeout(realtimeRenderTimer);
    realtimeRenderTimer = setTimeout(() => {
      saveLocal(LOCAL_TURNOS_KEY, turnosState);
      updateSyncStatus(`Atualizado em tempo real às ${new Date().toLocaleTimeString('pt-PT')}`);
      renderAll();
    }, 250);
  }

  function handleTurnosTableRealtime(table, payload) {
    if (!turnosState || typeof turnosState !== 'object') return;
    const ev = payload.eventType;
    const row = payload.new || {};
    const oldRow = payload.old || {};

    if (table === 'manual_overrides') {
      if (!turnosState.manualOverrides) turnosState.manualOverrides = {};
      if (ev === 'DELETE' && oldRow.override_key) {
        delete turnosState.manualOverrides[oldRow.override_key];
      } else if (row.override_key) {
        turnosState.manualOverrides[row.override_key] = Array.isArray(row.items) ? row.items : [];
      }
      scheduleIncrementalRender();
    } else if (table === 'swap_rules') {
      if (!Array.isArray(turnosState.swapRules)) turnosState.swapRules = [];
      if (ev === 'DELETE') {
        turnosState.swapRules = turnosState.swapRules.filter((r) => Number(r.id) !== Number(oldRow.id));
      } else if (row.data) {
        const idx = turnosState.swapRules.findIndex((r) => Number(r.id) === Number(row.id));
        if (idx !== -1) turnosState.swapRules[idx] = row.data;
        else turnosState.swapRules.push(row.data);
      }
      scheduleIncrementalRender();
    } else if (table === 'escalador_notes') {
      if (!turnosState.escaladorNotes) turnosState.escaladorNotes = {};
      if (!turnosState.escaladorShiftNotes) turnosState.escaladorShiftNotes = {};
      if (ev === 'DELETE' && oldRow.esc_note_key) {
        delete turnosState.escaladorNotes[oldRow.esc_note_key];
        delete turnosState.escaladorShiftNotes[oldRow.esc_note_key];
      } else if (row.esc_note_key) {
        const val = row.payload || {};
        turnosState.escaladorNotes[row.esc_note_key] = val;
        turnosState.escaladorShiftNotes[row.esc_note_key] = val;
      }
      scheduleIncrementalRender();
    } else if (table === 'schedules') {
      if (!Array.isArray(turnosState.schedules)) turnosState.schedules = [];
      if (ev === 'DELETE') {
        turnosState.schedules = turnosState.schedules.filter((s) => Number(s.id) !== Number(oldRow.id));
      } else if (row.id !== undefined) {
        const mapped = {
          id: Number(row.id),
          elementId: Number(row.element_id),
          startDate: row.start_date,
          endDate: row.end_date,
          startCycleIndex: /^\d+$/.test(String(row.start_cycle_index)) ? Number(row.start_cycle_index) : row.start_cycle_index,
          autoRolling: Boolean(row.auto_rolling)
        };
        const idx = turnosState.schedules.findIndex((s) => Number(s.id) === mapped.id);
        if (idx !== -1) turnosState.schedules[idx] = mapped;
        else turnosState.schedules.push(mapped);
      }
      scheduleIncrementalRender();
    }
  }

  function scheduleTurnosRealtimeRefresh() {
    clearTimeout(realtimeTurnosTimer);
    realtimeTurnosTimer = setTimeout(() => {
      syncFromDrive(true);
    }, 500);
  }

  function setupSupabaseRealtime() {
    if (!sbClient || realtimeChannel) return;

    realtimeChannel = sbClient
      .channel('escala-ep-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escala_days' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldDate = payload.old && payload.old.date_iso;
            if (oldDate && escalaData.days[oldDate]) {
              delete escalaData.days[oldDate];
              saveLocal(LOCAL_ESCALA_KEY, escalaData);
              if (oldDate === currentDate) renderAll();
            }
            return;
          }

          const row = payload.new;
          if (!row || !row.date_iso || !row.data) return;

          const existing = escalaData.days[row.date_iso];
          if (row.date_iso === currentDate && existing && existing.dirty) {
            // Se o utilizador está apenas a editar um relatório, preserva esse relatório e atualiza o resto
            const dirtyReps = ['T0', 'T1T2', 'T3'].filter(
              (k) => existing.relatorios && existing.relatorios[k] && existing.relatorios[k]._dirty
            );
            if (!existing.scaleEdited && dirtyReps.length > 0) {
              const incoming = EscalaEngine.ensureDayScaleShape(row.data, row.date_iso);
              dirtyReps.forEach((k) => {
                incoming.relatorios[k] = existing.relatorios[k];
              });
              incoming.savedOnDrive = true;
              incoming.officialized = Boolean(row.officialized || incoming.officialized);
              incoming.isBlankDraft = false;
              incoming.dirty = true;
              escalaData.days[row.date_iso] = incoming;
              escalaData._updatedAt = Date.now();
              saveLocal(LOCAL_ESCALA_KEY, escalaData);
              updateSyncStatus(`Atualizado em tempo real às ${new Date().toLocaleTimeString('pt-PT')}`);
              if (currentTab !== 'relatorios' || !dirtyReps.includes(currentReportShift)) {
                renderAll();
              }
              return;
            }
            showToast('⚠️ A escala deste dia foi atualizada por outro utilizador. Clique em Sincronizar para ver.');
            return;
          }

          escalaData.days[row.date_iso] = Object.assign({}, row.data, {
            savedOnDrive: true,
            officialized: Boolean(row.officialized || row.data.officialized),
            isBlankDraft: false,
            dirty: false
          });
          escalaData._updatedAt = Date.now();
          saveLocal(LOCAL_ESCALA_KEY, escalaData);

          updateSyncStatus(`Atualizado em tempo real às ${new Date().toLocaleTimeString('pt-PT')}`);
          if (row.date_iso === currentDate) {
            renderAll();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escala_profiles' },
        (payload) => {
          if (profilesDirty) return;

          if (payload.eventType === 'DELETE') {
            const oldId = payload.old && String(payload.old.element_id);
            if (oldId) delete escalaData.profiles[oldId];
          } else if (payload.new && payload.new.element_id) {
            escalaData.profiles[String(payload.new.element_id)] = {
              mainRole: payload.new.main_role || 'Guarda (Geral)',
              restricted: Array.isArray(payload.new.restricted) ? payload.new.restricted : []
            };
          }

          saveLocal(LOCAL_ESCALA_KEY, escalaData);
          updateSyncStatus(`Perfis atualizados às ${new Date().toLocaleTimeString('pt-PT')}`);
          renderAll();
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'manual_overrides' }, (p) => handleTurnosTableRealtime('manual_overrides', p))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'swap_rules' }, (p) => handleTurnosTableRealtime('swap_rules', p))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'escalador_notes' }, (p) => handleTurnosTableRealtime('escalador_notes', p))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, (p) => handleTurnosTableRealtime('schedules', p))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'elements' }, scheduleTurnosRealtimeRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_meta' }, scheduleTurnosRealtimeRefresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('[Supabase Realtime] Ligado com sucesso.');
        }
      });
  }

  function getOrCreateCurrentDayScale() {
    let createdBlank = false;
    if (!escalaData.days[currentDate]) {
      // Dias não gravados ficam em branco nos postos até o Escalador usar "Auto-Preencher" ou preencher manualmente
      const blank = EscalaEngine.createEmptyDayScale(currentDate);
      blank.isBlankDraft = true;
      escalaData.days[currentDate] = blank;
      createdBlank = true;
    } else {
      // Mantém exatamente como foi gravado ou preenchido (sem auto-preencher automaticamente)
      escalaData.days[currentDate] = EscalaEngine.ensureDayScaleShape(escalaData.days[currentDate], currentDate);
    }
    const scale = escalaData.days[currentDate];
    if (typeof applyEscaladorNotesToScale === 'function' && applyEscaladorNotesToScale(scale, currentDate) && !createdBlank) {
      scale.manualEdited = true;
      scale.updatedAt = Date.now();
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
    }
    return scale;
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
    const isZp12Hatch = path === 'diurno.rendicoes.zp_12' && !val;
    const cls = ['slot-cell', val ? '' : 'empty', isWarn ? 'restricted-warn' : '', isZp12Hatch ? 'rendicao-hatch' : ''].filter(Boolean).join(' ');
    return `<td class="${cls}" data-path="${esc(path)}" data-shift="${esc(shiftKey)}" data-post="${esc(postGroup || '')}" data-title="${esc(labelTitle || '')}">${val ? esc(val) : '—'}</td>`;
  }

  function renderSummaryCells(arr, count) {
    const cells = [];
    for (let i = 0; i < count; i++) {
      if (i < count - 1) {
        cells.push(`<td>${arr[i] ? esc(arr[i].label) : ''}</td>`);
      } else {
        const rest = arr.slice(i).map((x) => esc(x.label)).join('/');
        cells.push(`<td>${rest}</td>`);
      }
    }
    return cells.join('');
  }

  function formatAbsenceList(list) {
    if (!list || list.length === 0) return '—';
    return list
      .map((i) => (i.badge ? `${esc(i.label)} <span class="abs-tag">${esc(i.badge)}</span>` : esc(i.label)))
      .join(', ');
  }

  function formatDateBoxHtml(dateISO, dayInfo, includeVisto) {
    const [y, m, d] = dateISO.split('-').map(Number);
    const baseDate = `${d} / ${MONTH_NAMES[m - 1]} / ${y}`;
    const tags = [];
    if (dayInfo.isWeekend) tags.push('<span class="date-tag weekend-tag">Fim de Semana</span>');
    if (dayInfo.isHoliday) tags.push(`<span class="date-tag holiday-tag">Feriado: ${esc(dayInfo.holidayName)}</span>`);
    return `
      <div class="sheet-date-box ${dayInfo.kind}">
        <div class="date-info-group">
          <div class="date-weekday">${esc(dayInfo.weekday.toUpperCase())}</div>
          <div class="date-main">${esc(baseDate)}</div>
          ${tags.length ? `<div class="date-tags">${tags.join(' ')}</div>` : ''}
        </div>
        ${includeVisto ? '<div class="date-visto">Visto, _____________________</div>' : ''}
      </div>`;
  }

  // ==================== TAB 1: ESCALA DIÁRIA ====================
  function renderEscalaTab() {
    const perms = getPermissions();
    const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles, escalaData.days);
    const scale = getOrCreateCurrentDayScale();
    updateOfficializeUI(scale);
    const validation = EscalaEngine.validateDayScale(scale, analysis);
    const rp = new Set([
      ...(validation.restrictedPaths || []),
      ...(validation.offDutyPaths || [])
    ]);

    const sidebarEl = document.getElementById('sidebarShifts');
    if (sidebarEl && perms.canViewSidebar) {
      const renderChip = (info, assignedSet, mpMap) => {
        const isAlloc = assignedSet.has(info.label) || assignedSet.has(info.shortName);
        const isExempt = EscalaEngine.isNonPostRole(info.mainRole);
        const chipCls = isAlloc ? 'allocated' : (isExempt ? 'exempt' : 'unallocated');
        const roleBadge = info.mainRole !== 'Guarda (Geral)' ? `<span class="role-tag">${esc(info.mainRole)}</span>` : '';
        const tempTitle = info.tempRoleNote
          ? `Função Temporária ativa na Turnos EP: ${info.tempRoleNote}`
          : 'Função Temporária ativa na Turnos EP';
        const tempBadge = info.isTempRole
          ? `<span class="role-tag" style="background:#ede9fe;color:#5b21b6;border:1px solid #c4b5fd;" title="${esc(tempTitle)}">🔄 Temp.</span>`
          : '';
        const mp = mpMap[info.id];
        const mpBadge = (mp && mp.count >= 2)
          ? `<span class="multi-tag" title="${esc(mp.posts.join(', '))}">${mp.count} postos</span>`
          : '';
        return `<span class="el-chip ${chipCls}" title="${esc(info.el.name)}${isExempt && !isAlloc ? ' (não ocupa posto por defeito)' : ''}${info.isTempRole ? ' · ' + esc(tempTitle) : ''}">
          <strong>${esc(info.label)}</strong> ${esc(info.shortName)} ${roleBadge}${tempBadge}${mpBadge}
        </span>`;
      };

      const renderGroup = (title, hdrClass, list, assignedSet, mpBlockKey, isDiurno) => {
        const mpMap = (validation.multiPost && validation.multiPost[mpBlockKey]) || {};
        const topLabel = isDiurno ? 'Chefia / Adjunto' : 'Graduado de Serviço';
        const isTopRole = (info) => isDiurno
          ? (info.mainRole === 'Chefia' || info.mainRole === 'Chefia/Adjunto')
          : (info.mainRole === 'Graduado de Serviço');

        const topList = list.filter(isTopRole);
        const elemList = list.filter((info) => !isTopRole(info));

        const topChips = topList.length
          ? topList.map((info) => renderChip(info, assignedSet, mpMap)).join('')
          : '<span style="color:#94a3b8;font-size:11px;">—</span>';

        const elemChips = elemList.length
          ? elemList.map((info) => renderChip(info, assignedSet, mpMap)).join('')
          : '<span style="color:#94a3b8;font-size:12px;">Sem elementos</span>';

        return `<div class="shift-group">
          <div class="shift-group-hdr ${hdrClass}"><span>${esc(title)}</span><span>${topList.length} + ${elemList.length}</span></div>
          <div class="sidebar-subhdr" style="font-size:11px;font-weight:700;color:#475569;padding:4px 8px 2px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;">
            <span>${esc(topLabel)}</span><span>${topList.length}</span>
          </div>
          <div class="el-chip-list" style="padding-bottom:4px;">${topChips}</div>
          <div class="sidebar-subhdr" style="font-size:11px;font-weight:700;color:#475569;padding:4px 8px 2px;background:#f8fafc;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;">
            <span>Elementos</span><span>${elemList.length}</span>
          </div>
          <div class="el-chip-list">${elemChips}</div>
        </div>`;
      };

      sidebarEl.innerHTML =
        renderGroup('T0 (00:00 - 08:00)', 'hdr-t0', analysis.byShift.T0, validation.assigned.T0, 'T0', false) +
        renderGroup('T1 (08:00 - 16:00)', 'hdr-t1', analysis.byShift.T1, validation.assigned.DIURNO, 'DIURNO', false) +
        renderGroup('T2 (08:00 - 19:00)', 'hdr-t2', analysis.byShift.T2, validation.assigned.DIURNO, 'DIURNO', false) +
        renderGroup('T3 (16:00 - 00:00)', 'hdr-t3', analysis.byShift.T3, validation.assigned.T3, 'T3', false) +
        renderGroup('Diurno (Horário Rígido)', 'hdr-diurno', analysis.byShift.DIURNO, validation.assigned.DIURNO, 'DIURNO', true);
    }

    const warnBox = document.getElementById('warningsBox');
    if (perms.canViewWarnings && validation.warnings.length > 0) {
      const clsMap = {
        restriction: 'warn-restr',
        'zp-min': 'warn-restr',
        'off-duty': 'warn-restr',
        'multi-post': 'warn-multi',
        unallocated: 'warn-unalloc'
      };
      const iconMap = {
        restriction: '🚫 ',
        'zp-min': '🚨 ',
        'off-duty': '⛔ ',
        'multi-post': 'ℹ️ ',
        unallocated: '⚠️ '
      };
      warnBox.classList.remove('hidden');
      warnBox.innerHTML = `<strong>⚠️ Avisos e Notas (${validation.warnings.length}):</strong><ul>` +
        validation.warnings.map((w) =>
          `<li class="${clsMap[w.type] || ''}">${iconMap[w.type] || ''}${esc(w.text)}</li>`
        ).join('') + '</ul>';
    } else if (warnBox) {
      warnBox.classList.add('hidden');
    }

    const sm = analysis.shiftSummary;
    const disAttr = perms.canEditEscala ? '' : 'disabled';
    const allInfos = Object.values(analysis.elementInfoMap || {});
    const dentroCount = allInfos.filter((i) => i.hasT1 || i.hasT2 || i.hasDiurno).length;
    const casaCount = allInfos.filter((i) => Array.isArray(i.codes) && i.codes.includes('A')).length;
    const foraCount = (analysis.byShift.FERIAS || []).length;
    const corposCount = allInfos.length;
    const sheetEl = document.getElementById('sheetDoc');
    sheetEl.innerHTML = `
      <div class="sheet-header">
        <div class="sheet-title">
          <h2>Estabelecimento Prisional de Caldas da Rainha</h2>
          <p>Serviço de Vigilância e Segurança — Escala de Serviço</p>
        </div>
        ${formatDateBoxHtml(currentDate, analysis.dayInfo, true)}
      </div>

      <div class="section-bar">Chefia e Graduados de Serviço</div>
      <table class="grid-table table-chefia">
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
        <table class="grid-table compact-table table-summary">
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

        <table class="grid-table compact-table table-summary-hr">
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
      <table class="grid-table table-t0">
        <tr>
          <th colspan="2">Zona Prisional — 1.º Piso</th>
          <th colspan="2">Zona Prisional — 2.º Piso</th>
          <th colspan="2">Posto 2</th>
          <th colspan="2">Portaria</th>
          <th>CCTV</th>
          <th>Torre</th>
        </tr>
        <tr>
          ${renderSlot(scale, 't0.piso1_1', 'T0', 'Zona Prisional 1º Piso', 'T0 1º Piso', rp)}
          ${renderSlot(scale, 't0.piso1_2', 'T0', 'Zona Prisional 1º Piso', 'T0 1º Piso (2)', rp)}
          ${renderSlot(scale, 't0.piso2_1', 'T0', 'Zona Prisional 2º Piso', 'T0 2º Piso', rp)}
          ${renderSlot(scale, 't0.piso2_2', 'T0', 'Zona Prisional 2º Piso', 'T0 2º Piso (2)', rp)}
          ${renderSlot(scale, 't0.posto2_1', 'T0', 'Posto 2', 'T0 Posto 2', rp)}
          ${renderSlot(scale, 't0.posto2_2', 'T0', 'Posto 2', 'T0 Posto 2 (2)', rp)}
          ${renderSlot(scale, 't0.portaria_1', 'T0', 'Portaria', 'T0 Portaria', rp)}
          ${renderSlot(scale, 't0.portaria_2', 'T0', 'Portaria', 'T0 Portaria (2)', rp)}
          ${renderSlot(scale, 't0.cctv_1', 'T0', 'CCTV', 'T0 CCTV', rp)}
          ${renderSlot(scale, 't0.torre_1', 'T0', 'Torre', 'T0 Torre', rp)}
        </tr>
      </table>

      <div class="diurno-highlight-box">
      <div class="section-bar">Elementos de Serviço ao T1, T2 e Horário Rígido (08:00 - 16:00 / 08:00 - 19:00)</div>
      <div class="post-boxes-row post-row-1">
        <table class="grid-table post-box-table">
          <tr><th colspan="2">Chefe de Ala</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.chefeAla_1', 'DIURNO', '', 'Chefe de Ala', rp)}
            ${renderSlot(scale, 'diurno.chefeAla_2', 'DIURNO', '', 'Chefe de Ala (2)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="2">1.º Piso</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.piso1_1', 'DIURNO', 'Zona Prisional 1º Piso', 'Diurno 1º Piso', rp)}
            ${renderSlot(scale, 'diurno.piso1_2', 'DIURNO', 'Zona Prisional 1º Piso', 'Diurno 1º Piso (2)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="2">2.º Piso</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.piso2_1', 'DIURNO', 'Zona Prisional 2º Piso', 'Diurno 2º Piso', rp)}
            ${renderSlot(scale, 'diurno.piso2_2', 'DIURNO', 'Zona Prisional 2º Piso', 'Diurno 2º Piso (2)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="3">Pátio</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.patio_1', 'DIURNO', 'Pátio', 'Pátio (1)', rp)}
            ${renderSlot(scale, 'diurno.patio_2', 'DIURNO', 'Pátio', 'Pátio (2)', rp)}
            ${renderSlot(scale, 'diurno.patio_3', 'DIURNO', 'Pátio', 'Pátio (3)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th>Motorista Dia</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.motoristaDia', 'DIURNO', '', 'Motorista Dia', rp)}
          </tr>
        </table>
      </div>

      <div class="post-boxes-row post-row-2">
        <table class="grid-table post-box-table">
          <tr><th colspan="2">CCTV</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.cctv_1', 'DIURNO', 'CCTV', 'Diurno CCTV', rp)}
            ${renderSlot(scale, 'diurno.cctv_2', 'DIURNO', 'CCTV', 'Diurno CCTV (2)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="2">Posto 2</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.posto2_1', 'DIURNO', 'Posto 2', 'Diurno Posto 2', rp)}
            ${renderSlot(scale, 'diurno.posto2_2', 'DIURNO', 'Posto 2', 'Diurno Posto 2 (2)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="2">Posto 3</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.posto3_1', 'DIURNO', 'Posto 3', 'Diurno Posto 3', rp)}
            ${renderSlot(scale, 'diurno.posto3_2', 'DIURNO', 'Posto 3', 'Diurno Posto 3 (2)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="3">Portaria</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.portaria_1', 'DIURNO', 'Portaria', 'Diurno Portaria', rp)}
            ${renderSlot(scale, 'diurno.portaria_2', 'DIURNO', 'Portaria', 'Diurno Portaria (2)', rp)}
            ${renderSlot(scale, 'diurno.portaria_3', 'DIURNO', 'Portaria', 'Diurno Portaria (3)', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th>Torre 1.º T</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.torre_t1', 'DIURNO', 'Torre', 'Torre 1º Turno', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th>Torre 2.º T</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.torre_t2', 'DIURNO', 'Torre', 'Torre 2º Turno', rp)}
          </tr>
        </table>
      </div>

      <div class="post-boxes-row post-row-3">
        <table class="grid-table post-box-table">
          <tr><th colspan="2">Brigadas</th></tr>
          <tr><th>MAN</th><th>POLIS</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.brigadas.man', 'DIURNO', '', 'Brigada MAN', rp)}
            ${renderSlot(scale, 'diurno.brigadas.polis', 'DIURNO', '', 'Brigada POLIS', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="4">Visitas — Acesso</th></tr>
          <tr><th>M 1ªH</th><th>M 2ªH</th><th>T 1ªH</th><th>T 2ªH</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.visitas.acesso_m1', 'DIURNO', 'Visitas', 'Visitas Acesso M 1ªH', rp)}
            ${renderSlot(scale, 'diurno.visitas.acesso_m2', 'DIURNO', 'Visitas', 'Visitas Acesso M 2ªH', rp)}
            ${renderSlot(scale, 'diurno.visitas.acesso_t1', 'DIURNO', 'Visitas', 'Visitas Acesso T 1ªH', rp)}
            ${renderSlot(scale, 'diurno.visitas.acesso_t2', 'DIURNO', 'Visitas', 'Visitas Acesso T 2ªH', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="4">Visitas — Parlatório</th></tr>
          <tr><th>M 1ªH</th><th>M 2ªH</th><th>T 1ªH</th><th>T 2ªH</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.visitas.parl_m1', 'DIURNO', 'Visitas', 'Parlatório M 1ªH', rp)}
            ${renderSlot(scale, 'diurno.visitas.parl_m2', 'DIURNO', 'Visitas', 'Parlatório M 2ªH', rp)}
            ${renderSlot(scale, 'diurno.visitas.parl_t1', 'DIURNO', 'Visitas', 'Parlatório T 1ªH', rp)}
            ${renderSlot(scale, 'diurno.visitas.parl_t2', 'DIURNO', 'Visitas', 'Parlatório T 2ªH', rp)}
          </tr>
        </table>
        <table class="grid-table post-box-table">
          <tr><th colspan="2">Sacos</th></tr>
          <tr><th>Manhã</th><th>Tarde</th></tr>
          <tr>
            ${renderSlot(scale, 'diurno.visitas.sacos_m', 'DIURNO', 'Visitas', 'Sacos Manhã', rp)}
            ${renderSlot(scale, 'diurno.visitas.sacos_t', 'DIURNO', 'Visitas', 'Sacos Tarde', rp)}
          </tr>
        </table>
      </div>

      <div class="extras-grid">
        <table class="grid-table compact-table table-rendicoes">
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
          <table class="grid-table compact-table dilig-slots-table">
            <tr>
              <th colspan="6">Diligências (6 lugares)</th>
            </tr>
            <tr>
              ${renderSlot(scale, 'diurno.diligenciasSlots.d1', 'DIURNO', '', 'Diligência 1', rp)}
              ${renderSlot(scale, 'diurno.diligenciasSlots.d2', 'DIURNO', '', 'Diligência 2', rp)}
              ${renderSlot(scale, 'diurno.diligenciasSlots.d3', 'DIURNO', '', 'Diligência 3', rp)}
              ${renderSlot(scale, 'diurno.diligenciasSlots.d4', 'DIURNO', '', 'Diligência 4', rp)}
              ${renderSlot(scale, 'diurno.diligenciasSlots.d5', 'DIURNO', '', 'Diligência 5', rp)}
              ${renderSlot(scale, 'diurno.diligenciasSlots.d6', 'DIURNO', '', 'Diligência 6', rp)}
            </tr>
          </table>
          <label for="diligenciasInput">Notas de Diligências:</label>
          <textarea id="diligenciasInput" class="obs-textarea mini-textarea" ${disAttr} placeholder="Notas sobre diligências do dia...">${esc(scale.diurno.diligencias || '')}</textarea>
          <label for="outrosServicosInput" style="margin-top:4px;">Outros Serviços:</label>
          <textarea id="outrosServicosInput" class="obs-textarea mini-textarea" ${disAttr} placeholder="Outros serviços atribuídos...">${esc(scale.diurno.outrosServicos || '')}</textarea>
        </div>
      </div>
      </div>

      <div class="section-bar">Elementos de Serviço ao T3 (16:00 - 00:00)</div>
      <table class="grid-table table-t3">
        <tr>
          <th colspan="2">Zona Prisional — 1.º Piso</th>
          <th colspan="2">Zona Prisional — 2.º Piso</th>
          <th colspan="2">Posto 2</th>
          <th colspan="2">Portaria</th>
          <th>CCTV</th>
          <th>Torre</th>
        </tr>
        <tr>
          ${renderSlot(scale, 't3.piso1_1', 'T3', 'Zona Prisional 1º Piso', 'T3 1º Piso', rp)}
          ${renderSlot(scale, 't3.piso1_2', 'T3', 'Zona Prisional 1º Piso', 'T3 1º Piso (2)', rp)}
          ${renderSlot(scale, 't3.piso2_1', 'T3', 'Zona Prisional 2º Piso', 'T3 2º Piso', rp)}
          ${renderSlot(scale, 't3.piso2_2', 'T3', 'Zona Prisional 2º Piso', 'T3 2º Piso (2)', rp)}
          ${renderSlot(scale, 't3.posto2_1', 'T3', 'Posto 2', 'T3 Posto 2', rp)}
          ${renderSlot(scale, 't3.posto2_2', 'T3', 'Posto 2', 'T3 Posto 2 (2)', rp)}
          ${renderSlot(scale, 't3.portaria_1', 'T3', 'Portaria', 'T3 Portaria', rp)}
          ${renderSlot(scale, 't3.portaria_2', 'T3', 'Portaria', 'T3 Portaria (2)', rp)}
          ${renderSlot(scale, 't3.cctv_1', 'T3', 'CCTV', 'T3 CCTV', rp)}
          ${renderSlot(scale, 't3.torre_1', 'T3', 'Torre', 'T3 Torre', rp)}
        </tr>
      </table>

      <div class="section-bar">Trocas de Serviço / Folgas / Faltas / Férias (Automático da Turnos EP)</div>
      <table class="grid-table table-swaps">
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

      <div class="efetivo-summary-line">
        <span>Dentro (elementos de serviço) - <strong class="efetivo-num">${dentroCount}</strong></span>
        <span>Casa (Ausências) - <strong class="efetivo-num">${casaCount}</strong></span>
        <span>Fora (Férias) - <strong class="efetivo-num">${foraCount}</strong></span>
        <span>Corpos (Total elementos) - <strong class="efetivo-num">${corposCount}</strong></span>
      </div>

      <div style="margin-top:8px;">
        <label class="escala-obs-label" for="obsInput">Observações:</label>
        <textarea id="obsInput" class="obs-textarea" ${disAttr}>${esc(scale.observacoes || '')}</textarea>
      </div>
      <div class="sign-line">O Chefe: ______________________________________________</div>
    `;

    // Tooltip personalizado instantâneo (Nome de Escala + Turno)
    let tipEl = document.getElementById('slotTooltip');
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'slotTooltip';
      tipEl.className = 'slot-tooltip no-print';
      document.body.appendChild(tipEl);
      window.addEventListener('scroll', () => tipEl.classList.remove('visible'), true);
      window.addEventListener('blur', () => tipEl.classList.remove('visible'));
    }
    tipEl.classList.remove('visible');

    const allElInfos = Object.values((analysis && analysis.elementInfoMap) || {});
    const findElForTooltip = (token) => {
      const t = String(token || '').trim().toLowerCase();
      if (!t) return null;
      return allElInfos.find(
        (i) =>
          String(i.label || '').trim().toLowerCase() === t ||
          String(i.shortName || '').trim().toLowerCase() === t
      ) || null;
    };

    const positionTooltip = (e) => {
      const pad = 12;
      const rect = tipEl.getBoundingClientRect();
      let left = e.clientX + 12;
      let top = e.clientY - rect.height - 12;

      if (left + rect.width > window.innerWidth - pad) {
        left = window.innerWidth - rect.width - pad;
      }
      if (left < pad) left = pad;
      if (top < pad) {
        top = e.clientY + 16;
      }

      tipEl.style.left = `${left}px`;
      tipEl.style.top = `${top}px`;
    };

    sheetEl.querySelectorAll('.slot-cell').forEach((td) => {
      const rawVal = String(getNested(scale, td.dataset.path) || '').trim();
      if (!rawVal) return;

      const tokens = rawVal.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean);
      const rowsHtml = tokens.map((tok) => {
        const info = findElForTooltip(tok);
        if (!info) return null;
        const nomeEscala = info.shortName || (info.el && info.el.name) || '';
        const turnoStr = (info.codes && info.codes.length > 0)
          ? info.codes.join(' + ')
          : 'Sem turno';
        return `<div class="slot-tooltip-row">
          <span class="slot-tooltip-name">${esc(nomeEscala)}</span>
          <span class="slot-tooltip-shift">${esc(turnoStr)}</span>
        </div>`;
      }).filter(Boolean).join('');

      if (!rowsHtml) return;

      td.addEventListener('mouseenter', (e) => {
        tipEl.innerHTML = rowsHtml;
        tipEl.classList.add('visible');
        positionTooltip(e);
      });
      td.addEventListener('mousemove', positionTooltip);
      td.addEventListener('mouseleave', () => tipEl.classList.remove('visible'));
      td.addEventListener('click', () => tipEl.classList.remove('visible'));
    });

    if (perms.canEditEscala) {
      sheetEl.querySelectorAll('.slot-cell').forEach((td) => {
        td.addEventListener('click', () => {
          openSlotPicker(
            td.dataset.path,
            td.dataset.shift,
            td.dataset.post,
            td.dataset.title,
            analysis,
            validation
          );
        });
      });

      const bindText = (id, setter) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', () => {
          setter(el.value);
          scale.isBlankDraft = false;
          scale.manualEdited = true;
          scale.dirty = true;
          scale.updatedAt = Date.now();
          saveLocal(LOCAL_ESCALA_KEY, escalaData);
          updateOfficializeUI(scale);
        });
      };

      bindText('obsInput', (v) => { scale.observacoes = v; });
      bindText('diligenciasInput', (v) => { scale.diurno.diligencias = v; });
      bindText('outrosServicosInput', (v) => { scale.diurno.outrosServicos = v; });
    }
  }

  function openSlotPicker(path, shiftKey, postGroup, title, analysis, validation) {
    document.getElementById('modalTitle').textContent = `Atribuir: ${title}`;

    let pool = [];
    if (shiftKey === 'T0') pool = analysis.byShift.T0;
    else if (shiftKey === 'T1') pool = analysis.byShift.T1;
    else if (shiftKey === 'T2') pool = analysis.byShift.T2;
    else if (shiftKey === 'T3') pool = analysis.byShift.T3;
    else pool = analysis.diurnoAll;

    const ignoreRestr = (shiftKey === 'T0' || shiftKey === 'T3');
    const mpBlockKey = (shiftKey === 'T0' || shiftKey === 'T3') ? shiftKey : 'DIURNO';
    const mpMap = (validation && validation.multiPost && validation.multiPost[mpBlockKey]) || {};
    const useShortName = path.startsWith('chefia.');
    const isRendicao = path.startsWith('diurno.rendicoes.');
    const currentRawVal = String(getNested(getOrCreateCurrentDayScale(), path) || '').trim();
    const selectedRendTokens = isRendicao
      ? currentRawVal.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean).slice(0, 2)
      : [];
    const body = document.getElementById('modalBody');

    let html = `<div style="margin-bottom:10px;display:flex;gap:6px;">
      <input id="manualSlotInput" type="text" placeholder="${isRendicao ? '1 ou 2 elementos (ex: 23 ou 23/15)...' : 'Escrever manualmente (ex: 11\\14)...'}" style="flex:1;padding:6px 8px;border:1px solid #cbd5e1;border-radius:5px;" value="${esc(currentRawVal)}" />
      <button class="btn btn-accent" id="btnManualApply">OK</button>
      <button class="btn btn-light" id="btnSlotClear">Limpar</button>
    </div>`;

    if (isRendicao) {
      html += `<div style="font-size:11px;color:#1e40af;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:6px 8px;margin-bottom:8px;">
        Pode selecionar <strong>1 ou 2 elementos</strong> (separados por <code>/</code>, ex: <strong>23/15</strong>). Clique para adicionar/remover e depois em <strong>OK</strong>.
      </div>`;
    }

    if (ignoreRestr) {
      html += `<div style="font-size:11px;color:#475569;margin-bottom:8px;">Nos turnos T0 e T3 as restrições de postos não se aplicam.</div>`;
    }

    const renderItem = (info) => {
      const restr = !ignoreRestr && EscalaEngine.isRestrictedForPost(info, postGroup, false);
      const mp = mpMap[info.id];
      const mpTxt = mp ? `Já em ${mp.count} ${mp.count === 1 ? 'posto' : 'postos'}: ${mp.posts.join(', ')}` : '';
      const valToSet = useShortName ? info.shortName : info.label;
      const statusColor = restr ? '#b91c1c' : (mp ? '#1d4ed8' : '#059669');
      const statusText = restr
        ? (mp ? `⚠️ Restrição · ${mp.count} ${mp.count === 1 ? 'posto' : 'postos'}` : '⚠️ Restrição')
        : (mp ? `Em ${mp.count} ${mp.count === 1 ? 'posto' : 'postos'}` : 'Disponível');

      return `<div class="pick-item ${restr ? 'restricted' : (mp ? 'in-post' : '')}" data-val="${esc(valToSet)}">
        <div>
          <div>
            <strong>${esc(info.label)}</strong> — ${esc(info.shortName)}
            <span class="role-tag">${esc(info.mainRole)}</span>
            ${info.isTempRole ? `<span class="role-tag" style="background:#ede9fe;color:#5b21b6;border:1px solid #c4b5fd;" title="${esc(info.tempRoleNote ? 'Função Temporária: ' + info.tempRoleNote : 'Função Temporária ativa na Turnos EP')}">🔄 Temp.</span>` : ''}
          </div>
          ${mpTxt ? `<div class="pick-mp-detail">${esc(mpTxt)}</div>` : ''}
        </div>
        <div style="font-size:11px;color:${statusColor};font-weight:700;white-space:nowrap;text-align:right;">
          ${esc(statusText)}
        </div>
      </div>`;
    };

    if (pool.length === 0) {
      html += `<p style="color:#64748b;font-size:13px;">Sem elementos de serviço neste turno (${esc(shiftKey)}).</p>`;
    } else if (useShortName) {
      html += pool.map(renderItem).join('');
    } else {
      const regular = pool.filter((i) => !EscalaEngine.isNonPostRole(i.mainRole));
      const nonPost = pool.filter((i) => EscalaEngine.isNonPostRole(i.mainRole));
      html += regular.map(renderItem).join('');
      if (nonPost.length > 0) {
        html += `<div class="modal-divider">Chefia / Escalador / Graduado (disponíveis se necessário)</div>`;
        html += nonPost.map(renderItem).join('');
      }
    }

    body.innerHTML = html;
    document.getElementById('slotModal').classList.remove('hidden');

    const applyVal = (v) => {
      const scale = getOrCreateCurrentDayScale();
      const prevVal = String(getNested(scale, path) || '').trim();
      const nextVal = String(v || '').trim();
      setNested(scale, path, nextVal);

      // Se o Motorista Dia for colocado numa Diligência, retira-o automaticamente do Pátio
      if (path.startsWith('diurno.diligenciasSlots.') && nextVal) {
        const motVal = String(scale.diurno.motoristaDia || '').trim();
        if (motVal && nextVal === motVal) {
          ['patio_1', 'patio_2', 'patio_3'].forEach((pk) => {
            if (String(scale.diurno[pk] || '').trim() === motVal) {
              scale.diurno[pk] = '';
            }
          });
        }
      }

      // Se alterar 1.º/2.º Piso da Zona Prisional, Graduado T1/T2 ou Pátio na Escala Diária,
      // atualiza automaticamente a tabela de Verificação no Relatório T1/T2 (preservando as horas)
      if (
        path.startsWith('diurno.piso1_') ||
        path.startsWith('diurno.piso2_') ||
        path === 'chefia.gradT1' ||
        path === 'chefia.gradT2' ||
        path.startsWith('diurno.patio_')
      ) {
        const repT1T2 = EscalaEngine.ensureReportShape(scale.relatorios.T1T2, 'T1T2');
        const findInfo = (lbl) => {
          const str = String(lbl || '').trim();
          if (!str) return null;
          return Object.values(analysis.elementInfoMap).find(
            (i) => i.label === str || i.shortName === str
          ) || null;
        };

        // 1) Atualizar Verificação / Batimento de Grades (Zona Prisional 1.º e 2.º Piso)
        if (path.startsWith('diurno.piso1_') || path.startsWith('diurno.piso2_') || path === 'chefia.gradT1' || path === 'chefia.gradT2') {
          const zp = [scale.diurno.piso1_1, scale.diurno.piso2_1, scale.diurno.piso1_2, scale.diurno.piso2_2].filter(Boolean);
          const uniqueZp = [];
          zp.forEach((z) => { if (!uniqueZp.includes(z)) uniqueZp.push(z); });
          const gradStr = [scale.chefia.gradT1, scale.chefia.gradT2].filter(Boolean).join(' / ');

          for (let i = 0; i < 2; i++) {
            const zInfo = uniqueZp[i] ? findInfo(uniqueZp[i]) : null;
            repT1T2.grades[i].num = zInfo ? zInfo.label : (uniqueZp[i] || '');
            repT1T2.grades[i].elem = zInfo ? getElementFirstLastName(zInfo) : '';
            repT1T2.grades[i].graduado = gradStr;
          }
        }

        // 2) Atualizar também a Verificação Prévia do Pátio se o Pátio mudar
        if (path.startsWith('diurno.patio_')) {
          const pt = [scale.diurno.patio_1, scale.diurno.patio_2, scale.diurno.patio_3].filter(Boolean);
          const uniquePt = [];
          pt.forEach((p) => { if (!uniquePt.includes(p)) uniquePt.push(p); });

          for (let i = 0; i < 2; i++) {
            const pInfo = uniquePt[i] ? findInfo(uniquePt[i]) : null;
            repT1T2.patio[i].num = pInfo ? pInfo.label : (uniquePt[i] || '');
            repT1T2.patio[i].elem = pInfo ? getElementFirstLastName(pInfo) : '';
          }
        }

        scale.relatorios.T1T2 = repT1T2;
      }

      if (nextVal !== prevVal) {
        scale.isBlankDraft = false;
        scale.scaleEdited = true;
        scale.manualEdited = true;
        scale.dirty = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      }
      closeModal();
      renderEscalaTab();
    };

    const manualInp = document.getElementById('manualSlotInput');
    const syncRendicaoSelectionUI = () => {
      if (!isRendicao) return;
      manualInp.value = selectedRendTokens.join('/');
      body.querySelectorAll('.pick-item').forEach((item) => {
        const idx = selectedRendTokens.indexOf(item.dataset.val);
        item.style.outline = idx !== -1 ? '2px solid #2563eb' : '';
        item.style.background = idx !== -1 ? '#dbeafe' : '';
      });
    };

    if (isRendicao) {
      syncRendicaoSelectionUI();
      manualInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyVal(manualInp.value.trim());
        }
      });
    }

    body.querySelectorAll('.pick-item').forEach((item) => {
      item.addEventListener('click', () => {
        if (!isRendicao) {
          applyVal(item.dataset.val);
          return;
        }
        const val = item.dataset.val;
        const idx = selectedRendTokens.indexOf(val);
        if (idx !== -1) {
          selectedRendTokens.splice(idx, 1);
        } else if (selectedRendTokens.length < 2) {
          selectedRendTokens.push(val);
        } else {
          selectedRendTokens[1] = val;
        }
        syncRendicaoSelectionUI();
      });
    });
    document.getElementById('btnManualApply').onclick = () => {
      const raw = manualInp.value.trim();
      if (isRendicao && raw) {
        const normalized = raw.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean).slice(0, 2).join('/');
        applyVal(normalized);
      } else {
        applyVal(raw);
      }
    };
    document.getElementById('btnSlotClear').onclick = () => applyVal('');
  }

  function closeModal() {
    document.getElementById('slotModal').classList.add('hidden');
  }

  function openAutoFillConfirmModal(onConfirm) {
    document.getElementById('modalTitle').textContent = '⚠️ Alterações detetadas na escala';
    const body = document.getElementById('modalBody');
    body.innerHTML = `
      <p style="margin:0 0 12px;font-size:13px;line-height:1.45;color:#1e293b;">
        Já foram efetuadas alterações à escala deste dia além do que estava inicialmente proposto.
        Quer executar o <strong>"Auto-Preencher"</strong>?
      </p>
      <p style="margin:0 0 14px;font-size:12px;color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:8px 10px;">
        Esta ação irá <strong>anular as alterações efetuadas nos postos da escala</strong> (incluindo os lugares de Diligências).
        Observações, notas de Diligências/Outros Serviços, Folhas de Chamada e Relatórios já preenchidos são mantidos.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-light" id="btnAutoFillCancel">Cancelar</button>
        <button type="button" class="btn btn-amber" id="btnAutoFillConfirm">Sim, Auto-Preencher</button>
      </div>
    `;
    document.getElementById('slotModal').classList.remove('hidden');
    document.getElementById('btnAutoFillCancel').onclick = closeModal;
    document.getElementById('btnAutoFillConfirm').onclick = () => {
      closeModal();
      onConfirm();
    };
  }

  // ==================== TAB 2: PERFIS E RESTRIÇÕES ====================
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
        scheduleProfilesAutoSave();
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
        scheduleProfilesAutoSave();
      });
    });
    updateProfilesSaveButtonUI();
  }

  // ==================== TAB 3: FOLHAS DE CHAMADA ====================
  function countFilledChamadaRows(effectiveList) {
    return effectiveList.filter(
      (r) => String(r.label || '').trim() !== '' || String(r.name || '').trim() !== ''
    ).length;
  }

  function refreshChamadaCounts(key, scale, analysis) {
    const effectiveList = EscalaEngine.getEffectiveChamadaList(scale, analysis, key);
    const total = countFilledChamadaRows(effectiveList);
    const c1 = document.getElementById(`chamadaCount-${key}`);
    if (c1) c1.textContent = String(total);
    const c2 = document.getElementById(`chamadaTotEsc-${key}`);
    if (c2) c2.innerHTML = `<strong>${total}</strong>`;
  }

  function openChamadaPicker(key, target, scale, analysis) {
    const isReplace = target.mode === 'replace';
    const row = target.row;
    document.getElementById('modalTitle').textContent = isReplace
      ? `Alterar elemento (${key}): ${row.origLabel} — ${row.origName}`
      : `Selecionar elemento (Linha extra — ${key})`;

    const baseList = key === 'T0'
      ? analysis.byShift.T0
      : (key === 'T3' ? analysis.byShift.T3 : analysis.diurnoAll);
    const inShiftIds = new Set(baseList.map((i) => String(i.id)));
    const allElements = Object.values(analysis.elementInfoMap || {}).sort(
      (a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT')
    );

    const curLabel = row.label || '';
    const curName = row.name || '';
    const curTurnos = row.turnosText || (isReplace ? row.defaultTurnos : (key === 'DIURNO' ? '' : key));

    const body = document.getElementById('modalBody');
    const renderPickItem = (info) => {
      const todayBadge = info.codes.length ? info.codes.join(' + ') : 'Sem escala';
      return `<div class="pick-item" data-el-id="${esc(info.id)}" data-search="${esc((info.label + ' ' + info.el.name + ' ' + info.shortName + ' ' + todayBadge).toLowerCase())}">
        <div>
          <strong>${esc(info.label)}</strong> — ${esc(info.el.name)}
          <span class="role-tag">${esc(info.mainRole)}</span>
        </div>
        <div style="font-size:11px;color:#475569;font-weight:700;white-space:nowrap;">${esc(todayBadge)}</div>
      </div>`;
    };

    const outside = allElements.filter((i) => !inShiftIds.has(String(i.id)));
    const inside = allElements.filter((i) => inShiftIds.has(String(i.id)));

    body.innerHTML = `
      <div class="chamada-modal-form">
        <div class="chamada-modal-row">
          <input id="chamadaPickLabel" type="text" placeholder="Nr. Esc." style="width:76px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:5px;" value="${esc(curLabel)}" />
          <input id="chamadaPickName" type="text" placeholder="Nome (ou escreva manualmente)..." style="flex:1;padding:6px 8px;border:1px solid #cbd5e1;border-radius:5px;" value="${esc(curName)}" />
        </div>
        <div class="chamada-modal-row">
          <input id="chamadaPickTurnos" type="text" placeholder="${key === 'DIURNO' ? 'Turno (ex: T1, T2, Diurno)' : 'Turno (ex: ' + esc(key) + ')'}" style="flex:1;padding:6px 8px;border:1px solid #cbd5e1;border-radius:5px;" value="${esc(curTurnos)}" />
          <button type="button" class="btn btn-accent" id="btnChamadaPickApply">OK</button>
          ${isReplace && row.hasOverride ? '<button type="button" class="btn btn-light" id="btnChamadaPickRevert">Repor</button>' : ''}
          ${!isReplace ? '<button type="button" class="btn btn-light" id="btnChamadaPickClear">Limpar</button>' : ''}
        </div>
      </div>
      <div style="margin-bottom:8px;">
        <input id="chamadaPickSearch" type="text" placeholder="Pesquisar elemento por n.º, nome ou turno..." style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:5px;" />
      </div>
      <div id="chamadaPickList">
        ${outside.length ? `<div class="modal-divider">Fora deste turno (Folga / Outros turnos)</div>${outside.map(renderPickItem).join('')}` : ''}
        ${inside.length ? `<div class="modal-divider">Já escalados neste turno</div>${inside.map(renderPickItem).join('')}` : ''}
        ${allElements.length === 0 ? '<p style="color:#64748b;font-size:13px;">Sem elementos carregados da Turnos EP.</p>' : ''}
      </div>
    `;

    document.getElementById('slotModal').classList.remove('hidden');

    const saveAndRefresh = () => {
      scale.manualEdited = true;
      scale.updatedAt = Date.now();
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
      closeModal();
      renderChamadaTab();
    };

    const searchInp = document.getElementById('chamadaPickSearch');
    searchInp.addEventListener('input', () => {
      const q = searchInp.value.trim().toLowerCase();
      body.querySelectorAll('#chamadaPickList .pick-item').forEach((item) => {
        const hay = item.dataset.search || '';
        item.classList.toggle('hidden', Boolean(q) && !hay.includes(q));
      });
    });

    body.querySelectorAll('#chamadaPickList .pick-item').forEach((item) => {
      item.addEventListener('click', () => {
        const info = analysis.elementInfoMap[item.dataset.elId];
        if (!info) return;
        const typedTurnos = document.getElementById('chamadaPickTurnos').value.trim();

        if (isReplace) {
          const origId = row.origId;
          const finalTurnos = typedTurnos || row.defaultTurnos;
          if (String(info.id) === String(origId) && finalTurnos.trim() === row.defaultTurnos.trim()) {
            delete scale.chamada[key].overrides[origId];
          } else {
            scale.chamada[key].overrides[origId] = {
              elementId: String(info.id),
              label: info.label,
              name: info.el.name,
              turnos: finalTurnos
            };
          }
        } else {
          scale.chamada[key].extraRows[target.extraIdx] = {
            elementId: String(info.id),
            label: info.label,
            name: info.el.name,
            turnos: typedTurnos || (key === 'DIURNO' ? '' : key)
          };
        }
        saveAndRefresh();
      });
    });

    document.getElementById('btnChamadaPickApply').onclick = () => {
      const lbl = document.getElementById('chamadaPickLabel').value.trim();
      const nm = document.getElementById('chamadaPickName').value.trim();
      const trn = document.getElementById('chamadaPickTurnos').value.trim();

      if (isReplace) {
        const origId = row.origId;
        const matchesOrig = lbl === row.origLabel && nm === row.origName;
        if ((!lbl && !nm && (!trn || trn === row.defaultTurnos)) || (matchesOrig && (!trn || trn === row.defaultTurnos))) {
          delete scale.chamada[key].overrides[origId];
        } else {
          const keepElId = (lbl === row.label && nm === row.name) ? (row.elementId || '') : (matchesOrig ? origId : '');
          scale.chamada[key].overrides[origId] = {
            elementId: keepElId,
            label: lbl,
            name: nm,
            turnos: trn || row.defaultTurnos
          };
        }
      } else {
        const keepElId = (lbl === row.label && nm === row.name) ? (row.elementId || '') : '';
        scale.chamada[key].extraRows[target.extraIdx] = {
          elementId: keepElId,
          label: lbl,
          name: nm,
          turnos: trn
        };
      }
      saveAndRefresh();
    };

    const revertBtn = document.getElementById('btnChamadaPickRevert');
    if (revertBtn) {
      revertBtn.onclick = () => {
        delete scale.chamada[key].overrides[row.origId];
        saveAndRefresh();
      };
    }

    const clearBtn = document.getElementById('btnChamadaPickClear');
    if (clearBtn) {
      clearBtn.onclick = () => {
        scale.chamada[key].extraRows[target.extraIdx] = {
          elementId: '',
          label: '',
          name: '',
          turnos: ''
        };
        saveAndRefresh();
      };
    }
  }

  function buildChamadaCard(key, title, swapsList, graduadoName, scale, dateStr, dayInfo, analysis) {
    const meta = scale.chamada[key] || { presencas: '', faltas: '', dispensado: '', obs: '', overrides: {}, extraRows: [] };
    const effectiveList = EscalaEngine.getEffectiveChamadaList(scale, analysis, key);
    const totalCount = countFilledChamadaRows(effectiveList);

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

    const dayExtra = dayInfo.isHoliday
      ? ` — ${dayInfo.weekday} (Feriado: ${dayInfo.holidayName})`
      : (dayInfo.isWeekend ? ` — ${dayInfo.weekday} (Fim de Semana)` : ` — ${dayInfo.weekday}`);

    const rowsHtml = effectiveList.length
      ? effectiveList.map((r) => {
          if (r.rowType === 'extra') {
            return `
              <tr style="height:28px;" class="chamada-extra-row">
                <td><input type="text" class="rep-inp center bold-inp" data-chamada-extra="${esc(key)}" data-idx="${r.extraIdx}" data-field="label" placeholder="Nº" value="${esc(r.label)}" /></td>
                <td style="text-align:left;">
                  <div class="chamada-extra-name">
                    <input type="text" class="rep-inp" data-chamada-extra="${esc(key)}" data-idx="${r.extraIdx}" data-field="name" placeholder="Nome do elemento..." value="${esc(r.name)}" />
                    <button type="button" class="btn-tiny no-print" data-pick-extra="${esc(key)}" data-idx="${r.extraIdx}" title="Escolher elemento da lista">👤</button>
                    <button type="button" class="btn-tiny btn-tiny-danger no-print" data-del-extra="${esc(key)}" data-idx="${r.extraIdx}" title="Remover linha">✕</button>
                  </div>
                </td>
                <td><input type="text" class="rep-inp center" data-chamada-extra="${esc(key)}" data-idx="${r.extraIdx}" data-field="turnos" placeholder="${key === 'DIURNO' ? 'ex: T1, T2' : esc(key)}" value="${esc(r.turnosText)}" /></td>
              </tr>`;
          }

          return `
            <tr style="height:28px;" class="${r.isReplaced ? 'chamada-replaced-row' : ''}">
              <td class="chamada-pick-cell" data-replace-chamada="${esc(key)}" data-orig-id="${esc(r.origId)}" title="Clique para alterar este elemento"><strong>${esc(r.label)}</strong></td>
              <td style="text-align:left;">
                <div class="chamada-name-wrap">
                  <span class="chamada-name-text chamada-pick-cell" data-replace-chamada="${esc(key)}" data-orig-id="${esc(r.origId)}" title="Clique para alterar este elemento">
                    ${esc(r.name)}
                    ${r.isReplaced ? `<span class="replaced-tag no-print">era ${esc(r.origLabel)}</span>` : ''}
                  </span>
                  <span class="chamada-row-actions no-print">
                    <button type="button" class="btn-tiny" data-replace-chamada="${esc(key)}" data-orig-id="${esc(r.origId)}" title="Substituir elemento">⇄</button>
                    ${r.hasOverride ? `<button type="button" class="btn-tiny" data-revert-chamada="${esc(key)}" data-orig-id="${esc(r.origId)}" title="Repor elemento/turno original">↺</button>` : ''}
                  </span>
                </div>
              </td>
              <td><input type="text" class="rep-inp center" data-chamada-ov-turno="${esc(key)}" data-orig-id="${esc(r.origId)}" data-default-turno="${esc(r.defaultTurnos)}" value="${esc(r.turnosText)}" /></td>
            </tr>`;
        }).join('')
      : '<tr><td colspan="3" style="color:#64748b;">Sem elementos. Clique em "+ Linha" para adicionar.</td></tr>';

    return `
      <div class="card chamada-sheet">
        <div class="chamada-hdr ${dayInfo.kind}">
          <h3>ESTABELECIMENTO PRISIONAL DE CALDAS DA RAINHA</h3>
          <p class="chamada-sub">${esc(title)}</p>
          <p class="chamada-date"><strong>Chamada:</strong> ${esc(dateStr)}${esc(dayExtra)}</p>
        </div>

        <div class="mov-subhdr">
          <span>Elementos de Serviço (Escalados: <strong id="chamadaCount-${esc(key)}">${totalCount}</strong>)</span>
          <button type="button" class="btn-tiny no-print" data-add-chamada="${esc(key)}">+ Linha</button>
        </div>
        <table class="grid-table chamada-table-elements">
          <tr>
            <th style="width:14%;">Nr. Esc.</th>
            <th style="width:62%;">Nome</th>
            <th style="width:24%;">Turnos</th>
          </tr>
          ${rowsHtml}
        </table>

        <div class="chamada-obs-box">
          <label>Obs.</label>
          <textarea class="obs-textarea mini-textarea" data-chamada-obs="${esc(key)}">${esc(meta.obs || '')}</textarea>
        </div>

        <div class="chamada-footer-grid">
          <table class="grid-table compact-table chamada-table-totals">
            <tr><th colspan="2">Totais</th></tr>
            <tr>
              <th style="text-align:left;">Escalados</th>
              <td id="chamadaTotEsc-${esc(key)}"><strong>${totalCount}</strong></td>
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

          <table class="grid-table compact-table chamada-table-swaps">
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

        ${(() => {
          const repShiftKey = key === 'DIURNO' ? 'T1T2' : key;
          const defaultGrad = getDefaultReportGraduado(repShiftKey, scale);
          const savedGrad = String(meta.graduado || '').trim();
          const rawGradName = savedGrad || defaultGrad;
          const gradOptions = getListedGraduados(scale, analysis, [savedGrad, defaultGrad]);
          const gradName = gradOptions.find((g) => g.toLowerCase() === rawGradName.toLowerCase()) || rawGradName;
          const isGradOverridden = Boolean(savedGrad && (!defaultGrad || savedGrad.toLowerCase() !== defaultGrad.toLowerCase()));
          const disGradAttr = getPermissions().canEditReportsAndChamada ? '' : 'disabled';
          return `<div class="sign-line">
            O Graduado de Serviço<span class="rel-grad-print" data-chamada-grad-print="${esc(key)}">${gradName ? ` (${esc(gradName)})` : ''}</span><span class="rel-grad-ctrl no-print"><select class="rel-grad-select" data-chamada-grad="${esc(key)}" ${disGradAttr} title="Alterar Graduado de Serviço desta folha de chamada">${!gradName ? '<option value="" selected>— Selecionar —</option>' : ''}${gradOptions.map((g) => `<option value="${esc(g)}" ${g === gradName ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select><button type="button" class="btn-tiny ${isGradOverridden ? '' : 'hidden'}" data-reset-chamada-grad="${esc(key)}" ${disGradAttr} title="Repor Graduado por defeito (${esc(defaultGrad || 'vazio')})">↺</button></span>: ______________________________________
          </div>`;
        })()}
      </div>`;
  }

  function renderChamadaTab() {
    const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles, escalaData.days);
    const scale = getOrCreateCurrentDayScale();
    const [y, m, d] = currentDate.split('-').map(Number);
    const dateStr = `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
    const gradDiurno = scale.chefia.gradT2 || scale.chefia.gradT1 || '';

    const forceSimplex = isForceSimplexEnabled();
    const container = document.getElementById('chamadaContainer');
    container.innerHTML = `
      <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
        <button class="btn btn-accent" id="btnPrintEscalaAndChamadas">🖨️ Imprimir Escala (2x) + Chamadas</button>
        <button class="btn btn-light" id="btnPrintEscalaOnly">🖨️ Imprimir só Escala</button>
        <button class="btn btn-light" id="btnPrintChamadasOnly">🖨️ Imprimir só Folhas de Chamada</button>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:#334155;margin-left:4px;cursor:pointer;">
          <input type="checkbox" id="chkForceSimplex" ${forceSimplex ? 'checked' : ''} />
          Forçar 1 pág./folha (frente e verso)
        </label>
      </div>
      <div class="chamada-sheets-wrap">
        ${buildChamadaCard('T0', 'Serviço de Vigilância T0 (00:00 - 08:00)', analysis.swapDetails.t0, scale.chefia.gradT0, scale, dateStr, analysis.dayInfo, analysis)}
        ${buildChamadaCard('DIURNO', 'Serviço de Vigilância T1, T2 e Horário Rígido (08:00 - 16:00 e 08:00 - 19:00)', analysis.swapDetails.diurno, gradDiurno, scale, dateStr, analysis.dayInfo, analysis)}
        ${buildChamadaCard('T3', 'Serviço de Vigilância T3 (16:00 - 00:00)', analysis.swapDetails.t3, scale.chefia.gradT3, scale, dateStr, analysis.dayInfo, analysis)}
      </div>
    `;

    container.querySelectorAll('[data-add-chamada]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.addChamada;
        if (!Array.isArray(scale.chamada[k].extraRows)) scale.chamada[k].extraRows = [];
        const newIdx = scale.chamada[k].extraRows.length;
        scale.chamada[k].extraRows.push({ elementId: '', label: '', name: '', turnos: '' });
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderChamadaTab();
        const inp = document.querySelector(`input[data-chamada-extra="${k}"][data-idx="${newIdx}"][data-field="label"]`);
        if (inp) inp.focus();
      });
    });

    container.querySelectorAll('[data-replace-chamada]').forEach((el) => {
      el.addEventListener('click', () => {
        const k = el.dataset.replaceChamada;
        const origId = el.dataset.origId;
        const effectiveList = EscalaEngine.getEffectiveChamadaList(scale, analysis, k);
        const row = effectiveList.find((r) => r.rowType === 'scheduled' && r.origId === origId);
        if (row) openChamadaPicker(k, { mode: 'replace', row }, scale, analysis);
      });
    });

    container.querySelectorAll('[data-revert-chamada]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.revertChamada;
        const origId = btn.dataset.origId;
        if (scale.chamada[k].overrides) delete scale.chamada[k].overrides[origId];
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderChamadaTab();
      });
    });

    container.querySelectorAll('input[data-chamada-ov-turno]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.chamadaOvTurno;
        const origId = inp.dataset.origId;
        const defaultTurno = inp.dataset.defaultTurno || '';
        if (!scale.chamada[k].overrides) scale.chamada[k].overrides = {};
        const existingOv = scale.chamada[k].overrides[origId];
        const val = inp.value;

        if (existingOv) {
          const isSamePerson =
            existingOv.elementId === origId ||
            (!existingOv.elementId && !String(existingOv.label || '').trim() && !String(existingOv.name || '').trim());
          if (isSamePerson && val.trim() === defaultTurno.trim()) {
            delete scale.chamada[k].overrides[origId];
          } else {
            existingOv.turnos = val;
          }
        } else if (val.trim() !== defaultTurno.trim()) {
          const origInfo = analysis.elementInfoMap[origId];
          scale.chamada[k].overrides[origId] = {
            elementId: origId,
            label: origInfo ? origInfo.label : '',
            name: origInfo ? origInfo.el.name : '',
            turnos: val
          };
        }
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    container.querySelectorAll('input[data-chamada-extra]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.chamadaExtra;
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.field;
        const row = scale.chamada[k].extraRows[idx];
        if (!row) return;
        row[field] = inp.value;
        if (field === 'label' || field === 'name') {
          row.elementId = '';
        }
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        refreshChamadaCounts(k, scale, analysis);
      });
    });

    container.querySelectorAll('[data-pick-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.pickExtra;
        const idx = Number(btn.dataset.idx);
        const effectiveList = EscalaEngine.getEffectiveChamadaList(scale, analysis, k);
        const row = effectiveList.find((r) => r.rowType === 'extra' && r.extraIdx === idx);
        if (row) openChamadaPicker(k, { mode: 'extra', extraIdx: idx, row }, scale, analysis);
      });
    });

    container.querySelectorAll('[data-del-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.delExtra;
        const idx = Number(btn.dataset.idx);
        scale.chamada[k].extraRows.splice(idx, 1);
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderChamadaTab();
      });
    });

    container.querySelectorAll('textarea[data-chamada-obs]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const k = ta.dataset.chamadaObs;
        scale.chamada[k].obs = ta.value;
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    container.querySelectorAll('input[data-chamada-stat]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const [k, field] = inp.dataset.chamadaStat.split('.');
        scale.chamada[k][field] = inp.value;
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    // Alterar Graduado de Serviço no rodapé da Folha de Chamada
    container.querySelectorAll('select[data-chamada-grad]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const k = sel.dataset.chamadaGrad;
        const repShiftKey = k === 'DIURNO' ? 'T1T2' : k;
        const defGrad = getDefaultReportGraduado(repShiftKey, scale);
        const chosen = sel.value.trim();
        scale.chamada[k].graduado = (chosen && chosen.toLowerCase() !== defGrad.toLowerCase()) ? chosen : '';

        const effective = scale.chamada[k].graduado || defGrad;
        const opts = Array.from(sel.options).map((o) => o.value);
        const matched = opts.find((v) => v.toLowerCase() === effective.toLowerCase()) || '';
        const isOv = Boolean(scale.chamada[k].graduado && (!defGrad || scale.chamada[k].graduado.toLowerCase() !== defGrad.toLowerCase()));

        container.querySelectorAll(`[data-chamada-grad-print="${k}"]`).forEach((sp) => {
          sp.textContent = matched ? ` (${matched})` : '';
        });
        container.querySelectorAll(`[data-reset-chamada-grad="${k}"]`).forEach((btn) => {
          btn.classList.toggle('hidden', !isOv);
        });

        scale.manualEdited = true;
        scale.dirty = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        updateOfficializeUI(scale);
      });
    });

    // Repor Graduado de Serviço por defeito na Folha de Chamada
    container.querySelectorAll('[data-reset-chamada-grad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.resetChamadaGrad;
        scale.chamada[k].graduado = '';
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderChamadaTab();
      });
    });

    document.getElementById('btnPrintEscalaAndChamadas').onclick = () => triggerPrint('all');
    document.getElementById('btnPrintEscalaOnly').onclick = () => triggerPrint('escala');
    document.getElementById('btnPrintChamadasOnly').onclick = () => triggerPrint('chamada');
    const chkSimplex = document.getElementById('chkForceSimplex');
    if (chkSimplex) {
      chkSimplex.onchange = () => {
        localStorage.setItem(SIMPLEX_KEY, chkSimplex.checked ? '1' : '0');
      };
    }
  }

  // ==================== TAB 4: RELATÓRIOS DOS GRADUADOS ====================
  const REPORT_META = {
    T0: {
      btnLabel: 'T0 (00:00 - 08:00)',
      subtitle: 'T0 — 00:00 às 08:00',
      elementsTitle: 'Elementos de Vigilância do T0 (00:00 - 08:00)'
    },
    T1T2: {
      btnLabel: 'T1 e T2 (08:00 - 16:00 / 08:00 - 19:00)',
      subtitle: 'T1, T2 e Diurnos — 08:00 às 16:00 / 08:00 às 19:00',
      elementsTitle: 'Elementos de Vigilância dos Turnos T1 e T2'
    },
    T3: {
      btnLabel: 'T3 (16:00 - 00:00)',
      subtitle: 'T3 — 16:00 às 00:00',
      elementsTitle: 'Elementos de Vigilância do T3 (16:00 - 00:00)'
    }
  };

  function toNum(v) {
    const n = parseInt(String(v == null ? '' : v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
  }

  function computePopTotals(pop) {
    const totalPlus = (pop.entrados || []).filter((r) => String(r.nome || '').trim()).length;
    const totalMinus = (pop.saidos || []).filter((r) => String(r.nome || '').trim()).length;
    const transporte = toNum(pop.transporte);
    const aposMov = transporte + totalPlus - totalMinus;
    const existente =
      toNum(pop.piso1) +
      toNum(pop.piso2) +
      toNum(pop.camarata) +
      toNum(pop.celasAdmissao) +
      toNum(pop.celaDisciplinar) +
      toNum(pop.casaSaida) +
      toNum(pop.casaRegimeAberto);
    const diff = existente - aposMov;
    const totalGeral =
      existente +
      toNum(pop.noutrosEp) +
      toNum(pop.saidasPrecarias) +
      toNum(pop.hospitalizados) +
      toNum(pop.evadidos);
    return { totalPlus, totalMinus, aposMov, existente, diff, totalGeral };
  }

  function findElementQuick(analysis, mode, rawVal) {
    const val = String(rawVal || '').trim().toLowerCase();
    if (!val) return null;
    const all = Object.values((analysis && analysis.elementInfoMap) || {});
    if (mode === 'num') {
      return all.find((i) => String(i.label || '').trim().toLowerCase() === val) || null;
    }
    const getFL = (name) =>
      ((window.HorasEPTurnosReader && HorasEPTurnosReader.getFirstAndLastName)
        ? HorasEPTurnosReader.getFirstAndLastName(name)
        : String(name || '')).trim().toLowerCase();

    const exact = all.find(
      (i) =>
        String((i.el && i.el.name) || '').trim().toLowerCase() === val ||
        String(i.shortName || '').trim().toLowerCase() === val ||
        getFL(i.el && i.el.name) === val
    );
    if (exact) return exact;
    if (val.length >= 3) {
      const partial = all.filter(
        (i) =>
          String((i.el && i.el.name) || '').toLowerCase().includes(val) ||
          String(i.shortName || '').toLowerCase().includes(val) ||
          getFL(i.el && i.el.name).includes(val)
      );
      if (partial.length === 1) return partial[0];
    }
    return null;
  }

  const EXCLUDED_REPORT_ROLES = new Set(['Chefia', 'Chefia/Adjunto', 'Graduado de Serviço']);

  function getReportVisibleElements(shiftKey, scale, analysis) {
    const rep = EscalaEngine.ensureReportShape(scale.relatorios[shiftKey], shiftKey);
    const hiddenElSet = new Set(rep.hiddenElements || []);
    const elMap = (analysis && analysis.elementInfoMap) || {};
    const effectiveList = EscalaEngine.getEffectiveChamadaList(scale, analysis, shiftKey);
    const baseList = effectiveList
      .filter((r) => {
        const hasContent =
          r.rowType === 'scheduled' ||
          String(r.label || '').trim() ||
          String(r.name || '').trim() ||
          String(r.turnosText || '').trim();
        if (!hasContent) return false;
        const info = r.elementId ? elMap[String(r.elementId)] : null;
        if (info && EXCLUDED_REPORT_ROLES.has(info.mainRole)) return false;
        if (shiftKey === 'T1T2') {
          if (info) {
            return Boolean(info.hasT1 || info.hasT2);
          }
          return /\b(T1|T2)\b/i.test(String(r.turnosText || ''));
        }
        return true;
      })
      .map((r, idx) => Object.assign({}, r, {
        repKey: r.rowType === 'scheduled' ? `sch:${r.origId}` : `chx:${r.extraIdx ?? idx}`
      }))
      .filter((r) => !hiddenElSet.has(r.repKey));

    let orderedBaseList = baseList;
    if (shiftKey === 'T1T2') {
      const getShiftPriority = (row) => {
        const info = row && row.elementId ? elMap[String(row.elementId)] : null;
        const rawTurnos = String((info && Array.isArray(info.codes) ? info.codes.join(' ') : '') || (row && row.turnosText) || '').toUpperCase();
        const hasT1 = Boolean((info && info.hasT1) || /\bT1\b/.test(rawTurnos));
        const hasT2 = Boolean((info && info.hasT2) || /\bT2\b/.test(rawTurnos));
        if (hasT1 && !hasT2) return 0; // T1 (inclui T1 + T3)
        if (hasT1 && hasT2) return 1;
        if (hasT2) return 2; // T2
        return 3;
      };
      orderedBaseList = [...baseList].sort((a, b) => {
        const pa = getShiftPriority(a);
        const pb = getShiftPriority(b);
        if (pa !== pb) return pa - pb;
        const numA = elMap[String(a.elementId)]?.scaleNum ?? 9999;
        const numB = elMap[String(b.elementId)]?.scaleNum ?? 9999;
        if (numA !== numB) return numA - numB;
        return String(a.label || '').localeCompare(String(b.label || ''), 'pt-PT', { numeric: true });
      });
    }

    const extraEls = (rep.extraElements || []).map((r, idx) => ({
      rowType: 'rep-extra',
      repExtraIdx: idx,
      label: r.label || '',
      name: r.name || '',
      turnosText: r.turnos || ''
    }));

    return { list: [...orderedBaseList, ...extraEls], hiddenElSet };
  }

  function getDefaultReportGraduado(shiftKey, scale) {
    if (!scale || !scale.chefia) return '';
    if (shiftKey === 'T0') return String(scale.chefia.gradT0 || '').trim();
    if (shiftKey === 'T3') return String(scale.chefia.gradT3 || '').trim();
    // T1 e T2: por defeito é o Graduado do T2 (se T2 estiver vazio, usa o T1)
    return String(scale.chefia.gradT2 || scale.chefia.gradT1 || '').trim();
  }

  function getListedGraduados(scale, analysis, extraNames) {
    const map = new Map();
    const addName = (raw) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };

    Object.values((analysis && analysis.elementInfoMap) || {})
      .filter((i) => i && i.mainRole === 'Graduado de Serviço')
      .sort((a, b) => a.scaleNum - b.scaleNum || String(a.shortName || '').localeCompare(String(b.shortName || ''), 'pt-PT'))
      .forEach((i) => addName(i.shortName));

    const ch = (scale && scale.chefia) || {};
    [ch.gradT0, ch.gradT1, ch.gradT2, ch.gradT3].forEach(addName);
    (extraNames || []).forEach(addName);

    return Array.from(map.values());
  }

  function buildSingleReportHtml(shiftKey, scale, analysis, dateStr, isActiveOnScreen) {
    const meta = REPORT_META[shiftKey];
    const rep = EscalaEngine.ensureReportShape(scale.relatorios[shiftKey], shiftKey);
    scale.relatorios[shiftKey] = rep;

    const { list, hiddenElSet } = getReportVisibleElements(shiftKey, scale, analysis);
    const listCount = countFilledChamadaRows(list);

    const diurnoServiceElems = shiftKey === 'T1T2'
      ? (analysis.diurnoAll || [])
          .filter((i) => !EXCLUDED_REPORT_ROLES.has(i.mainRole))
          .sort((a, b) => a.scaleNum - b.scaleNum || String(a.label || '').localeCompare(String(b.label || ''), 'pt-PT', { numeric: true }))
      : [];
    const diurnoServiceNumsHtml = diurnoServiceElems
      .map((i) => String(i.label || '').trim())
      .filter(Boolean)
      .map((lbl) => `<span class="rel-svc-num">${esc(lbl)}</span>`)
      .join('');
    const servicoCount = shiftKey === 'T1T2' ? diurnoServiceElems.length : listCount;

    const hiddenSwSet = new Set(rep.hiddenSwaps || []);
    const rawSwapsList = shiftKey === 'T0'
      ? analysis.swapDetails.t0
      : (shiftKey === 'T3' ? analysis.swapDetails.t3 : analysis.swapDetails.diurno);

    const visibleAutoSwaps = rawSwapsList
      .map((sw, idx) => Object.assign({}, sw, {
        swapKey: `${sw.ownerLabel}|${sw.doerLabel}|${sw.shiftCode || ''}|${idx}`
      }))
      .filter((sw) => !hiddenSwSet.has(sw.swapKey));

    const extraSwaps = rep.extraSwaps || [];

    const defaultGrad = getDefaultReportGraduado(shiftKey, scale);
    const savedGrad = String(rep.graduado || '').trim();
    const rawGradName = savedGrad || defaultGrad;
    const gradOptions = getListedGraduados(scale, analysis, [savedGrad, defaultGrad]);
    const gradName = gradOptions.find((g) => g.toLowerCase() === rawGradName.toLowerCase()) || rawGradName;
    const isGradOverridden = Boolean(savedGrad && (!defaultGrad || savedGrad.toLowerCase() !== defaultGrad.toLowerCase()));
    const disGradAttr = getPermissions().canEditReportsAndChamada ? '' : 'disabled';

    const gradSigHtml = `<div>O Graduado de Serviço<span class="rel-grad-print" data-rep-grad-print="${shiftKey}">${gradName ? ` (${esc(gradName)})` : ''}</span><span class="rel-grad-ctrl no-print"><select class="rel-grad-select" data-rep-grad="${shiftKey}" ${disGradAttr} title="Alterar Graduado de Serviço deste relatório">${!gradName ? '<option value="" selected>— Selecionar —</option>' : ''}${gradOptions.map((g) => `<option value="${esc(g)}" ${g === gradName ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select><button type="button" class="btn-tiny ${isGradOverridden ? '' : 'hidden'}" data-reset-rel-grad="${shiftKey}" ${disGradAttr} title="Repor Graduado por defeito (${esc(defaultGrad || 'vazio')})">↺</button></span><br/><span class="rel-sig-line">___________________________________</span></div>`;

    const di = analysis.dayInfo;
    const dateLine = `${dateStr} — ${di.weekday}` +
      (di.isHoliday ? ` (Feriado: ${di.holidayName})` : (di.isWeekend ? ' (Fim de Semana)' : ''));

    const pop = rep.pop;
    const pt = computePopTotals(pop);

    let swapRowsHtml = '';
    const swapNameListId = shiftKey === 'T1T2' ? 'dlRelNamesShort' : 'dlRelNames';
    visibleAutoSwaps.forEach((sw) => {
      const ownerDisp = shiftKey === 'T1T2' ? (sw.ownerFirstLast || sw.ownerName || '—') : (sw.ownerName || '—');
      const doerDisp = shiftKey === 'T1T2' ? (sw.doerFirstLast || sw.doerName || '—') : (sw.doerName || '—');
      swapRowsHtml += `<tr style="height:22px;">
        <td style="text-align:left;">${esc(ownerDisp)}</td>
        <td><strong>${esc(sw.ownerLabel)}</strong></td>
        <td style="text-align:left;">${esc(doerDisp)}</td>
        <td><strong>${esc(sw.doerLabel)}</strong></td>
        <td>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
            <span style="flex:1;text-align:center;">${esc(sw.shiftCode || '')}</span>
            <button type="button" class="btn-tiny btn-tiny-danger no-print" data-del-rel-swap="${shiftKey}" data-swap-key="${esc(sw.swapKey)}" title="Remover linha">✕</button>
          </div>
        </td>
      </tr>`;
    });

    extraSwaps.forEach((sw, idx) => {
      swapRowsHtml += `<tr style="height:24px;">
        <td><input class="rep-inp" list="${swapNameListId}" data-rep-swap-extra="${shiftKey}" data-idx="${idx}" data-field="ownerName" placeholder="Nome escalado..." value="${esc(sw.ownerName)}" /></td>
        <td><input class="rep-inp center" list="dlRelNums" data-rep-swap-extra="${shiftKey}" data-idx="${idx}" data-field="ownerLabel" placeholder="Nº" value="${esc(sw.ownerLabel)}" /></td>
        <td><input class="rep-inp" list="${swapNameListId}" data-rep-swap-extra="${shiftKey}" data-idx="${idx}" data-field="doerName" placeholder="Nome efetua..." value="${esc(sw.doerName)}" /></td>
        <td><input class="rep-inp center" list="dlRelNums" data-rep-swap-extra="${shiftKey}" data-idx="${idx}" data-field="doerLabel" placeholder="Nº" value="${esc(sw.doerLabel)}" /></td>
        <td>
          <div style="display:flex;align-items:center;gap:4px;">
            <input class="rep-inp center" data-rep-swap-extra="${shiftKey}" data-idx="${idx}" data-field="shiftCode" placeholder="ex: T1" value="${esc(sw.shiftCode)}" />
            <button type="button" class="btn-tiny btn-tiny-danger no-print" data-del-rel-swap="${shiftKey}" data-extra-idx="${idx}" title="Remover linha">✕</button>
          </div>
        </td>
      </tr>`;
    });

    if (visibleAutoSwaps.length === 0 && extraSwaps.length === 0) {
      swapRowsHtml = `<tr style="height:22px;"><td colspan="5" style="color:#64748b;">Sem trocas registadas para este turno</td></tr>`;
    }

    let specificHtml = '';
    if (shiftKey === 'T1T2') {
      const ce = rep.casasExternas;
      specificHtml = `
        <div class="section-bar">Verificação / Batimento de Grades das Celas</div>
        <table class="grid-table compact-table rel-table-grades">
          <tr>
            <th style="width:28%;">Elemento de Vigilância</th>
            <th style="width:9%;">N.º</th>
            <th style="width:20%;">Graduado</th>
            <th style="width:28%;">Rubrica</th>
            <th style="width:15%;">Hora</th>
          </tr>
          ${rep.grades.map((g, idx) => `
            <tr style="height:26px;">
              <td><input class="rep-inp" data-rep="${shiftKey}" data-path="grades.${idx}.elem" value="${esc(g.elem)}" /></td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="grades.${idx}.num" value="${esc(g.num)}" /></td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="grades.${idx}.graduado" value="${esc(g.graduado)}" /></td>
              <td class="rubrica-cell">&nbsp;</td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="grades.${idx}.hora" value="${esc(g.hora)}" /></td>
            </tr>`).join('')}
        </table>

        <div class="section-bar">Verificação Prévia do Pátio de Recreio da Zona Prisional</div>
        <table class="grid-table compact-table rel-table-patio">
          <tr>
            <th style="width:26%;">Elemento de Vigilância</th>
            <th style="width:9%;">N.º</th>
            <th style="width:26%;">Rubrica</th>
            <th style="width:13%;">1.ª Hora</th>
            <th style="width:13%;">2.ª Hora</th>
            <th style="width:13%;">3.ª Hora</th>
          </tr>
          ${rep.patio.map((p, idx) => `
            <tr style="height:26px;">
              <td><input class="rep-inp" data-rep="${shiftKey}" data-path="patio.${idx}.elem" value="${esc(p.elem)}" /></td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="patio.${idx}.num" value="${esc(p.num)}" /></td>
              <td class="rubrica-cell">&nbsp;</td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="patio.${idx}.h1" value="${esc(p.h1)}" /></td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="patio.${idx}.h2" value="${esc(p.h2)}" /></td>
              <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="patio.${idx}.h3" value="${esc(p.h3)}" /></td>
            </tr>`).join('')}
        </table>

        <div class="section-bar">Verificação / Conto de Reclusos nas Casas Externas</div>
        <table class="grid-table compact-table rel-table-casas">
          <tr>
            <th style="width:24%;">Casas</th>
            <th style="width:14%;">12h30</th>
            <th style="width:24%;" class="conto-sep-right">Rubrica</th>
            <th style="width:14%;">18h30</th>
            <th style="width:24%;">Rubrica</th>
          </tr>
          <tr style="height:26px;">
            <th>Casa de Saída</th>
            <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="casasExternas.saida.h1230" value="${esc(ce.saida.h1230)}" /></td>
            <td class="rubrica-cell conto-sep-right">&nbsp;</td>
            <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="casasExternas.saida.h1830" value="${esc(ce.saida.h1830)}" /></td>
            <td class="rubrica-cell">&nbsp;</td>
          </tr>
          <tr style="height:26px;">
            <th>Regime Aberto</th>
            <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="casasExternas.aberto.h1230" value="${esc(ce.aberto.h1230)}" /></td>
            <td class="rubrica-cell conto-sep-right">&nbsp;</td>
            <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="casasExternas.aberto.h1830" value="${esc(ce.aberto.h1830)}" /></td>
            <td class="rubrica-cell">&nbsp;</td>
          </tr>
        </table>`;
    } else {
      const ce = rep.casasExternas;
      const renderContoRow = (label, keyName) => {
        const arr = ce[keyName];
        return `<tr style="height:26px;">
          <th>${label}</th>
          ${[0, 1, 2].map((i) => `
            <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="casasExternas.${keyName}.${i}.cont" value="${esc(arr[i].cont)}" /></td>
            <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="casasExternas.${keyName}.${i}.hora" value="${esc(arr[i].hora)}" /></td>
            <td class="rubrica-cell${i < 2 ? ' conto-sep-right' : ''}">&nbsp;</td>
          `).join('')}
        </tr>`;
      };

      specificHtml = `
        <div class="section-bar">Verificação / Conto Noturno dos Reclusos Alojados nas Casas Externas</div>
        <table class="grid-table compact-table rel-table-casas">
          <tr>
            <th style="width:16%;">Casas</th>
            <th>Cont.</th><th>Hora</th><th style="width:11%;" class="conto-sep-right">Rubrica</th>
            <th>Cont.</th><th>Hora</th><th style="width:11%;" class="conto-sep-right">Rubrica</th>
            <th>Cont.</th><th>Hora</th><th style="width:11%;">Rubrica</th>
          </tr>
          ${renderContoRow('Casa Saída', 'saida')}
          ${renderContoRow('R. Aberto', 'aberto')}
        </table>

        <div class="section-bar">Rotações dos Postos de Serviço</div>
        <table class="grid-table compact-table rel-table-rotacoes">
          <tr>
            <th>Hora</th><th>Posto</th><th>Nº</th>
            <th>Hora</th><th>Posto</th><th>Nº</th>
            <th>Hora</th><th>Posto</th><th>Nº</th>
            <th>Hora</th><th>Posto</th><th>Nº</th>
          </tr>
          ${(() => {
            const rotScaleOptions = [];
            const seenRotLbl = new Set();
            list.forEach((item) => {
              const lbl = String((item && item.label) || '').trim();
              if (lbl && !seenRotLbl.has(lbl)) {
                seenRotLbl.add(lbl);
                rotScaleOptions.push(lbl);
              }
            });
            return rep.rotacoes.map((row, idx) => `
              <tr style="height:23px;">
                ${['c0', 'c1', 'c2', 'c3'].map((ck) => {
                  const curVal = String((row[ck] && row[ck].elem) || '').trim();
                  const opts = rotScaleOptions.slice();
                  if (curVal && !seenRotLbl.has(curVal)) opts.push(curVal);
                  return `
                    <td style="width:7%;"><input class="rep-inp center" data-rep="${shiftKey}" data-path="rotacoes.${idx}.${ck}.hora" value="${esc(row[ck].hora)}" /></td>
                    <td style="width:11%;"><input class="rep-inp center" data-rep="${shiftKey}" data-path="rotacoes.${idx}.posto" value="${esc(row.posto)}" /></td>
                    <td style="width:7%;">
                      <select class="rep-inp rep-rot-select center" data-rep="${shiftKey}" data-path="rotacoes.${idx}.${ck}.elem" ${disGradAttr}>
                        <option value="" ${!curVal ? 'selected' : ''}></option>
                        ${opts.map((lbl) => `<option value="${esc(lbl)}" ${lbl === curVal ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
                      </select>
                    </td>`;
                }).join('')}
              </tr>`).join('');
          })()}
        </table>`;
    }

    const alimentacaoHtml = shiftKey === 'T1T2' ? `
      <div class="section-bar">Alimentação</div>
      <table class="grid-table compact-table rel-table-alimentacao">
        <tr><th style="width:16%;">Refeição</th><th style="width:12%;">Tipo</th><th>Menu</th></tr>
        <tr>
          <th colspan="2">Pequeno-Almoço</th>
          <td><input class="rep-inp" data-rep="${shiftKey}" data-path="alimentacao.pequenoAlmoco" value="${esc(rep.alimentacao.pequenoAlmoco)}" /></td>
        </tr>
        <tr>
          <th rowspan="2">Almoço</th>
          <th>Normal</th>
          <td><input class="rep-inp" data-rep="${shiftKey}" data-path="alimentacao.almocoNormal" value="${esc(rep.alimentacao.almocoNormal)}" /></td>
        </tr>
        <tr>
          <th>Dieta</th>
          <td><input class="rep-inp" data-rep="${shiftKey}" data-path="alimentacao.almocoDieta" value="${esc(rep.alimentacao.almocoDieta)}" /></td>
        </tr>
        <tr>
          <th rowspan="2">Jantar</th>
          <th>Normal</th>
          <td><input class="rep-inp" data-rep="${shiftKey}" data-path="alimentacao.jantarNormal" value="${esc(rep.alimentacao.jantarNormal)}" /></td>
        </tr>
        <tr>
          <th>Dieta</th>
          <td><input class="rep-inp" data-rep="${shiftKey}" data-path="alimentacao.jantarDieta" value="${esc(rep.alimentacao.jantarDieta)}" /></td>
        </tr>
        <tr>
          <th colspan="2">Reforço</th>
          <td><input class="rep-inp" data-rep="${shiftKey}" data-path="alimentacao.reforco" value="${esc(rep.alimentacao.reforco)}" /></td>
        </tr>
      </table>` : '';

    return `
      <div class="rel-wrapper ${isActiveOnScreen ? '' : 'rel-screen-hidden'}" data-rel-shift="${shiftKey}">
        <!-- PÁGINA 1 -->
        <div class="card rel-page rel-page-1">
          <div class="rel-hdr ${di.kind}">
            <div class="rel-hdr-left">
              <h3>Estabelecimento Prisional de Caldas da Rainha</h3>
              <p>Serviço de Vigilância — <strong>Relatório do Graduado de Serviço</strong></p>
              <p class="rel-shift-tag">${esc(meta.subtitle)}</p>
            </div>
            <div class="rel-hdr-right">
              <div class="rel-visto">Visto: _________________</div>
              <div class="rel-date"><strong>Data:</strong> ${esc(dateLine)}</div>
            </div>
          </div>

          ${shiftKey === 'T1T2' ? `
            <div class="section-bar">Elementos de Vigilância de Serviço</div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 0 6px;">
              <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                ${diurnoServiceNumsHtml || '<span style="color:#64748b;font-size:11px;">—</span>'}
              </div>
              <div class="rel-stats-row" style="margin:0;margin-left:auto;">
                <span class="rel-stat-item"><strong>Serviço:</strong> <span class="rep-stat-box" id="relServCount-${shiftKey}">${servicoCount}</span></span>
                <label class="rel-stat-item"><strong>Faltas:</strong> <input class="rep-stat-inp" data-rep="${shiftKey}" data-path="faltas" value="${esc(rep.faltas)}" /></label>
                <label class="rel-stat-item"><strong>Apresentações:</strong> <input class="rep-stat-inp" data-rep="${shiftKey}" data-path="apresentacoes" value="${esc(rep.apresentacoes)}" /></label>
              </div>
            </div>
          ` : ''}

          <div class="section-bar" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>${esc(meta.elementsTitle)}</span>
            <span class="no-print" style="display:flex;gap:4px;">
              ${hiddenElSet.size > 0 ? `<button type="button" class="btn-tiny" data-restore-rel-el="${shiftKey}" title="Repor elementos removidos">↺ Repor (${hiddenElSet.size})</button>` : ''}
              <button type="button" class="btn-tiny" data-add-rel-el="${shiftKey}">+ Linha</button>
            </span>
          </div>
          ${shiftKey !== 'T1T2' ? `
            <div class="rel-stats-row">
              <span class="rel-stat-item"><strong>Serviço:</strong> <span class="rep-stat-box" id="relServCount-${shiftKey}">${servicoCount}</span></span>
              <label class="rel-stat-item"><strong>Faltas:</strong> <input class="rep-stat-inp" data-rep="${shiftKey}" data-path="faltas" value="${esc(rep.faltas)}" /></label>
              <label class="rel-stat-item"><strong>Apresentações:</strong> <input class="rep-stat-inp" data-rep="${shiftKey}" data-path="apresentacoes" value="${esc(rep.apresentacoes)}" /></label>
            </div>
          ` : ''}

          ${(() => {
            const getDisplayShort = (item) => {
              const info = item && item.elementId && analysis.elementInfoMap
                ? analysis.elementInfoMap[String(item.elementId)]
                : null;
              return getElementFirstLastName(info, item && item.name);
            };

            const renderElCells = (item, compact) => {
              if (!item) return '<td></td><td></td><td></td><td></td>';
              const delAttr = item.rowType === 'rep-extra'
                ? `data-extra-idx="${item.repExtraIdx}"`
                : `data-rep-key="${esc(item.repKey)}"`;
              const rubricaCell = `<td class="rubrica-cell">
                <div style="display:flex;align-items:center;justify-content:flex-end;">
                  <button type="button" class="btn-tiny btn-tiny-danger no-print" data-del-rel-el="${shiftKey}" ${delAttr} title="Remover elemento">✕</button>
                </div>
              </td>`;

              if (item.rowType === 'rep-extra') {
                const nameListId = shiftKey === 'T1T2' ? 'dlRelNamesShort' : 'dlRelNamesFull';
                return `
                  <td><input class="rep-inp center" list="dlRelNums" data-rep-el-extra="${shiftKey}" data-idx="${item.repExtraIdx}" data-field="label" placeholder="Nº" value="${esc(item.label)}" /></td>
                  <td><input class="rep-inp" list="${nameListId}" data-rep-el-extra="${shiftKey}" data-idx="${item.repExtraIdx}" data-field="name" placeholder="Nome..." value="${esc(item.name)}" /></td>
                  <td><input class="rep-inp center" data-rep-el-extra="${shiftKey}" data-idx="${item.repExtraIdx}" data-field="turnos" placeholder="${shiftKey === 'T1T2' ? 'T1/T2' : shiftKey}" value="${esc(item.turnosText)}" /></td>
                  ${rubricaCell}`;
              }

              return `
                <td><strong>${esc(item.label)}</strong></td>
                <td style="text-align:left;${compact ? 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' : ''}">${esc(compact ? getDisplayShort(item) : item.name)}</td>
                <td>${esc(item.turnosText)}</td>
                ${rubricaCell}`;
            };

            if (shiftKey === 'T1T2' && list.length > 0) {
              const half = Math.ceil(list.length / 2);
              const leftList = list.slice(0, half);
              const rightList = list.slice(half);
              let rowsHtml = '';
              for (let i = 0; i < half; i++) {
                rowsHtml += `<tr style="height:22px;">
                  ${renderElCells(leftList[i], true)}
                  ${renderElCells(rightList[i], true)}
                </tr>`;
              }
              return `
                <table class="grid-table compact-table rel-table-elements rel-table-elements-dual">
                  <tr>
                    <th style="width:6%;">Nº</th>
                    <th style="width:21%;">Nome</th>
                    <th style="width:9%;">Turno</th>
                    <th style="width:14%;">Rubrica</th>
                    <th style="width:6%;">Nº</th>
                    <th style="width:21%;">Nome</th>
                    <th style="width:9%;">Turno</th>
                    <th style="width:14%;">Rubrica</th>
                  </tr>
                  ${rowsHtml}
                </table>`;
            }

            return `
              <table class="grid-table compact-table rel-table-elements">
                <tr>
                  <th style="width:10%;">Nº Esc.</th>
                  <th style="width:42%;">Nome</th>
                  <th style="width:16%;">Turno(s)</th>
                  <th style="width:32%;">Rubrica</th>
                </tr>
                ${list.length
                  ? list.map((r) => `<tr style="height:26px;">${renderElCells(r, false)}</tr>`).join('')
                  : '<tr><td colspan="4">Sem elementos</td></tr>'}
              </table>`;
          })()}

          ${specificHtml}

          <div class="section-bar" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>Trocas de Serviço / Turno entre Elementos de Vigilância</span>
            <span class="no-print" style="display:flex;gap:4px;">
              ${hiddenSwSet.size > 0 ? `<button type="button" class="btn-tiny" data-restore-rel-swap="${shiftKey}" title="Repor trocas removidas">↺ Repor (${hiddenSwSet.size})</button>` : ''}
              <button type="button" class="btn-tiny" data-add-rel-swap="${shiftKey}">+ Linha</button>
            </span>
          </div>
          <table class="grid-table compact-table rel-table-swaps">
            <tr>
              <th colspan="2">Escalado para prestar serviço</th>
              <th colspan="2">Efectua o serviço</th>
              <th rowspan="2" style="width:12%;">Período(s)</th>
            </tr>
            <tr>
              <th style="width:35%;">Nome</th><th style="width:9%;">N.º</th>
              <th style="width:35%;">Nome</th><th style="width:9%;">N.º</th>
            </tr>
            ${swapRowsHtml}
          </table>

          <div class="rel-obs-wrap">
            <label class="rel-obs-label">Obs.:</label>
            <textarea class="obs-textarea mini-textarea rel-obs-ta" data-rep="${shiftKey}" data-path="obs">${esc(rep.obs || '')}</textarea>
            <div class="rel-obs-print-mirror" data-rep-obs-mirror="${shiftKey}">${esc(rep.obs || '')}</div>
          </div>

          <div class="rel-footer">
            <p class="rel-place">Estabelecimento Prisional de Caldas da Rainha, ${esc(dateStr)}</p>
            <div class="rel-sigs">
              ${gradSigHtml}
              <div>O Chefe de Guardas<br/><span class="rel-sig-line">___________________________________</span></div>
            </div>
          </div>
        </div>

        <!-- PÁGINA 2 -->
        <div class="card rel-page rel-page-2">
          <div class="rel-hdr ${di.kind}">
            <div class="rel-hdr-left">
              <h3>Estabelecimento Prisional de Caldas da Rainha</h3>
              <p>Serviço de Vigilância — <strong>Relatório do Graduado de Serviço (Pág. 2)</strong></p>
              <p class="rel-shift-tag">${esc(meta.subtitle)}</p>
            </div>
            <div class="rel-hdr-right">
              <div class="rel-visto">Visto: _________________</div>
              <div class="rel-date"><strong>Data:</strong> ${esc(dateLine)}</div>
            </div>
          </div>

          <div class="section-bar">Movimento da População Prisional</div>
          <div class="pop-top-row">
            <label class="pop-transporte-label"><span>Transporte do dia anterior:</span>
              <input type="number" min="0" class="rep-num-inp pop-transporte-inp" data-rep="${shiftKey}" data-path="pop.transporte" data-pop-calc="${shiftKey}" value="${esc(pop.transporte)}" />
            </label>
          </div>

          <div class="mov-split">
            <div>
              <div class="mov-subhdr">
                <span>Reclusos — Entrados (Total +: <strong id="totPlus-${shiftKey}">${pt.totalPlus}</strong>)</span>
                <button type="button" class="btn-tiny no-print" data-add-mov="${shiftKey}.entrados">+ Linha</button>
              </div>
              <table class="grid-table compact-table rel-table-mov">
                <tr><th>Nome</th><th style="width:36%;">Origem</th><th style="width:10%;">Cela</th></tr>
                ${pop.entrados.map((r, i) => `
                  <tr>
                    <td><input class="rep-inp" data-rep="${shiftKey}" data-path="pop.entrados.${i}.nome" data-pop-calc="${shiftKey}" value="${esc(r.nome)}" /></td>
                    <td><input class="rep-inp" data-rep="${shiftKey}" data-path="pop.entrados.${i}.local" value="${esc(r.local)}" /></td>
                    <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="pop.entrados.${i}.cela" value="${esc(r.cela)}" /></td>
                  </tr>`).join('')}
              </table>
            </div>

            <div>
              <div class="mov-subhdr">
                <span>Reclusos — Saídos / Transferidos (Total -: <strong id="totMinus-${shiftKey}">${pt.totalMinus}</strong>)</span>
                <button type="button" class="btn-tiny no-print" data-add-mov="${shiftKey}.saidos">+ Linha</button>
              </div>
              <table class="grid-table compact-table rel-table-mov">
                <tr><th>Nome</th><th style="width:36%;">Destino</th><th style="width:10%;">Cela</th></tr>
                ${pop.saidos.map((r, i) => `
                  <tr>
                    <td><input class="rep-inp" data-rep="${shiftKey}" data-path="pop.saidos.${i}.nome" data-pop-calc="${shiftKey}" value="${esc(r.nome)}" /></td>
                    <td><input class="rep-inp" data-rep="${shiftKey}" data-path="pop.saidos.${i}.local" value="${esc(r.local)}" /></td>
                    <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="pop.saidos.${i}.cela" value="${esc(r.cela)}" /></td>
                  </tr>`).join('')}
              </table>
            </div>
          </div>

          <div class="pop-grid">
            <table class="grid-table compact-table rel-table-conto">
              <tr><th colspan="2">Conto Geral</th></tr>
              <tr><th style="text-align:left;">Zona Prisional — 1.º Piso</th><td style="width:28%;"><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.piso1" data-pop-calc="${shiftKey}" value="${esc(pop.piso1)}" /></td></tr>
              <tr><th style="text-align:left;">Zona Prisional — 2.º Piso</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.piso2" data-pop-calc="${shiftKey}" value="${esc(pop.piso2)}" /></td></tr>
              <tr><th style="text-align:left;">Camarata</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.camarata" data-pop-calc="${shiftKey}" value="${esc(pop.camarata)}" /></td></tr>
              <tr><th style="text-align:left;">Admissão — Celas Admissão</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.celasAdmissao" data-pop-calc="${shiftKey}" value="${esc(pop.celasAdmissao)}" /></td></tr>
              <tr><th style="text-align:left;">Admissão — Cela Disciplinar</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.celaDisciplinar" data-pop-calc="${shiftKey}" value="${esc(pop.celaDisciplinar)}" /></td></tr>
              <tr><th style="text-align:left;">Casa de Saída</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.casaSaida" data-pop-calc="${shiftKey}" value="${esc(pop.casaSaida)}" /></td></tr>
              <tr><th style="text-align:left;">Casa Regime Aberto</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.casaRegimeAberto" data-pop-calc="${shiftKey}" value="${esc(pop.casaRegimeAberto)}" /></td></tr>
              <tr class="tot-row"><th style="text-align:left;">Total Existente</th><td id="totExist-${shiftKey}" class="pop-big-total"><strong>${pt.existente}</strong></td></tr>
            </table>

            <table class="grid-table compact-table rel-table-resumo">
              <tr><th colspan="2">Resumo Geral</th></tr>
              <tr><th style="text-align:left;">Total após Movimentos (Transp. + E - S)</th><td style="width:28%;" id="totApos-${shiftKey}"><strong>${pt.aposMov}</strong></td></tr>
              <tr><th style="text-align:left;">Diferença (Existente − Movimentos)</th><td id="totDiff-${shiftKey}" class="${pt.diff === 0 ? 'diff-ok' : 'diff-err'}"><strong>${pt.diff}</strong></td></tr>
              <tr><th style="text-align:left;">Noutros Estabelecimentos</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.noutrosEp" data-pop-calc="${shiftKey}" value="${esc(pop.noutrosEp)}" /></td></tr>
              <tr><th style="text-align:left;">Saídas Precárias</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.saidasPrecarias" data-pop-calc="${shiftKey}" value="${esc(pop.saidasPrecarias)}" /></td></tr>
              <tr><th style="text-align:left;">Hospitalizados</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.hospitalizados" data-pop-calc="${shiftKey}" value="${esc(pop.hospitalizados)}" /></td></tr>
              <tr><th style="text-align:left;">Evadidos</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.evadidos" data-pop-calc="${shiftKey}" value="${esc(pop.evadidos)}" /></td></tr>
              <tr class="tot-row"><th style="text-align:left;">Total Geral</th><td id="totGeral-${shiftKey}" class="pop-big-total"><strong>${pt.totalGeral}</strong></td></tr>
              <tr><th style="text-align:left;">Trânsitos</th><td><input type="number" min="0" class="rep-num-inp" data-rep="${shiftKey}" data-path="pop.transitos" value="${esc(pop.transitos)}" /></td></tr>
            </table>
          </div>

          ${alimentacaoHtml}

          <div class="mov-subhdr" style="margin-top:8px;">
            <span><strong>Mudanças de Cela</strong></span>
            <button type="button" class="btn-tiny no-print" data-add-cela="${shiftKey}">+ Linha</button>
          </div>
          <table class="grid-table compact-table rel-table-mudancas">
            <tr>
              <th style="width:40%;">Nome do Recluso</th>
              <th style="width:12%;">Da Cela</th>
              <th style="width:12%;">P/ Cela</th>
              <th style="width:36%;">Motivo</th>
            </tr>
            ${rep.mudancasCela.map((mc, i) => `
              <tr>
                <td><input class="rep-inp" data-rep="${shiftKey}" data-path="mudancasCela.${i}.nome" value="${esc(mc.nome)}" /></td>
                <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="mudancasCela.${i}.de" value="${esc(mc.de)}" /></td>
                <td><input class="rep-inp center" data-rep="${shiftKey}" data-path="mudancasCela.${i}.para" value="${esc(mc.para)}" /></td>
                <td><input class="rep-inp" data-rep="${shiftKey}" data-path="mudancasCela.${i}.motivo" value="${esc(mc.motivo)}" /></td>
              </tr>`).join('')}
          </table>

          <div class="section-bar" style="margin-top:8px;">Ocorrências</div>
          <textarea class="obs-textarea ocorrencias-ta" data-rep="${shiftKey}" data-path="ocorrencias" placeholder="Registe aqui ocorrências relevantes do turno...">${esc(rep.ocorrencias || '')}</textarea>
          <div class="ocorrencias-print-mirror" data-rep-mirror="${shiftKey}">${esc(rep.ocorrencias || '')}</div>

          <div class="rel-footer">
            <p class="rel-place">Estabelecimento Prisional de Caldas da Rainha, ${esc(dateStr)}</p>
            <div class="rel-sigs">
              ${gradSigHtml}
              <div>O Chefe de Guardas<br/><span class="rel-sig-line">___________________________________</span></div>
            </div>
          </div>
          ${getPermissions().canEditReportsAndChamada && getPermissions().canSaveDrive
            ? `<div class="no-print" style="margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;">
                <button type="button" class="btn btn-green btn-save-report" data-save-rel="${shiftKey}">💾 Guardar Relatório ${esc(getReportShortLabel(shiftKey))}</button>
              </div>`
            : ''}
        </div>
      </div>`;
  }

  function refreshPopTotalsUI(shiftKey, scale) {
    const pt = computePopTotals(scale.relatorios[shiftKey].pop);
    const setTxt = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = `<strong>${v}</strong>`;
    };
    const setSimple = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(v);
    };
    setSimple(`totPlus-${shiftKey}`, pt.totalPlus);
    setSimple(`totMinus-${shiftKey}`, pt.totalMinus);
    setTxt(`totExist-${shiftKey}`, pt.existente);
    setTxt(`totApos-${shiftKey}`, pt.aposMov);
    setTxt(`totGeral-${shiftKey}`, pt.totalGeral);
    const diffEl = document.getElementById(`totDiff-${shiftKey}`);
    if (diffEl) {
      diffEl.innerHTML = `<strong>${pt.diff}</strong>`;
      diffEl.className = pt.diff === 0 ? 'diff-ok' : 'diff-err';
    }
  }

  function copyPrevPopIntoReport(shiftKey) {
    const scale = getOrCreateCurrentDayScale();
    const findPop = (dayObj, shiftOrder) => {
      if (!dayObj || !dayObj.relatorios) return null;
      for (const k of shiftOrder) {
        const r = dayObj.relatorios[k];
        if (r && r.pop && computePopTotals(r.pop).existente > 0) {
          return { shift: k, pop: r.pop };
        }
      }
      return null;
    };

    let found = null;
    let srcLabel = '';
    if (shiftKey === 'T1T2') {
      found = findPop(scale, ['T0']);
      if (found) srcLabel = 'T0 de hoje';
    } else if (shiftKey === 'T3') {
      found = findPop(scale, ['T1T2', 'T0']);
      if (found) srcLabel = found.shift === 'T1T2' ? 'T1/T2 de hoje' : 'T0 de hoje';
    }

    if (!found) {
      const prevDate = HorasEPTurnosReader.addDaysISO(currentDate, -1);
      found = findPop(escalaData.days[prevDate], ['T3', 'T1T2', 'T0']);
      if (found) srcLabel = `${found.shift === 'T1T2' ? 'T1/T2' : found.shift} de ${prevDate}`;
    }

    if (!found) {
      showToast('Não foi encontrado efetivo anterior preenchido (hoje ou dia anterior).');
      return;
    }

    const prevTotals = computePopTotals(found.pop);
    const targetPop = scale.relatorios[shiftKey].pop;
    targetPop.transporte = String(prevTotals.existente);
    ['piso1', 'piso2', 'camarata', 'celasAdmissao', 'celaDisciplinar', 'casaSaida', 'casaRegimeAberto', 'noutrosEp', 'saidasPrecarias', 'hospitalizados', 'evadidos', 'transitos'].forEach((f) => {
      targetPop[f] = found.pop[f] || '';
    });
    scale.relatorios[shiftKey]._dirty = true;
    scale.manualEdited = true;
    scale.dirty = true;
    saveLocal(LOCAL_ESCALA_KEY, escalaData);
    showToast(`Efetivo copiado de ${srcLabel}!`);
    renderRelatoriosTab();
  }

  function selectDefaultReportShiftForGraduado() {
    if (!currentUser || !window.EscalaEngine) return;
    const analysis = EscalaEngine.analyzeDayFromTurnos(
      turnosState,
      currentDate,
      escalaData.profiles,
      escalaData.days
    );
    const elMap = (analysis && analysis.elementInfoMap) || {};
    let info = currentUser.id != null ? elMap[String(currentUser.id)] : null;
    if (!info && currentUser.email) {
      const emailLow = String(currentUser.email).trim().toLowerCase();
      info = Object.values(elMap).find(
        (i) => i && i.el && String(i.el.email || '').trim().toLowerCase() === emailLow
      ) || null;
    }
    if (!info) return;

    const isGraduado =
      info.mainRole === 'Graduado de Serviço' ||
      normalizeRoleLevel(currentUser.level) === '2';
    if (!isGraduado) return;

    if (info.hasT0) {
      currentReportShift = 'T0';
    } else if (info.hasT2) {
      currentReportShift = 'T1T2';
    } else if (info.hasT3) {
      currentReportShift = 'T3';
    } else if (info.hasT1) {
      currentReportShift = 'T1T2';
    }
  }

  function renderRelatoriosTab() {
    const perms = getPermissions();
    const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles, escalaData.days);
    const scale = getOrCreateCurrentDayScale();
    const [y, m, d] = currentDate.split('-').map(Number);
    const dateStr = `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;

    const todayISO = HorasEPTurnosReader.formatDateISO(new Date());
    const isServiceDay = currentDate === todayISO;
    const dDiurno = scale.diurno || {};
    const verifSig = JSON.stringify([
      'fl',
      scale.chefia.gradT1, scale.chefia.gradT2,
      dDiurno.piso1_1, dDiurno.piso1_2, dDiurno.piso2_1, dDiurno.piso2_2,
      dDiurno.patio_1, dDiurno.patio_2, dDiurno.patio_3
    ]);

    ['T0', 'T1T2', 'T3'].forEach((sk) => {
      const rep = EscalaEngine.ensureReportShape(scale.relatorios[sk], sk);
      const shouldAutoSyncVerif = sk === 'T1T2' && (isServiceDay || rep._verifScaleSig !== verifSig);
      scale.relatorios[sk] = EscalaEngine.syncReportFromScale(rep, sk, scale, analysis, shouldAutoSyncVerif);
      if (sk === 'T1T2') {
        scale.relatorios[sk]._verifScaleSig = verifSig;
      }
    });

    const allElemsSorted = Object.values(analysis.elementInfoMap || {}).sort(
      (a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT')
    );
    const dlNumsHtml = allElemsSorted
      .map((i) => `<option value="${esc(i.label)}">${esc(i.shortName)}</option>`)
      .join('');
    const dlNamesHtml = allElemsSorted
      .map((i) => `<option value="${esc(i.shortName)}">Nº ${esc(i.label)} — ${esc(i.el.name)}</option>`)
      .join('');
    const dlNamesFullHtml = allElemsSorted
      .map((i) => {
        const fullUp = String((i.el && i.el.name) || '').trim().toUpperCase();
        return `<option value="${esc(fullUp)}">Nº ${esc(i.label)} — ${esc(i.shortName)}</option>`;
      })
      .join('');
    const dlNamesShortHtml = allElemsSorted
      .map((i) => {
        const full = String((i.el && i.el.name) || '').trim();
        const firstLast = getElementFirstLastName(i, full);
        return `<option value="${esc(firstLast)}">Nº ${esc(i.label)} — ${esc(full)}</option>`;
      })
      .join('');

    const container = document.getElementById('relatoriosContainer');
    container.innerHTML = `
      <datalist id="dlRelNums">${dlNumsHtml}</datalist>
      <datalist id="dlRelNames">${dlNamesHtml}</datalist>
      <datalist id="dlRelNamesFull">${dlNamesFullHtml}</datalist>
      <datalist id="dlRelNamesShort">${dlNamesShortHtml}</datalist>
      <div class="rel-toolbar no-print">
        <div class="rel-subtabs">
          ${['T0', 'T1T2', 'T3'].map((sk) => `
            <button type="button" class="subtab-btn ${currentReportShift === sk ? 'active' : ''}" data-rel-tab="${sk}">
              ${esc(REPORT_META[sk].btnLabel)}
            </button>`).join('')}
        </div>
        <div class="rel-actions">
          ${perms.canEditReportsAndChamada && perms.canSaveDrive
            ? `<button type="button" class="btn btn-green btn-save-report" data-save-rel="${currentReportShift}">💾 Guardar Relatório ${esc(getReportShortLabel(currentReportShift))}</button>`
            : ''}
          <button type="button" class="btn btn-light" id="btnSyncRelFromScale">🔄 Atualizar da Escala</button>
          <button type="button" class="btn btn-light" id="btnCopyPrevPop">📋 Copiar Efetivo Anterior</button>
          <button type="button" class="btn btn-accent" id="btnPrintRelP1">🖨️ Pág. 1</button>
          <button type="button" class="btn btn-accent" id="btnPrintRelP2">🖨️ Pág. 2</button>
          <button type="button" class="btn btn-light" id="btnPrintRelOne">🖨️ Relatório Completo</button>
          <button type="button" class="btn btn-light" id="btnPrintRelAll">🖨️ Os 3 Relatórios</button>
        </div>
      </div>
      <div id="relWarningsBox" class="warnings-box no-print hidden" style="margin-bottom:10px;"></div>
      <div class="rel-sheets-wrap">
        ${buildSingleReportHtml('T0', scale, analysis, dateStr, currentReportShift === 'T0')}
        ${buildSingleReportHtml('T1T2', scale, analysis, dateStr, currentReportShift === 'T1T2')}
        ${buildSingleReportHtml('T3', scale, analysis, dateStr, currentReportShift === 'T3')}
      </div>
    `;

    container.querySelectorAll('[data-rel-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentReportShift = btn.dataset.relTab;
        renderRelatoriosTab();
      });
    });

    const markReportDirty = (sk) => {
      if (scale.relatorios[sk]) scale.relatorios[sk]._dirty = true;
      scale.manualEdited = true;
      scale.dirty = true;
      scale.updatedAt = Date.now();
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
      updateReportSaveButtonsUI(sk);
    };

    const handleRepFieldUpdate = (inp) => {
      const sk = inp.dataset.rep;
      const path = inp.dataset.path;
      setNested(scale.relatorios[sk], path, inp.value);
      markReportDirty(sk);
      if (/^rotacoes\.\d+\.posto$/.test(path)) {
        container.querySelectorAll(`[data-rep="${sk}"][data-path="${path}"]`).forEach((peer) => {
          if (peer !== inp) peer.value = inp.value;
        });
      }
      if (path === 'ocorrencias') {
        const mirror = container.querySelector(`[data-rep-mirror="${sk}"]`);
        if (mirror) mirror.textContent = inp.value;
        autoResizeOcorrencias(inp);
      }
      if (path === 'obs') {
        const obsMirror = container.querySelector(`[data-rep-obs-mirror="${sk}"]`);
        if (obsMirror) obsMirror.textContent = inp.value;
      }
      if (inp.dataset.popCalc) {
        refreshPopTotalsUI(inp.dataset.popCalc, scale);
      }
    };

    const autoResizeOcorrencias = (ta) => {
      if (!ta) return;
      ta.style.height = 'auto';
      ta.style.height = Math.max(75, ta.scrollHeight + 2) + 'px';
    };

    container.querySelectorAll('textarea.ocorrencias-ta').forEach(autoResizeOcorrencias);

    container.querySelectorAll('[data-rep][data-path]').forEach((inp) => {
      const evtName = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(evtName, () => handleRepFieldUpdate(inp));
    });

    // Navegação com Enter no "Movimento da População Prisional" -> passa para a linha seguinte
    const POP_VERTICAL_ORDER = [
      'pop.piso1',
      'pop.piso2',
      'pop.camarata',
      'pop.celasAdmissao',
      'pop.celaDisciplinar',
      'pop.casaSaida',
      'pop.casaRegimeAberto',
      'pop.noutrosEp',
      'pop.saidasPrecarias',
      'pop.hospitalizados',
      'pop.evadidos',
      'pop.transitos'
    ];

    const MOV_FIELD_ORDER = ['nome', 'local', 'cela'];

    container.querySelectorAll('input[data-rep][data-path^="pop."]').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        const sk = inp.dataset.rep;
        const path = inp.dataset.path;
        const vIdx = POP_VERTICAL_ORDER.indexOf(path);

        // No Conto dos Reclusos (campos numéricos): setas Cima/Baixo navegam entre linhas sem alterar o número
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          if (path === 'pop.transporte' || vIdx !== -1) {
            e.preventDefault();
            let targetPath = null;
            if (path === 'pop.transporte') {
              if (e.key === 'ArrowDown') targetPath = 'pop.piso1';
            } else if (e.key === 'ArrowUp') {
              targetPath = vIdx > 0 ? POP_VERTICAL_ORDER[vIdx - 1] : 'pop.transporte';
            } else if (e.key === 'ArrowDown') {
              if (vIdx + 1 < POP_VERTICAL_ORDER.length) targetPath = POP_VERTICAL_ORDER[vIdx + 1];
            }
            if (targetPath) {
              const targetEl = container.querySelector(`input[data-rep="${sk}"][data-path="${targetPath}"]`);
              if (targetEl) {
                targetEl.focus();
                if (typeof targetEl.select === 'function') targetEl.select();
              }
            }
          }
          return;
        }

        if (e.key !== 'Enter') return;
        e.preventDefault();
        let nextPath = null;

        if (path === 'pop.transporte') {
          nextPath = 'pop.entrados.0.nome';
        } else {
          const movMatch = path.match(/^pop\.(entrados|saidos)\.(\d+)\.(nome|local|cela)$/);
          if (movMatch) {
            // Entrados / Saídos: Enter funciona como TAB (direita -> próxima linha à esquerda)
            const listName = movMatch[1];
            const idx = Number(movMatch[2]);
            const field = movMatch[3];
            const fIdx = MOV_FIELD_ORDER.indexOf(field);
            if (fIdx !== -1 && fIdx + 1 < MOV_FIELD_ORDER.length) {
              nextPath = `pop.${listName}.${idx}.${MOV_FIELD_ORDER[fIdx + 1]}`;
            } else {
              const nextRowNome = `pop.${listName}.${idx + 1}.nome`;
              if (container.querySelector(`input[data-rep="${sk}"][data-path="${nextRowNome}"]`)) {
                nextPath = nextRowNome;
              } else if (listName === 'entrados') {
                nextPath = 'pop.saidos.0.nome';
              } else {
                nextPath = 'pop.piso1';
              }
            }
          } else if (vIdx !== -1 && vIdx + 1 < POP_VERTICAL_ORDER.length) {
            nextPath = POP_VERTICAL_ORDER[vIdx + 1];
          }
        }

        if (nextPath) {
          const nextEl = container.querySelector(`input[data-rep="${sk}"][data-path="${nextPath}"]`);
          if (nextEl) {
            nextEl.focus();
            if (typeof nextEl.select === 'function') nextEl.select();
          }
        }
      });
    });

    // Navegação com Enter em "Mudanças de Cela" -> funciona como TAB (direita -> próxima linha à esquerda)
    const CELA_FIELD_ORDER = ['nome', 'de', 'para', 'motivo'];
    container.querySelectorAll('input[data-rep][data-path^="mudancasCela."]').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const sk = inp.dataset.rep;
        const path = inp.dataset.path;
        const m = path.match(/^mudancasCela\.(\d+)\.(nome|de|para|motivo)$/);
        if (!m) return;
        const idx = Number(m[1]);
        const field = m[2];
        const fIdx = CELA_FIELD_ORDER.indexOf(field);
        let nextEl = null;

        if (fIdx !== -1 && fIdx + 1 < CELA_FIELD_ORDER.length) {
          const nextPath = `mudancasCela.${idx}.${CELA_FIELD_ORDER[fIdx + 1]}`;
          nextEl = container.querySelector(`input[data-rep="${sk}"][data-path="${nextPath}"]`);
        } else {
          const nextRowPath = `mudancasCela.${idx + 1}.nome`;
          nextEl = container.querySelector(`input[data-rep="${sk}"][data-path="${nextRowPath}"]`)
            || container.querySelector(`textarea[data-rep="${sk}"][data-path="ocorrencias"]`);
        }

        if (nextEl) {
          nextEl.focus();
          if (typeof nextEl.select === 'function') nextEl.select();
        }
      });
    });

    container.querySelectorAll('[data-save-rel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        saveSingleReportToSupabase(btn.dataset.saveRel);
      });
    });
    updateReportSaveButtonsUI(currentReportShift);

    container.querySelectorAll('[data-add-mov]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [sk, listName] = btn.dataset.addMov.split('.');
        scale.relatorios[sk].pop[listName].push({ nome: '', local: '', cela: '' });
        scale.manualEdited = true;
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    container.querySelectorAll('[data-add-cela]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.addCela;
        scale.relatorios[sk].mudancasCela.push({ nome: '', de: '', para: '', motivo: '' });
        scale.manualEdited = true;
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    document.getElementById('btnSyncRelFromScale').onclick = () => {
      scale.relatorios[currentReportShift] = EscalaEngine.syncReportFromScale(
        scale.relatorios[currentReportShift], currentReportShift, scale, analysis, true
      );
      scale.relatorios[currentReportShift]._dirty = true;
      scale.manualEdited = true;
      scale.dirty = true;
      saveLocal(LOCAL_ESCALA_KEY, escalaData);
      showToast('Postos e rotações atualizados a partir da escala!');
      renderRelatoriosTab();
    };
    // + Linha (Elementos de Vigilância)
    container.querySelectorAll('[data-add-rel-el]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.addRelEl;
        const rep = scale.relatorios[sk];
        if (!Array.isArray(rep.extraElements)) rep.extraElements = [];
        const newIdx = rep.extraElements.length;
        rep.extraElements.push({ label: '', name: '', turnos: sk === 'T1T2' ? '' : sk });
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
        const inp = container.querySelector(`input[data-rep-el-extra="${sk}"][data-idx="${newIdx}"][data-field="label"]`);
        if (inp) inp.focus();
      });
    });

    // ✕ Remover linha (Elementos de Vigilância)
    container.querySelectorAll('[data-del-rel-el]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.delRelEl;
        const rep = scale.relatorios[sk];
        if (btn.dataset.extraIdx !== undefined) {
          rep.extraElements.splice(Number(btn.dataset.extraIdx), 1);
        } else if (btn.dataset.repKey) {
          if (!Array.isArray(rep.hiddenElements)) rep.hiddenElements = [];
          if (!rep.hiddenElements.includes(btn.dataset.repKey)) {
            rep.hiddenElements.push(btn.dataset.repKey);
          }
        }
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    // ↺ Repor elementos removidos
    container.querySelectorAll('[data-restore-rel-el]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.restoreRelEl;
        scale.relatorios[sk].hiddenElements = [];
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    // Pesquisa rápida (N.º <-> Nome) nos Elementos acrescentados
    container.querySelectorAll('[data-rep-el-extra]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const sk = inp.dataset.repElExtra;
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.field;
        const row = scale.relatorios[sk].extraElements[idx];
        if (!row) return;
        row[field] = inp.value;

        if (field === 'label') {
          const hit = findElementQuick(analysis, 'num', inp.value);
          if (hit) {
            const full = String((hit.el && hit.el.name) || '').trim();
            const nameVal = sk === 'T1T2'
              ? getElementFirstLastName(hit, full)
              : full.toUpperCase();
            row.name = nameVal;
            const peer = container.querySelector(`input[data-rep-el-extra="${sk}"][data-idx="${idx}"][data-field="name"]`);
            if (peer) peer.value = nameVal;
          }
        } else if (field === 'name') {
          const hit = findElementQuick(analysis, 'name', inp.value);
          if (hit) {
            row.label = hit.label;
            const peer = container.querySelector(`input[data-rep-el-extra="${sk}"][data-idx="${idx}"][data-field="label"]`);
            if (peer) peer.value = hit.label;
          }
        }

        const { list } = getReportVisibleElements(sk, scale, analysis);
        const countEl = document.getElementById(`relServCount-${sk}`);
        if (countEl && sk !== 'T1T2') {
          countEl.textContent = String(countFilledChamadaRows(list));
        }
        // Atualizar elevadores das Rotações com os números de escala atualizados
        const updatedLbls = [];
        const seenUpdated = new Set();
        list.forEach((item) => {
          const lbl = String((item && item.label) || '').trim();
          if (lbl && !seenUpdated.has(lbl)) {
            seenUpdated.add(lbl);
            updatedLbls.push(lbl);
          }
        });
        container.querySelectorAll(`select.rep-rot-select[data-rep="${sk}"]`).forEach((sel) => {
          const curVal = String(sel.value || '').trim();
          const opts = updatedLbls.slice();
          if (curVal && !seenUpdated.has(curVal)) opts.push(curVal);
          sel.innerHTML = `<option value="" ${!curVal ? 'selected' : ''}></option>` +
            opts.map((lbl) => `<option value="${esc(lbl)}" ${lbl === curVal ? 'selected' : ''}>${esc(lbl)}</option>`).join('');
        });

        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    // + Linha (Trocas de Serviço)
    container.querySelectorAll('[data-add-rel-swap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.addRelSwap;
        const rep = scale.relatorios[sk];
        if (!Array.isArray(rep.extraSwaps)) rep.extraSwaps = [];
        const newIdx = rep.extraSwaps.length;
        rep.extraSwaps.push({
          ownerName: '',
          ownerLabel: '',
          doerName: '',
          doerLabel: '',
          shiftCode: sk === 'T1T2' ? '' : sk
        });
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
        const inp = container.querySelector(`input[data-rep-swap-extra="${sk}"][data-idx="${newIdx}"][data-field="ownerLabel"]`);
        if (inp) inp.focus();
      });
    });

    // ✕ Remover linha (Trocas de Serviço)
    container.querySelectorAll('[data-del-rel-swap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.delRelSwap;
        const rep = scale.relatorios[sk];
        if (btn.dataset.extraIdx !== undefined) {
          rep.extraSwaps.splice(Number(btn.dataset.extraIdx), 1);
        } else if (btn.dataset.swapKey) {
          if (!Array.isArray(rep.hiddenSwaps)) rep.hiddenSwaps = [];
          if (!rep.hiddenSwaps.includes(btn.dataset.swapKey)) {
            rep.hiddenSwaps.push(btn.dataset.swapKey);
          }
        }
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    // ↺ Repor trocas removidas
    container.querySelectorAll('[data-restore-rel-swap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.restoreRelSwap;
        scale.relatorios[sk].hiddenSwaps = [];
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    // Pesquisa rápida (N.º <-> Nome) nas Trocas acrescentadas
    container.querySelectorAll('[data-rep-swap-extra]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const sk = inp.dataset.repSwapExtra;
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.field;
        const row = scale.relatorios[sk].extraSwaps[idx];
        if (!row) return;
        row[field] = inp.value;

        const pairMap = {
          ownerLabel: { mode: 'num', target: 'ownerName' },
          ownerName: { mode: 'name', target: 'ownerLabel' },
          doerLabel: { mode: 'num', target: 'doerName' },
          doerName: { mode: 'name', target: 'doerLabel' }
        };
        const map = pairMap[field];
        if (map) {
          const hit = findElementQuick(analysis, map.mode, inp.value);
          if (hit) {
            const val = map.mode === 'num'
              ? (sk === 'T1T2' ? getElementFirstLastName(hit) : hit.shortName)
              : hit.label;
            row[map.target] = val;
            const peer = container.querySelector(`input[data-rep-swap-extra="${sk}"][data-idx="${idx}"][data-field="${map.target}"]`);
            if (peer) peer.value = val;
          }
        }

        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    // Alterar Graduado de Serviço no rodapé (sincroniza Pág. 1 e Pág. 2)
    container.querySelectorAll('select[data-rep-grad]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const sk = sel.dataset.repGrad;
        const rep = scale.relatorios[sk];
        const defGrad = getDefaultReportGraduado(sk, scale);
        const chosen = sel.value.trim();
        rep.graduado = (chosen && chosen.toLowerCase() !== defGrad.toLowerCase()) ? chosen : '';

        const effective = rep.graduado || defGrad;
        const opts = Array.from(sel.options).map((o) => o.value);
        const matched = opts.find((v) => v.toLowerCase() === effective.toLowerCase()) || '';
        const isOv = Boolean(rep.graduado && (!defGrad || rep.graduado.toLowerCase() !== defGrad.toLowerCase()));

        container.querySelectorAll(`select[data-rep-grad="${sk}"]`).forEach((peer) => {
          peer.value = matched;
        });
        container.querySelectorAll(`[data-rep-grad-print="${sk}"]`).forEach((sp) => {
          sp.textContent = matched ? ` (${matched})` : '';
        });
        container.querySelectorAll(`[data-reset-rel-grad="${sk}"]`).forEach((btn) => {
          btn.classList.toggle('hidden', !isOv);
        });

        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
      });
    });

    // Repor Graduado de Serviço por defeito
    container.querySelectorAll('[data-reset-rel-grad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sk = btn.dataset.resetRelGrad;
        scale.relatorios[sk].graduado = '';
        scale.manualEdited = true;
        scale.updatedAt = Date.now();
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        renderRelatoriosTab();
      });
    });

    document.getElementById('btnCopyPrevPop').onclick = () => copyPrevPopIntoReport(currentReportShift);
    document.getElementById('btnPrintRelP1').onclick = () => triggerPrint('relatorio-p1');
    document.getElementById('btnPrintRelP2').onclick = () => triggerPrint('relatorio-p2');
    document.getElementById('btnPrintRelOne').onclick = () => triggerPrint('relatorio');
    // Verificação de incongruências do relatório face à escala e ausências (no dia do serviço ou sempre visível)
    const relWarnBox = document.getElementById('relWarningsBox');
    if (relWarnBox && perms.canViewWarnings) {
      const sk = currentReportShift;
      const rep = EscalaEngine.ensureReportShape(scale.relatorios[sk], sk);
      const dutyList = sk === 'T0' ? analysis.byShift.T0 : (sk === 'T3' ? analysis.byShift.T3 : analysis.diurnoAll);
      const dutyIds = new Set((dutyList || []).map((i) => String(i.id)));
      const absLookup = new Map();
      [
        ['O', analysis.byShift.FOLGAS],
        ['A', analysis.byShift.FALTAS],
        ['F', analysis.byShift.FERIAS]
      ].forEach(([defCode, grp]) => {
        (grp || []).forEach((i) => absLookup.set(String(i.id), i.badge || defCode));
      });
      const allElList = Object.values(analysis.elementInfoMap || {});
      const findEl = (val) => {
        const sVal = String(val || '').trim().toLowerCase();
        if (!sVal) return null;
        return allElList.find(
          (i) =>
            i.label.toLowerCase() === sVal ||
            i.shortName.toLowerCase() === sVal ||
            getElementFirstLastName(i).toLowerCase() === sVal
        ) || null;
      };
      const issues = [];
      const { list: visEls } = getReportVisibleElements(sk, scale, analysis);
      visEls.forEach((item) => {
        const info = (item.elementId && analysis.elementInfoMap[String(item.elementId)]) || findEl(item.label) || findEl(item.name);
        if (info && !dutyIds.has(String(info.id))) {
          const abs = absLookup.get(String(info.id));
          issues.push(`${info.label} (${info.shortName}) consta na lista do relatório mas está ${abs ? 'em ' + abs : 'fora do turno'}.`);
        }
      });
      if (sk === 'T1T2') {
        const dScale = scale.diurno || {};
        const expZp = [dScale.piso1_1, dScale.piso1_2, dScale.piso2_1, dScale.piso2_2].filter(Boolean);
        const expPt = [dScale.patio_1, dScale.patio_2, dScale.patio_3].filter(Boolean);
        (rep.grades || []).forEach((g, idx) => {
          const ref = String(g.num || g.elem || '').trim();
          if (!ref) return;
          const info = findEl(ref);
          if (info && !dutyIds.has(String(info.id))) {
            const abs = absLookup.get(String(info.id));
            issues.push(`Batimento de Grades (linha ${idx + 1}): ${info.label} (${info.shortName}) consta ${abs ? 'em ' + abs : 'fora do turno'}.`);
          } else if (expZp.length && !expZp.some((z) => z === g.num || z === g.elem)) {
            issues.push(`Batimento de Grades (linha ${idx + 1}): "${ref}" difere da Zona Prisional na escala.`);
          }
        });
        (rep.patio || []).forEach((p, idx) => {
          const ref = String(p.num || p.elem || '').trim();
          if (!ref) return;
          const info = findEl(ref);
          if (info && !dutyIds.has(String(info.id))) {
            const abs = absLookup.get(String(info.id));
            issues.push(`Verificação do Pátio (linha ${idx + 1}): ${info.label} (${info.shortName}) consta ${abs ? 'em ' + abs : 'fora do turno'}.`);
          } else if (expPt.length && !expPt.some((z) => z === p.num || z === p.elem)) {
            issues.push(`Verificação do Pátio (linha ${idx + 1}): "${ref}" difere do Pátio na escala.`);
          }
        });
      }
      if (issues.length > 0) {
        relWarnBox.classList.remove('hidden');
        relWarnBox.innerHTML = `<strong>⛔ Incongruências detetadas no Relatório (${sk})${isServiceDay ? ' — Dia de Serviço' : ''}:</strong><ul>` +
          issues.map((t) => `<li class="warn-restr">${esc(t)}</li>`).join('') + '</ul>';
      } else {
        relWarnBox.classList.add('hidden');
      }
    }

    document.getElementById('btnPrintRelAll').onclick = () => triggerPrint('relatorios-all');
  }

  // ==================== IMPRESSÃO / NAVEGAÇÃO ====================
  function createSimplexBlankPage() {
    const div = document.createElement('div');
    div.className = 'simplex-blank-page';
    div.setAttribute('aria-hidden', 'true');
    div.innerHTML = '&nbsp;';
    return div;
  }

  function clearSimplexBlankPages() {
    document.querySelectorAll('.simplex-blank-page').forEach((el) => el.remove());
  }

  function insertSimplexBlanksBetweenChamadas() {
    const sheets = document.querySelectorAll('#tabChamada .chamada-sheets-wrap > .chamada-sheet');
    sheets.forEach((sheet, idx) => {
      if (idx < sheets.length - 1 && sheet.parentNode) {
        sheet.parentNode.insertBefore(createSimplexBlankPage(), sheet.nextSibling);
      }
    });
  }

  function triggerPrint(mode) {
    const oldCopy = document.getElementById('sheetDocCopy');
    if (oldCopy) oldCopy.remove();
    clearSimplexBlankPages();

    const forceSimplex = isForceSimplexEnabled();

    if (mode === 'all') {
      renderEscalaTab();
      renderChamadaTab();
      const orig = document.getElementById('sheetDoc');
      if (orig && orig.parentNode) {
        const copy = orig.cloneNode(true);
        copy.id = 'sheetDocCopy';
        copy.classList.add('sheet-doc-copy');
        copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        if (forceSimplex) {
          const blank1 = createSimplexBlankPage();
          const blank2 = createSimplexBlankPage();
          orig.parentNode.insertBefore(blank1, orig.nextSibling);
          orig.parentNode.insertBefore(copy, blank1.nextSibling);
          orig.parentNode.insertBefore(blank2, copy.nextSibling);
        } else {
          orig.parentNode.insertBefore(copy, orig.nextSibling);
        }
      }
      if (forceSimplex) {
        insertSimplexBlanksBetweenChamadas();
      }
    } else if (mode === 'chamada') {
      renderChamadaTab();
      if (forceSimplex) {
        insertSimplexBlanksBetweenChamadas();
      }
    } else if (
      mode === 'relatorio' ||
      mode === 'relatorio-p1' ||
      mode === 'relatorio-p2' ||
      mode === 'relatorios-all'
    ) {
      renderRelatoriosTab();
    } else {
      renderEscalaTab();
    }
    document.body.classList.toggle('force-simplex', forceSimplex);
    document.body.dataset.printMode = mode || 'escala';
    window.print();
  }

  function renderAll() {
    applyPermissionsUI();
    document.getElementById('datePicker').value = currentDate;
    updateNavDayBadge();

    document.getElementById('tabEscala').classList.toggle('hidden', currentTab !== 'escala');
    document.getElementById('tabPerfis').classList.toggle('hidden', currentTab !== 'perfis');
    document.getElementById('tabChamada').classList.toggle('hidden', currentTab !== 'chamada');
    document.getElementById('tabRelatorios').classList.toggle('hidden', currentTab !== 'relatorios');
    document.getElementById('tabConfig').classList.toggle('hidden', currentTab !== 'config');

    document.body.dataset.printMode =
      currentTab === 'chamada' ? 'chamada'
      : (currentTab === 'relatorios' ? 'relatorio' : 'escala');

    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === currentTab);
    });

    if (currentTab === 'escala') renderEscalaTab();
    else if (currentTab === 'perfis') renderProfilesTab();
    else if (currentTab === 'chamada') renderChamadaTab();
    else if (currentTab === 'relatorios') renderRelatoriosTab();
    else if (currentTab === 'config') {
      document.getElementById('cfgUrlInput').value = cfg.execUrl;
      document.getElementById('cfgSecretInput').value = cfg.secret;
    }
    updateOfficializeUI();
  }

  async function refreshBackupStatusUI() {
    const el = document.getElementById('backupPathStatus');
    if (!el || !window.EscalaBackup) return;
    const meta = EscalaBackup.loadMeta();
    const handle = await EscalaBackup.getDirHandle();
    el.textContent = handle
      ? `Pasta guardada: "${handle.name}" | Último backup: ${meta.lastBackupDate || '—'}`
      : 'Nenhuma pasta de backup configurada (na primeira vez será pedida a pasta).';
    const chk = document.getElementById('chkAutoBackupDaily');
    if (chk) chk.checked = Boolean(meta.autoDaily);
  }

  function init() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);

    const btnLoginSync = document.getElementById('btnLoginSync');
    if (btnLoginSync) btnLoginSync.onclick = syncFromDrive;

    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
      btnLogout.onclick = () => {
        currentUser = null;
        localStorage.removeItem(SESSION_KEY);
        applyPermissionsUI();
      };
    }

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentTab = btn.dataset.tab;
        if (currentTab === 'relatorios') {
          selectDefaultReportShiftForGraduado();
        }
        renderAll();
      });
    });

    document.getElementById('btnPrevDay').onclick = () => {
      currentDate = HorasEPTurnosReader.addDaysISO(currentDate, -1);
      if (currentTab === 'relatorios') selectDefaultReportShiftForGraduado();
      renderAll();
    };
    document.getElementById('btnNextDay').onclick = () => {
      currentDate = HorasEPTurnosReader.addDaysISO(currentDate, 1);
      if (currentTab === 'relatorios') selectDefaultReportShiftForGraduado();
      renderAll();
    };
    document.getElementById('btnToday').onclick = () => {
      currentDate = HorasEPTurnosReader.formatDateISO(new Date());
      if (currentTab === 'relatorios') selectDefaultReportShiftForGraduado();
      renderAll();
    };
    document.getElementById('datePicker').onchange = (e) => {
      if (e.target.value) {
        currentDate = e.target.value;
        if (currentTab === 'relatorios') selectDefaultReportShiftForGraduado();
        renderAll();
      }
    };

    document.getElementById('btnSync').onclick = syncFromDrive;
    document.getElementById('btnSaveDrive').onclick = () => saveToDrive({ officializeCurrentDay: true });
    document.getElementById('btnSaveProfiles').onclick = () => saveToDrive({ officializeCurrentDay: false });

    const btnUndoAf = document.getElementById('btnUndoAutoFill');
    if (btnUndoAf) {
      btnUndoAf.onclick = () => {
        if (!getPermissions().canAutoFill) return;
        const stack = autoFillUndoStack.get(currentDate) || [];
        if (stack.length === 0) {
          showToast('Não há versão anterior para reverter.');
          return;
        }
        const prevDay = stack.pop();
        if (stack.length > 0) autoFillUndoStack.set(currentDate, stack);
        else autoFillUndoStack.delete(currentDate);
        saveAutoFillUndoMap();

        if (prevDay) {
          escalaData.days[currentDate] = prevDay;
        } else {
          delete escalaData.days[currentDate];
        }
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        showToast('Escala revertida para a versão anterior ao Auto-Preencher!');
        renderAll();
      };
    }

    document.getElementById('btnAutoFill').onclick = () => {
      if (!getPermissions().canAutoFill) return;
      const existing = escalaData.days[currentDate];
      const { scale: proposed } = EscalaEngine.autoFillDayScale(
        turnosState,
        currentDate,
        escalaData.profiles,
        existing,
        escalaData.days
      );

      const applyProposed = () => {
        const snapPrev = existing ? JSON.parse(JSON.stringify(existing)) : null;
        const stack = autoFillUndoStack.get(currentDate) || [];
        stack.push(snapPrev);
        if (stack.length > 10) stack.shift();
        autoFillUndoStack.set(currentDate, stack);
        saveAutoFillUndoMap();

        if (typeof applyEscaladorNotesToScale === 'function') {
          applyEscaladorNotesToScale(proposed, currentDate);
        }
        proposed.isBlankDraft = false;
        proposed.autoFilled = true;
        proposed.scaleEdited = true;
        proposed.manualEdited = true;
        proposed.savedOnDrive = false;
        proposed.officialized = false;
        proposed.dirty = true;
        proposed.updatedAt = Date.now();
        escalaData.days[currentDate] = proposed;
        saveLocal(LOCAL_ESCALA_KEY, escalaData);
        showToast('Escala preenchida! Use "↩ Reverter" se quiser voltar atrás.');
        renderAll();
      };

      const hasExistingChanges = Boolean(
        existing &&
        !existing.isBlankDraft &&
        EscalaEngine.hasScaleChanges(existing, proposed) &&
        (existing.scaleEdited || existing.manualEdited || existing.savedOnDrive || existing.officialized)
      );

      if (hasExistingChanges) {
        openAutoFillConfirmModal(applyProposed);
      } else {
        applyProposed();
      }
    };

    document.getElementById('btnPrint').onclick = () => {
      const mode = currentTab === 'chamada'
        ? 'chamada'
        : (currentTab === 'relatorios' ? 'relatorio' : 'escala');
      triggerPrint(mode);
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

    const btnSelDir = document.getElementById('btnSelectBackupDir');
    if (btnSelDir) {
      btnSelDir.onclick = async () => {
        try {
          const h = await EscalaBackup.pickBackupDirectory();
          showToast(`Pasta de backup guardada: ${h.name}`);
          refreshBackupStatusUI();
        } catch (e) {
          if (e.name !== 'AbortError') showToast(e.message || 'Não foi possível selecionar a pasta.');
        }
      };
    }

    const btnBackupNow = document.getElementById('btnRunBackupNow');
    if (btnBackupNow) {
      btnBackupNow.onclick = async () => {
        try {
          const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles, escalaData.days);
          const scale = getOrCreateCurrentDayScale();
          const res = await EscalaBackup.performBackup({ escalaData, turnosState, dateISO: currentDate, scale, analysis, promptIfMissing: true });
          showToast(res.mode === 'folder'
            ? `Backup + Excel guardados em "${res.folderName}"!`
            : 'Backup + Excel transferidos (Downloads).');
          refreshBackupStatusUI();
        } catch (e) {
          showToast('Erro no backup: ' + (e.message || e));
        }
      };
    }

    const btnXlsOnly = document.getElementById('btnExportExcelOnly');
    if (btnXlsOnly) {
      btnXlsOnly.onclick = () => {
        const analysis = EscalaEngine.analyzeDayFromTurnos(turnosState, currentDate, escalaData.profiles, escalaData.days);
        const scale = getOrCreateCurrentDayScale();
        EscalaBackup.exportExcelOnly(currentDate, scale, analysis);
        showToast(`Excel EscalaEP_${currentDate}.xlsx gerado!`);
      };
    }

    const chkAuto = document.getElementById('chkAutoBackupDaily');
    if (chkAuto) {
      chkAuto.onchange = () => {
        const meta = EscalaBackup.loadMeta();
        meta.autoDaily = chkAuto.checked;
        EscalaBackup.saveMeta(meta);
      };
    }

    refreshBackupStatusUI();

    if ('serviceWorker' in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js?v=1.2.70').then((reg) => {
        reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showToast('Nova versão detetada — a atualizar...');
              nw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      }).catch(() => {});
    }

    window.addEventListener('afterprint', clearSimplexBlankPages);
    renderAll();
    syncFromDrive(true);
    setupSupabaseRealtime();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
