/* Escala EP — Motor de Distribuição Automática, Validação e Relatórios (v1.2.51) */
(function (global) {
  'use strict';

  const MAIN_ROLES = [
    'Guarda (Geral)',
    'Chefia',
    'Chefia/Adjunto',
    'Escalador',
    'Graduado de Serviço',
    'Chefe de Ala',
    'Motorista',
    'Portaria',
    'Manutenção',
    'Impedido',
    'Feminina'
  ];

  const NON_POST_ROLES = new Set([
    'Chefia',
    'Chefia/Adjunto',
    'Escalador',
    'Graduado de Serviço'
  ]);

  const RESTRICTED_POSTS = [
    'Zona Prisional',
    'Zona Prisional 1º Piso',
    'Zona Prisional 2º Piso',
    'Portaria',
    'Pátio',
    'CCTV',
    'Posto 2',
    'Posto 3',
    'Torre',
    'Visitas'
  ];

  const WEEKDAY_NAMES_FULL = [
    'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
    'Quinta-feira', 'Sexta-feira', 'Sábado'
  ];

  const WEEKDAY_NAMES_SHORT = [
    'Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'
  ];

  const DEFAULT_OBS =
    'CADA PERÍODO DE SERVIÇO NO CCTV NÃO PODERÁ EXCEDER O TEMPO DE 60 MINUTOS.';

  function createEmptyChamadaMeta() {
    return {
      T0: { presencas: '', faltas: '', dispensado: '', graduado: '', obs: '', overrides: {}, extraRows: [] },
      DIURNO: { presencas: '', faltas: '', dispensado: '', graduado: '', obs: '', overrides: {}, extraRows: [] },
      T3: { presencas: '', faltas: '', dispensado: '', graduado: '', obs: '', overrides: {}, extraRows: [] }
    };
  }

  function createEmptyMovRows(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({ nome: '', local: '', cela: '' });
    }
    return arr;
  }

  function createEmptyCellChangeRows(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({ nome: '', de: '', para: '', motivo: '' });
    }
    return arr;
  }

  function createDefaultRotations(shiftKey) {
    if (shiftKey === 'T0') {
      const hours = [
        ['00:00', '02:00', '03:30', '07:00'], // Portaria
        ['00:00', '02:00', '03:30', '07:00'], // Posto 2
        ['00:00', '02:00', '03:30', '07:30'], // Zona Pr.
        ['00:00', '02:00', '03:30', '07:00'], // CCTV
        ['00:00', '', '', ''],
        ['00:00', '', '', '']
      ];
      const posts = ['Portaria', 'Posto 2', 'Zona Pr.', 'CCTV', '', ''];
      return posts.map((posto, idx) => ({
        posto,
        c0: { hora: hours[idx][0], elem: '' },
        c1: { hora: hours[idx][1], elem: '' },
        c2: { hora: hours[idx][2], elem: '' },
        c3: { hora: hours[idx][3], elem: '' }
      }));
    }
    if (shiftKey === 'T3') {
      const hours = [
        ['16:00', '19:00', '21:00', '23:00'], // Portaria
        ['16:00', '19:00', '21:00', '22:00'], // Posto 2
        ['16:00', '19:00', '21:00', '23:00'], // Zona Pr.
        ['16:00', '19:00', '21:00', '23:00'], // CCTV
        ['16:00', '', '', ''],
        ['16:00', '', '', '']
      ];
      const posts = ['Portaria', 'Posto 2', 'Zona Pr.', 'CCTV', '', ''];
      return posts.map((posto, idx) => ({
        posto,
        c0: { hora: hours[idx][0], elem: '' },
        c1: { hora: hours[idx][1], elem: '' },
        c2: { hora: hours[idx][2], elem: '' },
        c3: { hora: hours[idx][3], elem: '' }
      }));
    }
    return [];
  }

  function createEmptyPopData() {
    return {
      transporte: '',
      entrados: createEmptyMovRows(3),
      saidos: createEmptyMovRows(3),
      piso1: '',
      piso2: '',
      camarata: '',
      celasAdmissao: '',
      celaDisciplinar: '',
      casaSaida: '',
      casaRegimeAberto: '',
      noutrosEp: '',
      saidasPrecarias: '',
      hospitalizados: '',
      evadidos: '',
      transitos: ''
    };
  }

  function createEmptyReport(shiftKey) {
    const base = {
      faltas: '',
      apresentacoes: '',
      graduado: '',
      obs: '',
      ocorrencias: '',
      pop: createEmptyPopData(),
      mudancasCela: createEmptyCellChangeRows(3),
      extraElements: [],
      hiddenElements: [],
      extraSwaps: [],
      hiddenSwaps: []
    };
    if (shiftKey === 'T1T2') {
      base.grades = [
        { elem: '', num: '', graduado: '', hora: '' },
        { elem: '', num: '', graduado: '', hora: '' }
      ];
      base.patio = [
        { elem: '', num: '', h1: '', h2: '', h3: '' },
        { elem: '', num: '', h1: '', h2: '', h3: '' }
      ];
      base.casasExternas = {
        saida: { h1230: '', h1830: '' },
        aberto: { h1230: '', h1830: '' }
      };
      base.alimentacao = {
        pequenoAlmoco: '',
        almocoNormal: '',
        almocoDieta: '',
        jantarNormal: '',
        jantarDieta: '',
        reforco: ''
      };
    } else {
      base.casasExternas = {
        saida: [{ cont: '-', hora: '-' }, { cont: '-', hora: '-' }, { cont: '-', hora: '-' }],
        aberto: [{ cont: '', hora: '' }, { cont: '-', hora: '-' }, { cont: '', hora: '' }]
      };
      base.rotacoes = createDefaultRotations(shiftKey);
    }
    return base;
  }

  function createEmptyRelatorios() {
    return {
      T0: createEmptyReport('T0'),
      T1T2: createEmptyReport('T1T2'),
      T3: createEmptyReport('T3')
    };
  }

  function createEmptyDayScale(dateISO) {
    return {
      dateISO,
      chefia: {
        adjunto: '',
        gradT0: '',
        gradT1: '',
        gradT2: '',
        gradT3: ''
      },
      t0: {
        piso1_1: '', piso1_2: '',
        piso2_1: '', piso2_2: '',
        posto2_1: '', posto2_2: '',
        portaria_1: '', portaria_2: '',
        cctv_1: '',
        torre_1: ''
      },
      diurno: {
        chefeAla_1: '', chefeAla_2: '',
        piso1_1: '', piso1_2: '',
        piso2_1: '', piso2_2: '',
        patio_1: '', patio_2: '', patio_3: '',
        cctv_1: '', cctv_2: '',
        posto2_1: '', posto2_2: '',
        posto3_1: '', posto3_2: '',
        portaria_1: '', portaria_2: '', portaria_3: '',
        torre_t1: '', torre_t2: '',
        motoristaDia: '',
        brigadas: { man: '', polis: '' },
        visitas: {
          acesso_m1: '', acesso_m2: '', acesso_t1: '', acesso_t2: '',
          parl_m1: '', parl_m2: '', parl_t1: '', parl_t2: '',
          sacos_m: '', sacos_t: ''
        },
        rendicoes: {
          portaria_12: '', portaria_13: '',
          zp_12: '', zp_13: '',
          posto2_12: '', posto2_13: '',
          cctv_12: '', cctv_13: ''
        },
        diligenciasSlots: { d1: '', d2: '', d3: '', d4: '', d5: '', d6: '' },
        diligencias: '',
        outrosServicos: ''
      },
      t3: {
        piso1_1: '', piso1_2: '',
        piso2_1: '', piso2_2: '',
        posto2_1: '', posto2_2: '',
        portaria_1: '', portaria_2: '',
        cctv_1: '',
        torre_1: ''
      },
      chamada: createEmptyChamadaMeta(),
      relatorios: createEmptyRelatorios(),
      observacoes: DEFAULT_OBS,
      scaleEdited: false,
      manualEdited: false,
      updatedAt: Date.now()
    };
  }

  function ensureReportShape(rep, shiftKey) {
    const base = createEmptyReport(shiftKey);
    if (!rep || typeof rep !== 'object') return base;
    const out = Object.assign({}, base, rep);
    out.graduado = String(rep.graduado || '');
    out.pop = Object.assign({}, base.pop, rep.pop || {});
    out.pop.entrados = Array.isArray(rep.pop && rep.pop.entrados) && rep.pop.entrados.length
      ? rep.pop.entrados.map((r) => Object.assign({ nome: '', local: '', cela: '' }, r || {}))
      : base.pop.entrados;
    out.pop.saidos = Array.isArray(rep.pop && rep.pop.saidos) && rep.pop.saidos.length
      ? rep.pop.saidos.map((r) => Object.assign({ nome: '', local: '', cela: '' }, r || {}))
      : base.pop.saidos;
    out.mudancasCela = Array.isArray(rep.mudancasCela) && rep.mudancasCela.length
      ? rep.mudancasCela.map((r) => Object.assign({ nome: '', de: '', para: '', motivo: '' }, r || {}))
      : base.mudancasCela;
    out.extraElements = Array.isArray(rep.extraElements)
      ? rep.extraElements.map((r) => ({
          label: String((r && r.label) || ''),
          name: String((r && r.name) || ''),
          turnos: String((r && r.turnos) || '')
        }))
      : [];
    out.hiddenElements = Array.isArray(rep.hiddenElements)
      ? rep.hiddenElements.map((x) => String(x))
      : [];
    out.extraSwaps = Array.isArray(rep.extraSwaps)
      ? rep.extraSwaps.map((r) => ({
          ownerName: String((r && r.ownerName) || ''),
          ownerLabel: String((r && r.ownerLabel) || ''),
          doerName: String((r && r.doerName) || ''),
          doerLabel: String((r && r.doerLabel) || ''),
          shiftCode: String((r && r.shiftCode) || '')
        }))
      : [];
    out.hiddenSwaps = Array.isArray(rep.hiddenSwaps)
      ? rep.hiddenSwaps.map((x) => String(x))
      : [];

    if (shiftKey === 'T1T2') {
      out.grades = Array.isArray(rep.grades) && rep.grades.length >= 2
        ? rep.grades.map((g) => Object.assign({ elem: '', num: '', graduado: '', hora: '' }, g || {}))
        : base.grades;
      out.patio = Array.isArray(rep.patio) && rep.patio.length >= 2
        ? rep.patio.map((p) => Object.assign({ elem: '', num: '', h1: '', h2: '', h3: '' }, p || {}))
        : base.patio;
      const ce = rep.casasExternas || {};
      out.casasExternas = {
        saida: Object.assign({}, base.casasExternas.saida, ce.saida || {}),
        aberto: Object.assign({}, base.casasExternas.aberto, ce.aberto || {})
      };
      out.alimentacao = Object.assign({}, base.alimentacao, rep.alimentacao || {});
    } else {
      const ce = rep.casasExternas || {};
      out.casasExternas = {
        saida: Array.isArray(ce.saida) && ce.saida.length === 3
          ? ce.saida.map((x, idx) => Object.assign({}, base.casasExternas.saida[idx], x || {}))
          : base.casasExternas.saida,
        aberto: Array.isArray(ce.aberto) && ce.aberto.length === 3
          ? ce.aberto.map((x, idx) => Object.assign({}, base.casasExternas.aberto[idx], x || {}))
          : base.casasExternas.aberto
      };
      out.rotacoes = Array.isArray(rep.rotacoes) && rep.rotacoes.length >= 4
        ? rep.rotacoes.map((row, idx) => {
            const bRow = base.rotacoes[idx] || { posto: '', c0: { hora: '', elem: '' }, c1: { hora: '', elem: '' }, c2: { hora: '', elem: '' }, c3: { hora: '', elem: '' } };
            return {
              posto: row && row.posto !== undefined ? row.posto : bRow.posto,
              c0: Object.assign({}, bRow.c0, (row && row.c0) || {}),
              c1: Object.assign({}, bRow.c1, (row && row.c1) || {}),
              c2: Object.assign({}, bRow.c2, (row && row.c2) || {}),
              c3: Object.assign({}, bRow.c3, (row && row.c3) || {})
            };
          })
        : base.rotacoes;
    }
    return out;
  }

  function ensureDayScaleShape(scale, dateISO) {
    const base = createEmptyDayScale(dateISO || (scale && scale.dateISO) || '');
    if (!scale || typeof scale !== 'object') return base;
    const out = Object.assign({}, base, scale);
    out.chefia = Object.assign({}, base.chefia, scale.chefia || {});
    out.t0 = Object.assign({}, base.t0, scale.t0 || {});
    out.t3 = Object.assign({}, base.t3, scale.t3 || {});
    const sd = scale.diurno || {};
    out.diurno = Object.assign({}, base.diurno, sd);
    out.diurno.brigadas = {
      man: (sd.brigadas && sd.brigadas.man) || '',
      polis: (sd.brigadas && sd.brigadas.polis) || ''
    };
    out.diurno.visitas = Object.assign({}, base.diurno.visitas, sd.visitas || {});
    out.diurno.rendicoes = Object.assign({}, base.diurno.rendicoes, sd.rendicoes || {});
    out.diurno.diligenciasSlots = Object.assign({}, base.diurno.diligenciasSlots, sd.diligenciasSlots || {});
    const ensureChamadaSection = (raw, fallback) => {
      const merged = Object.assign({}, fallback, raw || {});
      merged.graduado = String((raw && raw.graduado) || '');
      merged.overrides = (raw && raw.overrides && typeof raw.overrides === 'object' && !Array.isArray(raw.overrides))
        ? Object.assign({}, raw.overrides)
        : {};
      merged.extraRows = Array.isArray(raw && raw.extraRows)
        ? raw.extraRows.map((r) => ({
            elementId: String((r && r.elementId) || ''),
            label: String((r && r.label) || ''),
            name: String((r && r.name) || ''),
            turnos: String((r && r.turnos) || '')
          }))
        : [];
      return merged;
    };

    const sc = scale.chamada || {};
    out.chamada = {
      T0: ensureChamadaSection(sc.T0, base.chamada.T0),
      DIURNO: ensureChamadaSection(sc.DIURNO, base.chamada.DIURNO),
      T3: ensureChamadaSection(sc.T3, base.chamada.T3)
    };
    const sr = scale.relatorios || {};
    out.relatorios = {
      T0: ensureReportShape(sr.T0, 'T0'),
      T1T2: ensureReportShape(sr.T1T2, 'T1T2'),
      T3: ensureReportShape(sr.T3, 'T3')
    };
    out.scaleEdited = Boolean(scale.scaleEdited);
    out.isBlankDraft = Boolean(scale.isBlankDraft);
    out.savedOnDrive = Boolean(scale.savedOnDrive);
    out.officialized = Boolean(scale.officialized);
    out.autoFilled = Boolean(scale.autoFilled);
    out.dirty = Boolean(scale.dirty);
    return out;
  }

  function getScaleNumValue(el) {
    const raw = String((el && el.scaleNum) || '').trim();
    const n = parseInt(raw.replace(/\D+/g, ''), 10);
    if (Number.isFinite(n)) return n;
    if (/^[A-Za-z]+$/.test(raw)) return -1;
    return 9999;
  }

  function getDisplayLabel(el) {
    if (!el) return '';
    const sn = String(el.scaleNum || '').trim();
    if (sn) return sn;
    return String(el.scaleName || el.name || '').trim();
  }

  function getShortName(el) {
    if (!el) return '';
    const sn = String(el.scaleName || '').trim();
    if (sn) return sn;
    return global.HorasEPTurnosReader && global.HorasEPTurnosReader.getFirstAndLastName
      ? global.HorasEPTurnosReader.getFirstAndLastName(el.name || '')
      : String(el.name || '').trim();
  }

  function getFirstLastName(el) {
    if (!el) return '';
    const full = String(el.name || '').trim();
    if (full) {
      return global.HorasEPTurnosReader && global.HorasEPTurnosReader.getFirstAndLastName
        ? global.HorasEPTurnosReader.getFirstAndLastName(full)
        : full;
    }
    return getShortName(el);
  }

  function getProfile(profiles, elId) {
    const p = (profiles && profiles[String(elId)]) || {};
    return {
      mainRole: p.mainRole || 'Guarda (Geral)',
      restricted: Array.isArray(p.restricted) ? p.restricted : []
    };
  }

  const TEMP_ROLE_TO_MAIN_ROLE = {
    graduado: 'Graduado de Serviço',
    chefe_ala: 'Chefe de Ala',
    chefe: 'Chefia',
    adjunto: 'Chefia/Adjunto',
    elemento: 'Guarda (Geral)'
  };

  function getActiveRoleOverrideForDate(turnosState, elId, dateISO) {
    const list = (turnosState && Array.isArray(turnosState.roleOverrides)) ? turnosState.roleOverrides : [];
    const idNum = Number(elId);
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i];
      if (!r || Number(r.elementId) !== idNum) continue;
      if (r.startDate && r.endDate && dateISO >= r.startDate && dateISO <= r.endDate) {
        return r;
      }
    }
    return null;
  }

  function isNonPostRole(role) {
    return NON_POST_ROLES.has(role);
  }

  function isPostEligible(info) {
    return Boolean(info && !NON_POST_ROLES.has(info.mainRole) && info.mainRole !== 'Impedido');
  }

  function isRestrictedForPost(info, postGroup, ignoreRestrictions) {
    if (ignoreRestrictions || !info || !postGroup) return false;
    const list = Array.isArray(info.restricted) ? info.restricted : [];
    if (list.includes(postGroup)) return true;
    if (
      (postGroup === 'Zona Prisional 1º Piso' || postGroup === 'Zona Prisional 2º Piso') &&
      list.includes('Zona Prisional')
    ) {
      return true;
    }
    return false;
  }

  function isWeekendDate(dateISO) {
    const d = global.HorasEPTurnosReader.parseDateISO(dateISO);
    const dow = d.getDay();
    return dow === 0 || dow === 6;
  }

  function getWeekdayName(dateISO, shortForm) {
    const d = global.HorasEPTurnosReader.parseDateISO(dateISO);
    return shortForm ? WEEKDAY_NAMES_SHORT[d.getDay()] : WEEKDAY_NAMES_FULL[d.getDay()];
  }

  function getDayTypeInfo(dateISO) {
    const weekend = isWeekendDate(dateISO);
    const holidayName = global.HorasEPTurnosReader.getHolidayName
      ? (global.HorasEPTurnosReader.getHolidayName(dateISO) || '')
      : '';
    const kind = holidayName ? 'holiday' : (weekend ? 'weekend' : 'weekday');
    return {
      kind,
      isWeekend: weekend,
      isHoliday: Boolean(holidayName),
      holidayName,
      weekday: getWeekdayName(dateISO, false),
      weekdayShort: getWeekdayName(dateISO, true)
    };
  }

  function countCoincidencesPrior(turnosStateOrReader, elementIds, blockKey, dateISO) {
    if (!Array.isArray(elementIds) || elementIds.length < 2) return 0;
    const reader = (turnosStateOrReader && typeof turnosStateOrReader.getDayItemsForElement === 'function')
      ? turnosStateOrReader
      : global.HorasEPTurnosReader.createTurnosReader(turnosStateOrReader);

    const hasBlock = (codes) => {
      if (blockKey === 'T0') return codes.includes('T0');
      if (blockKey === 'T3') return codes.includes('T3');
      if (blockKey === 'DIURNO') {
        return codes.includes('T1') || codes.includes('T2') || codes.includes('DIURNO') || codes.includes('DIA');
      }
      return false;
    };

    let count = 0;
    for (let offset = 1; offset <= 90; offset++) {
      const prevISO = global.HorasEPTurnosReader.addDaysISO(dateISO, -offset);
      let allPresent = true;
      for (let j = 0; j < elementIds.length; j++) {
        const items = reader.getDayItemsForElement(Number(elementIds[j]), prevISO) || [];
        const codes = items.map((it) => String(it.code || '').toUpperCase());
        if (!hasBlock(codes)) {
          allPresent = false;
          break;
        }
      }
      if (allPresent) count++;
    }
    return count;
  }

  function buildPostHistory(allDays, dateISO, elementInfoMap) {
    const stats = {};
    if (!allDays || typeof allDays !== 'object' || !dateISO) {
      return {
        get() { return { count: 0, lastDate: '' }; }
      };
    }

    const labelToId = new Map();
    Object.values(elementInfoMap || {}).forEach((info) => {
      if (info.label) labelToId.set(info.label, info.id);
      if (info.shortName && !labelToId.has(info.shortName)) {
        labelToId.set(info.shortName, info.id);
      }
    });

    const minISO = global.HorasEPTurnosReader.addDaysISO(dateISO, -90);
    const dates = Object.keys(allDays)
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= minISO && d < dateISO)
      .sort();

    const recordDay = (postKey, dayDate, rawLabels) => {
      const seen = new Set();
      rawLabels.forEach((raw) => {
        const str = String(raw || '').trim();
        if (!str) return;
        const elKey = labelToId.get(str) || str;
        if (seen.has(elKey)) return;
        seen.add(elKey);
        if (!stats[postKey]) stats[postKey] = new Map();
        const map = stats[postKey];
        const cur = map.get(elKey) || { count: 0, lastDate: '' };
        cur.count += 1;
        cur.lastDate = dayDate;
        map.set(elKey, cur);
      });
    };

    dates.forEach((d) => {
      const day = allDays[d];
      if (!day || typeof day !== 'object' || day.isBlankDraft) return;

      const t0 = day.t0 || {};
      recordDay('t0.cctv', d, [t0.cctv_1]);
      recordDay('t0.zp', d, [t0.piso1_1, t0.piso1_2, t0.piso2_1, t0.piso2_2]);
      recordDay('t0.portaria', d, [t0.portaria_1, t0.portaria_2]);
      recordDay('t0.posto2', d, [t0.posto2_1, t0.posto2_2]);
      recordDay('t0.torre', d, [t0.torre_1]);

      const di = day.diurno || {};
      const dv = di.visitas || {};
      const db = di.brigadas || {};
      recordDay('diurno.motorista', d, [di.motoristaDia]);
      recordDay('diurno.brigada_polis', d, [db.polis]);
      recordDay('diurno.brigada_man', d, [db.man]);
      recordDay('diurno.cctv', d, [di.cctv_1, di.cctv_2]);
      recordDay('diurno.portaria', d, [di.portaria_1, di.portaria_2, di.portaria_3]);
      recordDay('diurno.posto2', d, [di.posto2_1, di.posto2_2]);
      recordDay('diurno.posto3', d, [di.posto3_1, di.posto3_2]);
      recordDay('diurno.piso1', d, [di.piso1_1, di.piso1_2]);
      recordDay('diurno.piso2', d, [di.piso2_1, di.piso2_2]);
      recordDay('diurno.zp', d, [di.piso1_1, di.piso1_2, di.piso2_1, di.piso2_2]);
      recordDay('diurno.patio', d, [di.patio_1, di.patio_2, di.patio_3]);
      recordDay('diurno.parl', d, [dv.parl_m1, dv.parl_m2, dv.parl_t1, dv.parl_t2]);
      recordDay('diurno.acesso', d, [dv.acesso_m1, dv.acesso_m2, dv.acesso_t1, dv.acesso_t2]);
      recordDay('diurno.sacos', d, [dv.sacos_m, dv.sacos_t]);
      recordDay('diurno.torre', d, [di.torre_t1, di.torre_t2]);

      const t3 = day.t3 || {};
      recordDay('t3.cctv', d, [t3.cctv_1]);
      recordDay('t3.zp', d, [t3.piso1_1, t3.piso1_2, t3.piso2_1, t3.piso2_2]);
      recordDay('t3.portaria', d, [t3.portaria_1, t3.portaria_2]);
      recordDay('t3.posto2', d, [t3.posto2_1, t3.posto2_2]);
      recordDay('t3.torre', d, [t3.torre_1]);
    });

    return {
      get(postKey, info) {
        const map = stats[postKey];
        if (!map || !info) return { count: 0, lastDate: '' };
        return map.get(info.id) || map.get(info.label) || { count: 0, lastDate: '' };
      }
    };
  }

  function makeShiftRotator(pool, history, reader, blockKey, dateISO, ignoreRestrictions) {
    const canonical = [...pool].sort(
      (a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT')
    );
    const ids = canonical.map((i) => i.id);
    const baseOffset = canonical.length >= 2
      ? countCoincidencesPrior(reader, ids, blockKey, dateISO)
      : 0;
    const posMap = new Map();
    const len = canonical.length || 1;
    canonical.forEach((info, idx) => {
      posMap.set(info.id, ((idx - (baseOffset % len)) + len) % len);
    });

    const prevDateISO = dateISO ? global.HorasEPTurnosReader.addDaysISO(dateISO, -1) : '';

    const compare = (rotKey, a, b) => {
      const ha = history.get(rotKey, a);
      const hb = history.get(rotKey, b);
      // 1) Evitar colocar o mesmo elemento no mesmo posto em dias seguidos
      const aYesterday = (prevDateISO && ha.lastDate === prevDateISO) ? 1 : 0;
      const bYesterday = (prevDateISO && hb.lastDate === prevDateISO) ? 1 : 0;
      if (aYesterday !== bYesterday) return aYesterday - bYesterday;
      // 2) Equilíbrio justo: quem fez menos vezes este posto nos últimos 90 dias tem prioridade
      if (ha.count !== hb.count) return ha.count - hb.count;
      // 3) Quem não faz este posto há mais tempo tem prioridade
      if (ha.lastDate !== hb.lastDate) return ha.lastDate < hb.lastDate ? -1 : 1;
      // 4) Desempate rotativo determinístico
      const pa = posMap.has(a.id) ? posMap.get(a.id) : 9999;
      const pb = posMap.has(b.id) ? posMap.get(b.id) : 9999;
      if (pa !== pb) return pa - pb;
      return a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT');
    };

    const pick = (candidatePool, usedSet, postGroup, rotKey, predicate) => {
      const eligible = candidatePool.filter(
        (info) =>
          !usedSet.has(info.id) &&
          !isRestrictedForPost(info, postGroup, ignoreRestrictions) &&
          (!predicate || predicate(info))
      );
      if (eligible.length === 0) return null;
      eligible.sort((a, b) => compare(rotKey, a, b));
      const chosen = eligible[0];
      usedSet.add(chosen.id);
      return chosen;
    };

    return { canonical, baseOffset, posMap, prevDateISO, compare, pick };
  }

  function assignFemininasRotated(femPool, activeSlots, preferredKeys, usedSet, rotator, history, ignoreRestrictions) {
    const fems = femPool
      .filter((i) => !usedSet.has(i.id) && i.mainRole === 'Feminina')
      .sort((a, b) => {
        const ra = (!ignoreRestrictions &&
          isRestrictedForPost(a, 'Zona Prisional 1º Piso', false) &&
          isRestrictedForPost(a, 'Zona Prisional 2º Piso', false)) ? 0 : 1;
        const rb = (!ignoreRestrictions &&
          isRestrictedForPost(b, 'Zona Prisional 1º Piso', false) &&
          isRestrictedForPost(b, 'Zona Prisional 2º Piso', false)) ? 0 : 1;
        if (ra !== rb) return ra - rb;
        const pa = rotator.posMap.has(a.id) ? rotator.posMap.get(a.id) : 9999;
        const pb = rotator.posMap.has(b.id) ? rotator.posMap.get(b.id) : 9999;
        return pa - pb || a.scaleNum - b.scaleNum;
      });

    fems.forEach((fem, femIdx) => {
      const openSlots = activeSlots.filter(
        (slot) =>
          !slot.assigned &&
          preferredKeys.includes(slot.key) &&
          !isRestrictedForPost(fem, slot.postGroup, ignoreRestrictions)
      );
      if (openSlots.length === 0) return;

      const sLen = openSlots.length;
      const offset = (rotator.baseOffset + femIdx) % sLen;
      const ranked = openSlots.map((slot, idx) => ({
        slot,
        stat: history.get(slot.rotKey, fem),
        tie: ((idx - offset) + sLen) % sLen
      }));
      ranked.sort((a, b) => {
        const aYest = (rotator.prevDateISO && a.stat.lastDate === rotator.prevDateISO) ? 1 : 0;
        const bYest = (rotator.prevDateISO && b.stat.lastDate === rotator.prevDateISO) ? 1 : 0;
        if (aYest !== bYest) return aYest - bYest;
        if (a.stat.count !== b.stat.count) return a.stat.count - b.stat.count;
        if (a.stat.lastDate !== b.stat.lastDate) return a.stat.lastDate < b.stat.lastDate ? -1 : 1;
        return a.tie - b.tie;
      });

      const targetSlot = ranked[0].slot;
      targetSlot.assigned = fem;
      usedSet.add(fem.id);
    });
  }

  function resolveEmptyRestrictedSlots(activeSlots, pool, usedSet, ignoreRestrictions) {
    const emptySlots = activeSlots.filter((s) => !s.assigned);
    if (emptySlots.length === 0) return;

    const indexMap = new Map(activeSlots.map((s, idx) => [s, idx]));

    emptySlots.forEach((emptySlot) => {
      const unused = pool.filter((i) => !usedSet.has(i.id));
      if (unused.length === 0) return;

      const direct = unused.find((i) => !isRestrictedForPost(i, emptySlot.postGroup, ignoreRestrictions));
      if (direct) {
        emptySlot.assigned = direct;
        usedSet.add(direct.id);
        return;
      }

      const candidatesS2 = [...activeSlots]
        .filter((s) => s.assigned && s !== emptySlot)
        .sort((a, b) => {
          const la = a.locked ? 1 : 0;
          const lb = b.locked ? 1 : 0;
          if (la !== lb) return la - lb;
          if (String(emptySlot.postGroup || '').startsWith('Zona Prisional')) {
            const fa = a.assigned.mainRole === 'Feminina' ? 1 : 0;
            const fb = b.assigned.mainRole === 'Feminina' ? 1 : 0;
            if (fa !== fb) return fa - fb;
          }
          return (indexMap.get(b) || 0) - (indexMap.get(a) || 0);
        });

      for (let uIdx = 0; uIdx < unused.length; uIdx++) {
        const u = unused[uIdx];
        for (let sIdx = 0; sIdx < candidatesS2.length; sIdx++) {
          const s2 = candidatesS2[sIdx];
          const cur = s2.assigned;
          const uOkInS2 = !isRestrictedForPost(u, s2.postGroup, ignoreRestrictions);
          const curOkInEmpty = !isRestrictedForPost(cur, emptySlot.postGroup, ignoreRestrictions);
          if (uOkInS2 && curOkInEmpty) {
            emptySlot.assigned = cur;
            s2.assigned = u;
            usedSet.add(u.id);
            return;
          }
        }
      }
    });
  }

  function ensureTwoInDiurnoZP(zpSlots, donorSlotsLowestFirst, pool, usedSet) {
    const zpIds = new Set(zpSlots.filter((s) => s.assigned).map((s) => s.assigned.id));

    zpSlots.forEach((zSlot) => {
      if (zSlot.assigned) return;

      const freeCandidate = pool.find(
        (i) => !usedSet.has(i.id) && !zpIds.has(i.id) && !isRestrictedForPost(i, zSlot.postGroup, false)
      );
      if (freeCandidate) {
        zSlot.assigned = freeCandidate;
        usedSet.add(freeCandidate.id);
        zpIds.add(freeCandidate.id);
        return;
      }

      const donors = [...donorSlotsLowestFirst]
        .filter((d) => d && d.assigned && !zpIds.has(d.assigned.id) && !isRestrictedForPost(d.assigned, zSlot.postGroup, false))
        .sort((a, b) => {
          const la = a.locked ? 1 : 0;
          const lb = b.locked ? 1 : 0;
          if (la !== lb) return la - lb;
          return donorSlotsLowestFirst.indexOf(a) - donorSlotsLowestFirst.indexOf(b);
        });

      if (donors.length > 0) {
        const donor = donors[0];
        const moved = donor.assigned;
        zSlot.assigned = moved;
        zpIds.add(moved.id);
        donor.assigned = null;

        const replacement = pool.find(
          (i) => !usedSet.has(i.id) && !isRestrictedForPost(i, donor.postGroup, false)
        );
        if (replacement) {
          donor.assigned = replacement;
          usedSet.add(replacement.id);
        }
      }
    });
  }

  function getScaleSlotsSnapshot(scale) {
    const s = ensureDayScaleShape(scale, (scale && scale.dateISO) || '');
    return JSON.stringify(
      {
        chefia: s.chefia,
        t0: s.t0,
        t3: s.t3,
        diurno: {
          chefeAla_1: s.diurno.chefeAla_1,
          chefeAla_2: s.diurno.chefeAla_2,
          piso1_1: s.diurno.piso1_1,
          piso1_2: s.diurno.piso1_2,
          piso2_1: s.diurno.piso2_1,
          piso2_2: s.diurno.piso2_2,
          patio_1: s.diurno.patio_1,
          patio_2: s.diurno.patio_2,
          patio_3: s.diurno.patio_3,
          cctv_1: s.diurno.cctv_1,
          cctv_2: s.diurno.cctv_2,
          posto2_1: s.diurno.posto2_1,
          posto2_2: s.diurno.posto2_2,
          posto3_1: s.diurno.posto3_1,
          posto3_2: s.diurno.posto3_2,
          portaria_1: s.diurno.portaria_1,
          portaria_2: s.diurno.portaria_2,
          portaria_3: s.diurno.portaria_3,
          torre_t1: s.diurno.torre_t1,
          torre_t2: s.diurno.torre_t2,
          motoristaDia: s.diurno.motoristaDia,
          brigadas: s.diurno.brigadas,
          visitas: s.diurno.visitas,
          rendicoes: s.diurno.rendicoes,
          diligenciasSlots: s.diurno.diligenciasSlots
        }
      },
      (_, v) => (typeof v === 'string' ? v.trim() : v)
    );
  }

  function hasScaleChanges(scaleA, scaleB) {
    return getScaleSlotsSnapshot(scaleA) !== getScaleSlotsSnapshot(scaleB);
  }

  function pickDailyRotatedSummaryRole(list, roleName, dateISO) {
    const candidates = (list || [])
      .filter((i) => i && !NON_POST_ROLES.has(i.mainRole) && i.mainRole === roleName)
      .sort((a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT'));
    if (candidates.length === 0) return new Set();
    if (candidates.length === 1) return new Set([candidates[0].id]);
    const parts = String(dateISO || '').split('-').map(Number);
    const dayIndex = (parts.length === 3 && parts.every(Number.isFinite))
      ? Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000)
      : 0;
    const idx = ((dayIndex % candidates.length) + candidates.length) % candidates.length;
    return new Set([candidates[idx].id]);
  }

  function splitGuardsForSummary(list, dateISO) {
    const escala = [];
    const mot = [];
    const port = [];
    const displacedMot = [];
    const displacedPort = [];

    const chosenMotIdSet = pickDailyRotatedSummaryRole(list, 'Motorista', dateISO);
    const chosenPortIdSet = pickDailyRotatedSummaryRole(list, 'Portaria', dateISO);

    list.forEach((info) => {
      if (NON_POST_ROLES.has(info.mainRole)) return;
      if (info.mainRole === 'Motorista') {
        if (chosenMotIdSet.has(info.id)) {
          mot.push(info);
        } else {
          displacedMot.push(info);
        }
      } else if (info.mainRole === 'Portaria') {
        if (chosenPortIdSet.has(info.id)) {
          port.push(info);
        } else {
          displacedPort.push(info);
        }
      } else {
        escala.push(info);
      }
    });

    displacedMot.forEach((d) => escala.push(d));
    displacedPort.forEach((d) => escala.push(d));
    return { escala, mot, port };
  }

  function pickRotatedPortaria(portList, reader, blockKey, dateISO, history) {
    if (!portList || portList.length === 0) return { chosen: null, extras: [] };
    const sorted = [...portList].sort(
      (a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT')
    );
    if (sorted.length === 1) {
      return { chosen: sorted[0], extras: [] };
    }
    const postKey = blockKey === 'T0' ? 't0.portaria' : (blockKey === 'T3' ? 't3.portaria' : 'diurno.portaria');
    const ids = sorted.map((p) => p.id);
    const rotCount = countCoincidencesPrior(reader, ids, blockKey, dateISO);
    const len = sorted.length;
    const posMap = new Map();
    sorted.forEach((p, i) => posMap.set(p.id, ((i - (rotCount % len)) + len) % len));

    const ranked = [...sorted].sort((a, b) => {
      if (history) {
        const ha = history.get(postKey, a);
        const hb = history.get(postKey, b);
        if (ha.count !== hb.count) return ha.count - hb.count;
        if (ha.lastDate !== hb.lastDate) return ha.lastDate < hb.lastDate ? -1 : 1;
      }
      return posMap.get(a.id) - posMap.get(b.id);
    });

    return { chosen: ranked[0], extras: ranked.slice(1) };
  }

  function analyzeDayFromTurnos(turnosState, dateISO, profiles, allDays) {
    const reader = global.HorasEPTurnosReader.createTurnosReader(turnosState);
    const elements = Array.isArray(turnosState && turnosState.elements) ? turnosState.elements : [];

    const byShift = {
      T0: [], T1: [], T2: [], T3: [], DIURNO: [],
      FOLGAS: [], FALTAS: [], FERIAS: [], OUTROS: []
    };

    const elementInfoMap = {};
    const swaps = { t0: [], diurno: [], t3: [] };
    const swapDetails = { t0: [], diurno: [], t3: [] };
    const seenSwaps = new Set();

    const addSwapDetail = (blockKey, shiftCode, ownerEl, doerEl) => {
      if (!ownerEl || !doerEl) return;
      const ownerId = Number(ownerEl.id);
      const doerId = Number(doerEl.id);
      if (!Number.isFinite(ownerId) || !Number.isFinite(doerId) || ownerId === doerId) return;
      const key = `${blockKey}|${shiftCode}|${ownerId}|${doerId}`;
      if (seenSwaps.has(key)) return;
      seenSwaps.add(key);

      const ownerLabel = getDisplayLabel(ownerEl);
      const ownerName = getShortName(ownerEl);
      const ownerFirstLast = getFirstLastName(ownerEl);
      const doerLabel = getDisplayLabel(doerEl);
      const doerName = getShortName(doerEl);
      const doerFirstLast = getFirstLastName(doerEl);
      const dn = shiftCode === 'T0' ? 'N' : (shiftCode === 'T3' ? 'D/N' : 'D');
      const detail = {
        shiftCode, ownerLabel, ownerName, ownerFirstLast, doerLabel, doerName, doerFirstLast, dn,
        text: `${ownerLabel} ↔ ${doerLabel}`
      };
      swapDetails[blockKey].push(detail);
      swaps[blockKey].push(detail.text);
    };

    const shiftCodeToBlock = (c) => {
      if (c === 'T0') return 't0';
      if (c === 'T1' || c === 'T2' || c === 'DIURNO' || c === 'DIA') return 'diurno';
      if (c === 'T3') return 't3';
      return null;
    };

    elements.forEach((el) => {
      const items = reader.getDayItemsForElement(el.id, dateISO) || [];
      const codes = items.map((it) => String(it.code || '').toUpperCase());
      const prof = getProfile(profiles, el.id);
      const roleOv = getActiveRoleOverrideForDate(turnosState, el.id, dateISO);
      const effectiveMainRole = (roleOv && TEMP_ROLE_TO_MAIN_ROLE[roleOv.role])
        ? TEMP_ROLE_TO_MAIN_ROLE[roleOv.role]
        : prof.mainRole;
      const absenceCode = codes.find((c) => ['O', 'GF', 'GT', 'DC', 'O +SE', 'F', 'A', 'AS', 'PAT'].includes(c)) || '';
      const hasSwapFolga = items.some((it) => it && it.swapFolga);

      const info = {
        id: String(el.id),
        el,
        scaleNum: getScaleNumValue(el),
        label: getDisplayLabel(el),
        shortName: getShortName(el),
        codes,
        items,
        mainRole: effectiveMainRole,
        isTempRole: Boolean(roleOv),
        tempRoleNote: roleOv ? String(roleOv.note || '').trim() : '',
        restricted: prof.restricted,
        hasT0: codes.includes('T0'),
        hasT1: codes.includes('T1'),
        hasT2: codes.includes('T2'),
        hasT3: codes.includes('T3'),
        hasDiurno: codes.includes('DIURNO') || codes.includes('DIA'),
        badge: hasSwapFolga ? 'Tr.' : (absenceCode === 'O' ? '' : absenceCode)
      };
      elementInfoMap[info.id] = info;

      if (info.hasT0) byShift.T0.push(info);
      if (info.hasT1) byShift.T1.push(info);
      if (info.hasT2) byShift.T2.push(info);
      if (info.hasT3) byShift.T3.push(info);
      if (info.hasDiurno) byShift.DIURNO.push(info);

      const isWorking = info.hasT0 || info.hasT1 || info.hasT2 || info.hasT3 || info.hasDiurno;
      if (!isWorking) {
        if (codes.some((c) => c === 'O' || c === 'GF' || c === 'GT' || c === 'DC' || c === 'O +SE')) {
          byShift.FOLGAS.push(info);
        } else if (codes.includes('F')) {
          byShift.FERIAS.push(info);
        } else if (codes.some((c) => c === 'A' || c === 'AS' || c === 'PAT')) {
          byShift.FALTAS.push(info);
        }
      }

      items.forEach((it) => {
        if (!it) return;
        const c = String(it.code || '').toUpperCase();
        if (it.swapped && it.ownerEl && Number(it.ownerEl.id) !== Number(el.id)) {
          const bk = shiftCodeToBlock(c);
          if (bk) addSwapDetail(bk, c, it.ownerEl, it.doerEl || el);
        } else if (it.swapFolga && it.doerEl && Number(it.doerEl.id) !== Number(el.id)) {
          String(it.swappedShiftCode || '').toUpperCase().split('+').forEach((rawSc) => {
            const sc = rawSc.trim();
            const bk = shiftCodeToBlock(sc);
            if (bk) addSwapDetail(bk, sc, it.ownerEl || el, it.doerEl);
          });
        } else if (it.swapWith) {
          const bk = shiftCodeToBlock(c);
          if (bk) {
            const txt = `${info.label} ↔ ${it.swapWith}`;
            swaps[bk].push(txt);
            swapDetails[bk].push({
              shiftCode: c, ownerLabel: info.label, ownerName: info.shortName,
              ownerFirstLast: getFirstLastName(el),
              doerLabel: String(it.swapWith), doerName: '', doerFirstLast: '',
              dn: c === 'T0' ? 'N' : (c === 'T3' ? 'D/N' : 'D'), text: txt
            });
          }
        }
      });
    });

    const sortByScale = (a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT');
    Object.keys(byShift).forEach((k) => byShift[k].sort(sortByScale));

    const diurnoMap = new Map();
    [...byShift.T1, ...byShift.T2, ...byShift.DIURNO].forEach((info) => {
      diurnoMap.set(info.id, info);
    });
    const diurnoAll = Array.from(diurnoMap.values()).sort(sortByScale);

    const history = buildPostHistory(allDays, dateISO, elementInfoMap);
    const eligiblePort = (arr, ignoreRestrictions) =>
      arr.filter(
        (i) =>
          i.mainRole === 'Portaria' &&
          isPostEligible(i) &&
          (ignoreRestrictions || !isRestrictedForPost(i, 'Portaria', false))
      );
    const t0PortRot = pickRotatedPortaria(eligiblePort(byShift.T0, true), reader, 'T0', dateISO, history);
    const diurnoPortRot = pickRotatedPortaria(eligiblePort(diurnoAll, false), reader, 'DIURNO', dateISO, history);
    const t3PortRot = pickRotatedPortaria(eligiblePort(byShift.T3, true), reader, 'T3', dateISO, history);

    const hrPool = byShift.DIURNO.filter((i) => !NON_POST_ROLES.has(i.mainRole));
    const shiftSummary = {
      t0: splitGuardsForSummary(byShift.T0, dateISO),
      t1: splitGuardsForSummary(byShift.T1, dateISO),
      t2: splitGuardsForSummary(byShift.T2, dateISO),
      t3: splitGuardsForSummary(byShift.T3, dateISO),
      hr: {
        masc: hrPool.filter((i) => !['Feminina', 'Impedido', 'Chefe de Ala', 'Motorista'].includes(i.mainRole)),
        fem: hrPool.filter((i) => i.mainRole === 'Feminina'),
        impedidos: diurnoAll.filter((i) => (i.mainRole === 'Impedido' && i.hasDiurno) || i.mainRole === 'Escalador'),
        chefeAla: (() => {
          const baseCa = diurnoAll.filter((i) => i.mainRole === 'Chefe de Ala');
          if (baseCa.length > 0) return baseCa;
          const sc = (allDays && allDays[dateISO] && allDays[dateISO].diurno) || {};
          const rawVals = [sc.chefeAla_1, sc.chefeAla_2].map((v) => String(v || '').trim()).filter(Boolean);
          return rawVals.map((v) => {
            const hit = Object.values(elementInfoMap).find((i) => i.label === v || i.shortName === v);
            return hit || { id: `ca:${v}`, label: v, shortName: v, mainRole: 'Chefe de Ala' };
          });
        })(),
        motorista: diurnoAll.filter((i) => i.mainRole === 'Motorista')
      }
    };

    const dayInfo = getDayTypeInfo(dateISO);

    return {
      dateISO, dayInfo,
      isWeekend: dayInfo.isWeekend,
      isHoliday: dayInfo.isHoliday,
      holidayName: dayInfo.holidayName,
      byShift, diurnoAll, elementInfoMap,
      swaps, swapDetails, shiftSummary,
      portariaRotation: { t0: t0PortRot, diurno: diurnoPortRot, t3: t3PortRot }
    };
  }

  function syncReportFromScale(report, shiftKey, scale, analysis, forceOverwrite) {
    const rep = ensureReportShape(report, shiftKey);
    const setIf = (cur, val) => (forceOverwrite || !String(cur || '').trim()) ? (val || '') : cur;

    if (shiftKey === 'T0') {
      const s = scale.t0 || {};
      const rawT0 = [s.piso1_1, s.piso2_1, s.cctv_1, s.portaria_1, s.posto2_1, s.portaria_2, s.torre_1]
        .map((v) => String(v || '').trim()).filter(Boolean);
      const t0Elems = [];
      rawT0.forEach((el) => { if (!t0Elems.includes(el)) t0Elems.push(el); });

      if (t0Elems.length > 0) {
        const order0700 = [2, 3, 0, 1];
        const orderOther = [3, 0, 1, 2];
        const active0700 = order0700.slice(0, Math.min(t0Elems.length, 4));
        const activeOther = orderOther.slice(0, Math.min(t0Elems.length, 4));

        const assign0700 = new Map();
        for (let i = 0; i < active0700.length; i++) {
          const rowIdx = active0700[i];
          const el = t0Elems[i];
          assign0700.set(rowIdx, el);
          rep.rotacoes[rowIdx].c3.elem = setIf(rep.rotacoes[rowIdx].c3.elem, el);
        }

        const baseSeq = activeOther.map((rIdx) => assign0700.get(rIdx));
        const len = baseSeq.length;
        ['c2', 'c1', 'c0'].forEach((ck, stepIdx) => {
          const shift = stepIdx + 1;
          for (let i = 0; i < activeOther.length; i++) {
            const rowIdx = activeOther[i];
            rep.rotacoes[rowIdx][ck].elem = setIf(rep.rotacoes[rowIdx][ck].elem, baseSeq[(i + shift) % len]);
          }
        });
      }
    } else if (shiftKey === 'T3') {
      const d = scale.diurno || {};
      const t = scale.t3 || {};
      const rawT3 = [t.piso1_1, t.piso2_1, t.cctv_1, t.posto2_1, t.portaria_1, t.portaria_2, t.torre_1]
        .map((v) => String(v || '').trim()).filter(Boolean);
      const t3Elems = [];
      rawT3.forEach((el) => { if (!t3Elems.includes(el)) t3Elems.push(el); });

      if (t3Elems.length > 0) {
        const zpDiurno = [d.piso1_1, d.piso1_2, d.piso2_1, d.piso2_2].map((v) => String(v || '').trim()).filter(Boolean);
        const zpCarryover = t3Elems.find((el) => zpDiurno.includes(el));
        let zpEl = zpCarryover || t3Elems[0];
        const remaining = t3Elems.filter((el) => el !== zpEl);

        const c0 = { 0: '', 1: '', 2: zpEl, 3: '' };
        const c1 = { 0: '', 1: '', 2: zpEl, 3: '' };

        if (remaining.length >= 1) c0[3] = remaining[0];
        if (remaining.length >= 2) {
          c0[1] = remaining[1];
          c1[3] = remaining[1];
          c1[1] = remaining[0];
        } else if (remaining.length === 1) {
          c1[3] = remaining[0];
        }
        if (remaining.length >= 3) {
          c0[0] = remaining[2];
          c1[0] = remaining[2];
        }

        [0, 1, 2, 3].forEach((rIdx) => {
          rep.rotacoes[rIdx].c0.elem = setIf(rep.rotacoes[rIdx].c0.elem, c0[rIdx]);
          rep.rotacoes[rIdx].c1.elem = setIf(rep.rotacoes[rIdx].c1.elem, c1[rIdx]);
        });

        const order2100 = [3, 0, 1, 2];
        const active2100 = order2100.slice(0, Math.min(t3Elems.length, 4));
        const len = active2100.length;
        const baseSeq = t3Elems.slice(0, len);

        ['c2', 'c3'].forEach((ck, stepIdx) => {
          const shift = stepIdx + 1;
          for (let i = 0; i < len; i++) {
            rep.rotacoes[active2100[i]][ck].elem = setIf(rep.rotacoes[active2100[i]][ck].elem, baseSeq[(i + shift) % len]);
          }
        });
      }
    } else if (shiftKey === 'T1T2') {
      const d = scale.diurno || {};
      const findInfo = (lbl) => {
        const str = String(lbl || '').trim();
        if (!str) return null;
        return Object.values(analysis.elementInfoMap).find((i) => i.label === str || i.shortName === str) || null;
      };
      const zp = [d.piso1_1, d.piso2_1, d.piso1_2, d.piso2_2].filter(Boolean);
      const uniqueZp = [];
      zp.forEach((z) => { if (!uniqueZp.includes(z)) uniqueZp.push(z); });
      const pt = [d.patio_1, d.patio_2, d.patio_3].filter(Boolean);
      const uniquePt = [];
      pt.forEach((p) => { if (!uniquePt.includes(p)) uniquePt.push(p); });
      const gradStr = [scale.chefia.gradT1, scale.chefia.gradT2].filter(Boolean).join(' / ');

      for (let i = 0; i < 2; i++) {
        const zInfo = uniqueZp[i] ? findInfo(uniqueZp[i]) : null;
        const zNum = zInfo ? zInfo.label : (uniqueZp[i] || '');
        const zElem = zInfo ? getFirstLastName(zInfo.el) : '';
        rep.grades[i].num = forceOverwrite ? zNum : setIf(rep.grades[i].num, zNum);
        rep.grades[i].elem = forceOverwrite ? zElem : setIf(rep.grades[i].elem, zElem);
        rep.grades[i].graduado = forceOverwrite ? gradStr : setIf(rep.grades[i].graduado, gradStr);

        const pInfo = uniquePt[i] ? findInfo(uniquePt[i]) : null;
        const pNum = pInfo ? pInfo.label : (uniquePt[i] || '');
        const pElem = pInfo ? getFirstLastName(pInfo.el) : '';
        rep.patio[i].num = forceOverwrite ? pNum : setIf(rep.patio[i].num, pNum);
        rep.patio[i].elem = forceOverwrite ? pElem : setIf(rep.patio[i].elem, pElem);
      }
    }
    return rep;
  }

  function autoFillDayScale(turnosState, dateISO, profiles, existingScale, allDays) {
    const reader = global.HorasEPTurnosReader.createTurnosReader(turnosState);
    const analysis = analyzeDayFromTurnos(turnosState, dateISO, profiles, allDays);
    const history = buildPostHistory(allDays, dateISO, analysis.elementInfoMap);

    const scale = createEmptyDayScale(dateISO);
    if (existingScale) {
      const prev = ensureDayScaleShape(existingScale, dateISO);
      if (prev.observacoes) scale.observacoes = prev.observacoes;
      scale.chamada = prev.chamada;
      scale.relatorios = prev.relatorios;
      scale.diurno.diligencias = prev.diurno.diligencias || '';
      scale.diurno.outrosServicos = prev.diurno.outrosServicos || '';
    }

    const pickFirst = (pool, usedSet, postGroup, predicate) => {
      const idx = pool.findIndex(
        (info) =>
          !usedSet.has(info.id) &&
          (!postGroup || !info.restricted.includes(postGroup)) &&
          (!predicate || predicate(info))
      );
      if (idx === -1) return null;
      const chosen = pool[idx];
      usedSet.add(chosen.id);
      return chosen;
    };

    // ==================== 1. CHEFIA / ADJUNTO ====================
    const usedDiurno = new Set();
    if (!analysis.isWeekend) {
      const adjunto = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Chefia/Adjunto');
      if (adjunto) scale.chefia.adjunto = adjunto.shortName;
    }

    // ==================== 2. T0 (00:00 - 08:00) ====================
    const usedT0 = new Set();
    const gradT0 = pickFirst(analysis.byShift.T0, usedT0, null, (i) => i.mainRole === 'Graduado de Serviço');
    if (gradT0) scale.chefia.gradT0 = gradT0.shortName;

    const t0Pool = analysis.byShift.T0.filter((i) => !usedT0.has(i.id) && isPostEligible(i));
    const t0Rotator = makeShiftRotator(t0Pool, history, reader, 'T0', dateISO, true);
    const t0Template = [
      { key: 'cctv_1', postGroup: 'CCTV', rotKey: 't0.cctv' },
      { key: 'zp', postGroup: 'Zona Prisional', rotKey: 't0.zp' },
      { key: 'portaria_1', postGroup: 'Portaria', rotKey: 't0.portaria' },
      { key: 'posto2_1', postGroup: 'Posto 2', rotKey: 't0.posto2' },
      { key: 'portaria_2', postGroup: 'Portaria', rotKey: 't0.portaria' },
      { key: 'torre_1', postGroup: 'Torre', rotKey: 't0.torre' }
    ];
    const activeT0 = t0Template
      .slice(0, t0Pool.length)
      .map((s) => Object.assign({ assigned: null, locked: false }, s));

    const t0PortSlot = activeT0.find((s) => s.key === 'portaria_1');
    const t0PortChosen = analysis.portariaRotation.t0.chosen;
    if (t0PortSlot && t0PortChosen && t0Pool.some((i) => i.id === t0PortChosen.id) && !usedT0.has(t0PortChosen.id)) {
      t0PortSlot.assigned = t0PortChosen;
      t0PortSlot.locked = true;
      usedT0.add(t0PortChosen.id);
    }

    assignFemininasRotated(
      t0Pool, activeT0,
      ['cctv_1', 'portaria_1', 'posto2_1', 'portaria_2', 'torre_1'],
      usedT0, t0Rotator, history, true
    );

    activeT0.forEach((slot) => {
      if (!slot.assigned) {
        slot.assigned = t0Rotator.pick(t0Pool, usedT0, slot.postGroup, slot.rotKey);
      }
    });
    resolveEmptyRestrictedSlots(activeT0, t0Pool, usedT0, true);

    activeT0.forEach((slot) => {
      if (!slot.assigned) return;
      if (slot.key === 'zp') {
        scale.t0.piso1_1 = slot.assigned.label;
        scale.t0.piso2_1 = slot.assigned.label;
      } else {
        scale.t0[slot.key] = slot.assigned.label;
      }
    });

    // ==================== 3. BLOCO DIURNO (T1 + T2 + DIURNO) ====================
    const gradT1 = pickFirst(analysis.byShift.T1, usedDiurno, null, (i) => i.mainRole === 'Graduado de Serviço');
    if (gradT1) scale.chefia.gradT1 = gradT1.shortName;

    const gradT2 = pickFirst(analysis.byShift.T2, usedDiurno, null, (i) => i.mainRole === 'Graduado de Serviço');
    if (gradT2) scale.chefia.gradT2 = gradT2.shortName;

    const chefeAla = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Chefe de Ala');
    if (chefeAla) {
      scale.diurno.chefeAla_1 = chefeAla.label;
      const chefeAla2 = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Chefe de Ala');
      if (chefeAla2) scale.diurno.chefeAla_2 = chefeAla2.label;
    }

    const impPool = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && i.mainRole === 'Impedido');
    const impRotator = makeShiftRotator(impPool, history, reader, 'DIURNO', dateISO, false);
    const imp1 = impRotator.pick(impPool, usedDiurno, null, 'diurno.brigada_polis');
    if (imp1) scale.diurno.brigadas.polis = imp1.label;
    const imp2 = impRotator.pick(impPool, usedDiurno, null, 'diurno.brigada_man');
    if (imp2) scale.diurno.brigadas.man = imp2.label;

    const totalDiurnoCount = analysis.diurnoAll.length;
    let firstPisoEl = null;
    let secondPisoEl = null;

    const chooseZP = (pool, extraPortList, maxCount, rotator) => {
      const hasIncomingT3 = analysis.byShift.T3.some((i) => isPostEligible(i));
      const canP1 = (el) => !isRestrictedForPost(el, 'Zona Prisional 1º Piso', false);
      const canP2 = (el) => !isRestrictedForPost(el, 'Zona Prisional 2º Piso', false);
      const candidates = [];

      (extraPortList || []).forEach((el) => {
        if (!usedDiurno.has(el.id) && isPostEligible(el) && (canP1(el) || canP2(el))) {
          candidates.push({ info: el, priority: 1 });
        }
      });

      pool.forEach((el) => {
        if (usedDiurno.has(el.id) || !isPostEligible(el)) return;
        if (!canP1(el) && !canP2(el)) return;
        if (candidates.some((c) => c.info.id === el.id)) return;

        let prio = 5;
        if (el.hasT1 && el.hasT3) prio = 2;
        else if (el.hasT2) prio = 2;
        else if (el.hasDiurno) prio = 3;
        else if (el.hasT1 && !el.hasT3) prio = hasIncomingT3 ? 4 : 9;

        candidates.push({ info: el, priority: prio });
      });

      candidates.sort(
        (a, b) => a.priority - b.priority || rotator.compare('diurno.zp', a.info, b.info)
      );

      if (maxCount === 1) {
        const bothOk = candidates.find((c) => canP1(c.info) && canP2(c.info));
        const picked = bothOk ? bothOk.info : (candidates[0] ? candidates[0].info : null);
        if (!picked) return [];
        usedDiurno.add(picked.id);
        if (canP1(picked)) firstPisoEl = picked;
        else secondPisoEl = picked;
        return [picked];
      }

      let pair = null;
      for (let i = 0; i < candidates.length && !pair; i++) {
        for (let j = i + 1; j < candidates.length; j++) {
          const a = candidates[i].info;
          const b = candidates[j].info;
          if ((canP1(a) && canP2(b)) || (canP1(b) && canP2(a))) {
            pair = [a, b];
            break;
          }
        }
      }

      if (pair) {
        const [a, b] = pair;
        const abValid = canP1(a) && canP2(b);
        const baValid = canP1(b) && canP2(a);
        usedDiurno.add(a.id);
        usedDiurno.add(b.id);
        if (abValid && baValid) {
          const cmpScale = (a.scaleNum - b.scaleNum) || a.label.localeCompare(b.label, 'pt-PT');
          if (cmpScale <= 0) {
            firstPisoEl = a;
            secondPisoEl = b;
          } else {
            firstPisoEl = b;
            secondPisoEl = a;
          }
        } else if (abValid) {
          firstPisoEl = a;
          secondPisoEl = b;
        } else {
          firstPisoEl = b;
          secondPisoEl = a;
        }
        return [firstPisoEl, secondPisoEl];
      }

      const chosen = candidates.slice(0, maxCount).map((c) => c.info);
      chosen.forEach((el) => usedDiurno.add(el.id));
      if (chosen.length === 2) {
        const abValid = canP1(chosen[0]) && canP2(chosen[1]);
        const baValid = canP1(chosen[1]) && canP2(chosen[0]);
        if (abValid && baValid) {
          const cmpScale = (chosen[0].scaleNum - chosen[1].scaleNum) || chosen[0].label.localeCompare(chosen[1].label, 'pt-PT');
          if (cmpScale <= 0) {
            firstPisoEl = chosen[0];
            secondPisoEl = chosen[1];
          } else {
            firstPisoEl = chosen[1];
            secondPisoEl = chosen[0];
          }
        } else if (baValid) {
          firstPisoEl = chosen[1];
          secondPisoEl = chosen[0];
        } else {
          firstPisoEl = chosen[0];
          secondPisoEl = chosen[1];
        }
      } else if (chosen.length === 1) {
        if (canP1(chosen[0])) firstPisoEl = chosen[0];
        else secondPisoEl = chosen[0];
      }
      return chosen;
    };

    const diurnoPortChosen = analysis.portariaRotation.diurno.chosen;
    const extraPortariaForZP = analysis.portariaRotation.diurno.extras.filter((i) => isPostEligible(i));

    if (analysis.isWeekend) {
      // ==================== FIM DE SEMANA (Sábado e Domingo) ====================
      // Ordem: 1.º Piso -> 2.º Piso -> Portaria -> CCTV -> Parlatório -> Posto 2 -> Torre -> Acesso -> Pátio -> Sacos
      // Portaria não acumula com outro elemento, exceto se houver elemento feminino (2.º lugar da Portaria).
      const eligibleDiurno = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && isPostEligible(i));
      const diurnoRotator = makeShiftRotator(eligibleDiurno, history, reader, 'DIURNO', dateISO, false);
      const hasFemininaWeekend = eligibleDiurno.some((i) => i.mainRole === 'Feminina');

      const fdsTemplate = [
        { key: 'zp_1', postGroup: 'Zona Prisional 1º Piso', rotKey: 'diurno.piso1' },
        { key: 'zp_2', postGroup: 'Zona Prisional 2º Piso', rotKey: 'diurno.piso2' },
        { key: 'portaria_1', postGroup: 'Portaria', rotKey: 'diurno.portaria' },
        ...(hasFemininaWeekend ? [{ key: 'portaria_2', postGroup: 'Portaria', rotKey: 'diurno.portaria' }] : []),
        { key: 'cctv_1', postGroup: 'CCTV', rotKey: 'diurno.cctv' },
        { key: 'parl_m1', postGroup: 'Visitas', rotKey: 'diurno.parl' },
        { key: 'posto2_1', postGroup: 'Posto 2', rotKey: 'diurno.posto2' },
        { key: 'torre_t1', postGroup: 'Torre', rotKey: 'diurno.torre' },
        { key: 'acesso', postGroup: 'Visitas', rotKey: 'diurno.acesso' },
        { key: 'patio_1', postGroup: 'Pátio', rotKey: 'diurno.patio' },
        { key: 'sacos', postGroup: 'Visitas', rotKey: 'diurno.sacos' },
        { key: 'torre_t2', postGroup: 'Torre', rotKey: 'diurno.torre' },
        { key: 'cctv_2', postGroup: 'CCTV', rotKey: 'diurno.cctv' }
      ];

      const activeFds = fdsTemplate
        .slice(0, eligibleDiurno.length)
        .map((s) => Object.assign({ assigned: null, locked: false }, s));
      const fdsSlot = (k) => activeFds.find((s) => s.key === k);

      // 1) Portaria 1.º lugar (rotação)
      const fdsPortSlot = fdsSlot('portaria_1');
      if (fdsPortSlot && diurnoPortChosen && eligibleDiurno.some((i) => i.id === diurnoPortChosen.id)) {
        fdsPortSlot.assigned = diurnoPortChosen;
        fdsPortSlot.locked = true;
        usedDiurno.add(diurnoPortChosen.id);
      }

      // 2) Elemento Feminino -> 2.º lugar da Portaria (apenas se houver elemento feminino)
      const fdsPort2Slot = fdsSlot('portaria_2');
      if (fdsPort2Slot) {
        const femCandidate = eligibleDiurno.find(
          (i) => !usedDiurno.has(i.id) && i.mainRole === 'Feminina'
        );
        if (femCandidate) {
          fdsPort2Slot.assigned = femCandidate;
          fdsPort2Slot.locked = true;
          usedDiurno.add(femCandidate.id);
        }
      }

      // 3) 1.º e 2.º Piso (Zona Prisional)
      const zpSlot1 = fdsSlot('zp_1');
      const zpSlot2 = fdsSlot('zp_2');
      const extraPortIds = zpSlot1 ? new Set(extraPortariaForZP.map((e) => e.id)) : new Set();

      if (zpSlot1) {
        const zpCount = zpSlot2 ? 2 : 1;
        chooseZP(eligibleDiurno, extraPortariaForZP, zpCount, diurnoRotator);
        if (zpSlot2) {
          if (firstPisoEl) zpSlot1.assigned = firstPisoEl;
          if (secondPisoEl) zpSlot2.assigned = secondPisoEl;
        } else {
          const singleZp = firstPisoEl || secondPisoEl;
          if (singleZp) zpSlot1.assigned = singleZp;
        }
      }

      // 4) Preencher restantes slots base pela prioridade definida
      const pickFds = (slot) => {
        if (!slot || slot.assigned) return;
        slot.assigned =
          diurnoRotator.pick(eligibleDiurno, usedDiurno, slot.postGroup, slot.rotKey, (i) => !extraPortIds.has(i.id)) ||
          diurnoRotator.pick(eligibleDiurno, usedDiurno, slot.postGroup, slot.rotKey);
      };

      [
        'portaria_1',
        ...(hasFemininaWeekend ? ['portaria_2'] : []),
        'cctv_1', 'parl_m1', 'posto2_1', 'torre_t1', 'acesso', 'patio_1', 'sacos', 'torre_t2'
      ].forEach((k) => pickFds(fdsSlot(k)));

      resolveEmptyRestrictedSlots(activeFds, eligibleDiurno, usedDiurno, false);

      if (zpSlot1 && zpSlot2) {
        const fdsDonors = [...activeFds].filter((s) => s !== zpSlot1 && s !== zpSlot2).reverse();
        ensureTwoInDiurnoZP([zpSlot1, zpSlot2], fdsDonors, eligibleDiurno, usedDiurno);
      }

      activeFds.forEach((slot) => {
        if (!slot.assigned) return;
        const lbl = slot.assigned.label;
        if (slot.key === 'acesso') {
          scale.diurno.visitas.acesso_m1 = lbl;
          scale.diurno.visitas.acesso_m2 = lbl;
          scale.diurno.visitas.acesso_t1 = lbl;
          scale.diurno.visitas.acesso_t2 = lbl;
        } else if (slot.key === 'sacos') {
          scale.diurno.visitas.sacos_m = lbl;
          scale.diurno.visitas.sacos_t = lbl;
        } else if (slot.key === 'zp_1') {
          firstPisoEl = slot.assigned;
          scale.diurno.piso1_1 = lbl;
        } else if (slot.key === 'zp_2') {
          secondPisoEl = slot.assigned;
          scale.diurno.piso2_1 = lbl;
        } else if (slot.key === 'parl_m1') {
          scale.diurno.visitas.parl_m1 = lbl;
        } else {
          scale.diurno[slot.key] = lbl;
        }
      });

      // 5) Rotação hora a hora entre CCTV e Parlatório das Visitas (M e T)
      const cctv1Val = scale.diurno.cctv_1;
      const parlM1Val = scale.diurno.visitas.parl_m1;

      const rotPair = eligibleDiurno.filter((i) => !usedDiurno.has(i.id));
      const elA = cctv1Val
        ? Object.values(analysis.elementInfoMap).find((i) => i.label === cctv1Val)
        : rotPair[0];
      const elB = parlM1Val
        ? Object.values(analysis.elementInfoMap).find((i) => i.label === parlM1Val && i.id !== (elA && elA.id))
        : (rotPair.find((i) => i.id !== (elA && elA.id)) || elA);

      if (elA && elB && elA.id !== elB.id) {
        scale.diurno.cctv_1 = elA.label;
        scale.diurno.visitas.parl_m2 = elA.label;

        scale.diurno.visitas.parl_m1 = elB.label;
        scale.diurno.cctv_2 = elB.label;

        // Repetir os elementos para "T" das visitas - Parlatório (igual a M 1ªH e M 2ªH)
        scale.diurno.visitas.parl_t1 = elB.label;
        scale.diurno.visitas.parl_t2 = elA.label;
      } else if (elA) {
        scale.diurno.cctv_1 = elA.label;
        scale.diurno.visitas.parl_m2 = elA.label;
        scale.diurno.visitas.parl_t2 = elA.label;
      }
    } else {
      // ==================== DIAS ÚTEIS ====================
      const motPool = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && i.mainRole === 'Motorista');
      const motRotator = makeShiftRotator(motPool, history, reader, 'DIURNO', dateISO, false);
      const motorista = motRotator.pick(motPool, usedDiurno, null, 'diurno.motorista');
      if (motorista) scale.diurno.motoristaDia = motorista.label;

      if (totalDiurnoCount > 10 && !scale.diurno.brigadas.man) {
        const manPool = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && i.mainRole === 'Manutenção');
        const manRotator = makeShiftRotator(manPool, history, reader, 'DIURNO', dateISO, false);
        const manut = manRotator.pick(manPool, usedDiurno, null, 'diurno.brigada_man');
        if (manut) scale.diurno.brigadas.man = manut.label;
      }

      const eligibleDiurno = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && isPostEligible(i));
      const diurnoRotator = makeShiftRotator(eligibleDiurno, history, reader, 'DIURNO', dateISO, false);

      // Posto 3 só é ocupado em dias úteis (nunca ao fim de semana nem em feriados)
      const allowPosto3 = !analysis.isHoliday;

      const weekdaySlots = [
        { key: 'cctv_1', postGroup: 'CCTV', rotKey: 'diurno.cctv', assigned: null, locked: false },
        { key: 'posto2_1', postGroup: 'Posto 2', rotKey: 'diurno.posto2', assigned: null, locked: false },
        { key: 'portaria_1', postGroup: 'Portaria', rotKey: 'diurno.portaria', assigned: null, locked: false },
        { key: 'torre_t1', postGroup: 'Torre', rotKey: 'diurno.torre', assigned: null, locked: false },
        { key: 'torre_t2', postGroup: 'Torre', rotKey: 'diurno.torre', assigned: null, locked: false },
        ...(allowPosto3 ? [{ key: 'posto3_1', postGroup: 'Posto 3', rotKey: 'diurno.posto3', assigned: null, locked: false }] : []),
        { key: 'cctv_2', postGroup: 'CCTV', rotKey: 'diurno.cctv', assigned: null, locked: false }
      ];
      const wdSlot = (k) => weekdaySlots.find((s) => s.key === k);

      if (diurnoPortChosen && eligibleDiurno.some((i) => i.id === diurnoPortChosen.id) && !usedDiurno.has(diurnoPortChosen.id)) {
        const ps = wdSlot('portaria_1');
        ps.assigned = diurnoPortChosen;
        ps.locked = true;
        usedDiurno.add(diurnoPortChosen.id);
      }

      const femCount = eligibleDiurno.filter((i) => !usedDiurno.has(i.id) && i.mainRole === 'Feminina').length;
      const femPref = femCount >= 4
        ? ['cctv_1', 'posto2_1', 'portaria_1', 'torre_t1', 'torre_t2']
        : ['cctv_1', 'posto2_1', 'portaria_1', 'torre_t1'];
      assignFemininasRotated(eligibleDiurno, weekdaySlots, femPref, usedDiurno, diurnoRotator, history, false);
      if (femCount < 4) {
        assignFemininasRotated(eligibleDiurno, weekdaySlots, ['torre_t2'], usedDiurno, diurnoRotator, history, false);
      }

      chooseZP(eligibleDiurno, extraPortariaForZP, 2, diurnoRotator);

      ['portaria_1', 'cctv_1', 'posto2_1', 'torre_t1', ...(allowPosto3 ? ['posto3_1'] : []), 'cctv_2'].forEach((k) => {
        const slot = wdSlot(k);
        if (slot && !slot.assigned) {
          slot.assigned = diurnoRotator.pick(eligibleDiurno, usedDiurno, slot.postGroup, slot.rotKey);
        }
      });

      // Garante que o Posto 3 (posto3_1) é preenchido (apenas em dias úteis não feriados) se houver elemento elegível LIVRE
      const posto3Slot = allowPosto3 ? wdSlot('posto3_1') : null;
      if (posto3Slot && !posto3Slot.assigned) {
        const remainingEligible = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && isPostEligible(i));
        if (remainingEligible.length > 0) {
          const fallbackPick =
            diurnoRotator.pick(remainingEligible, usedDiurno, posto3Slot.postGroup, posto3Slot.rotKey) ||
            remainingEligible[0];
          if (fallbackPick) {
            usedDiurno.add(fallbackPick.id);
            posto3Slot.assigned = fallbackPick;
          }
        }
      }

      const weekdayZpSlots = [
        { key: 'piso1_1', postGroup: 'Zona Prisional 1º Piso', rotKey: 'diurno.piso1', assigned: firstPisoEl, locked: false },
        { key: 'piso2_1', postGroup: 'Zona Prisional 2º Piso', rotKey: 'diurno.piso2', assigned: secondPisoEl, locked: false }
      ];
      resolveEmptyRestrictedSlots([...weekdayZpSlots, ...weekdaySlots], eligibleDiurno, usedDiurno, false);

      const wdDonorsLowestFirst = ['cctv_2', ...(allowPosto3 ? ['posto3_1'] : []), 'torre_t2', 'torre_t1', 'posto2_1', 'portaria_1', 'cctv_1']
        .map((k) => wdSlot(k))
        .filter(Boolean);
      ensureTwoInDiurnoZP(weekdayZpSlots, wdDonorsLowestFirst, eligibleDiurno, usedDiurno);

      firstPisoEl = weekdayZpSlots[0].assigned;
      secondPisoEl = weekdayZpSlots[1].assigned;

      if (firstPisoEl) scale.diurno.piso1_1 = firstPisoEl.label;
      if (secondPisoEl) scale.diurno.piso2_1 = secondPisoEl.label;

      if (firstPisoEl && !isRestrictedForPost(firstPisoEl, 'Pátio', false)) {
        scale.diurno.patio_1 = firstPisoEl.label;
      }
      if (secondPisoEl && !isRestrictedForPost(secondPisoEl, 'Pátio', false)) {
        scale.diurno.patio_2 = secondPisoEl.label;
      }
      if (totalDiurnoCount > 9 && motorista && !isRestrictedForPost(motorista, 'Pátio', false)) {
        scale.diurno.patio_3 = motorista.label;
      }

      weekdaySlots.forEach((slot) => {
        if (slot.assigned) scale.diurno[slot.key] = slot.assigned.label;
      });

      // Se ainda sobrar algum elemento elegível LIVRE (não alocado a nenhum posto) e posto3_1 estiver vazio, preenche (só em dias úteis não feriados)
      if (allowPosto3 && (!scale.diurno.posto3_1 || scale.diurno.posto3_1 === scale.diurno.chefeAla_1)) {
        const assignedDiurnoVals = new Set();
        const addAssignedVal = (v) => {
          const str = String(v || '').trim();
          if (str) assignedDiurnoVals.add(str);
        };
        addAssignedVal(scale.chefia.adjunto);
        addAssignedVal(scale.chefia.gradT1);
        addAssignedVal(scale.chefia.gradT2);
        Object.entries(scale.diurno).forEach(([k, v]) => {
          if (k === 'diligencias' || k === 'outrosServicos') return;
          if (typeof v === 'string') addAssignedVal(v);
          else if (v && typeof v === 'object') Object.values(v).forEach(addAssignedVal);
        });
        const leftover = analysis.diurnoAll.find(
          (i) =>
            i.mainRole !== 'Impedido' &&
            !NON_POST_ROLES.has(i.mainRole) &&
            !assignedDiurnoVals.has(i.label) &&
            !assignedDiurnoVals.has(i.shortName)
        );
        if (leftover) {
          scale.diurno.posto3_1 = leftover.label;
          usedDiurno.add(leftover.id);
        }
      }

      // Se ainda sobrar algum elemento elegível e posto2_1 estiver vazio, preenche
      if (!scale.diurno.posto2_1) {
        const leftoverP2 =
          analysis.diurnoAll.find(
            (i) => !usedDiurno.has(i.id) && !NON_POST_ROLES.has(i.mainRole) && i.mainRole !== 'Impedido' && !isRestrictedForPost(i, 'Posto 2', false)
          ) ||
          analysis.diurnoAll.find(
            (i) => !usedDiurno.has(i.id) && !NON_POST_ROLES.has(i.mainRole) && i.mainRole !== 'Impedido'
          );
        if (leftoverP2) {
          scale.diurno.posto2_1 = leftoverP2.label;
          usedDiurno.add(leftoverP2.id);
        }
      }

      // Parceria CCTV <-> Posto 2 durante a semana:
      // Se não houver elementos suficientes para ocupar todos os postos (ex: Posto 2 ou CCTV incompleto),
      // os dois elementos do CCTV fazem em parceria (espelho invertido) com o Posto 2.
      const hasAllWeekdayPosts = Boolean(
        scale.diurno.piso1_1 &&
        scale.diurno.piso2_1 &&
        scale.diurno.portaria_1 &&
        scale.diurno.cctv_1 &&
        scale.diurno.cctv_2 &&
        scale.diurno.posto2_1 &&
        scale.diurno.posto2_2 &&
        (!allowPosto3 || scale.diurno.posto3_1) &&
        scale.diurno.torre_t1
      );

      if (!hasAllWeekdayPosts) {
        const c1 = scale.diurno.cctv_1;
        const c2 = scale.diurno.cctv_2;
        const p2_1 = scale.diurno.posto2_1;
        const p2_2 = scale.diurno.posto2_2;

        // Usar os 2 elementos já colocados no CCTV (ou completar com Posto 2 se cctv_2 estiver vazio)
        const el1 = c1 || p2_1;
        const el2 = (c2 && c2 !== el1) ? c2 : ((p2_1 && p2_1 !== el1) ? p2_1 : ((p2_2 && p2_2 !== el1) ? p2_2 : ''));

        if (el1 && el2) {
          scale.diurno.cctv_1 = el1;
          scale.diurno.cctv_2 = el2;
          // Ao contrário no Posto 2
          scale.diurno.posto2_1 = el2;
          scale.diurno.posto2_2 = el1;
        }
      }

      // Passe final: Posto 3 só é preenchido em dias úteis (não feriados) e APENAS se existir um elemento elegível LIVRE
      // (nunca reutiliza elementos já colocados no CCTV, Posto 2 ou noutros postos).
      if (allowPosto3 && !scale.diurno.posto3_1) {
        const freeCandidates = analysis.diurnoAll.filter(
          (i) => !usedDiurno.has(i.id) && !NON_POST_ROLES.has(i.mainRole) && i.mainRole !== 'Impedido'
        );
        const pickP3 =
          diurnoRotator.pick(freeCandidates, usedDiurno, 'Posto 3', 'diurno.posto3') ||
          freeCandidates[0];

        if (pickP3) {
          scale.diurno.posto3_1 = pickP3.label;
          usedDiurno.add(pickP3.id);
        }
      }
    }

    // ==================== 4. T3 (16:00 - 00:00) ====================
    const usedT3 = new Set();
    const gradT3 = pickFirst(analysis.byShift.T3, usedT3, null, (i) => i.mainRole === 'Graduado de Serviço');
    if (gradT3) scale.chefia.gradT3 = gradT3.shortName;

    let t3ZpFilledByCarryover = false;
    const zpDiurnoEls = [];
    [firstPisoEl, secondPisoEl].forEach((el) => {
      if (el && !zpDiurnoEls.some((x) => x.id === el.id)) zpDiurnoEls.push(el);
    });
    const t3EligibleRaw = analysis.byShift.T3.filter((i) => !usedT3.has(i.id) && isPostEligible(i));
    const zpCarryoverT1T3 = zpDiurnoEls.filter(
      (el) => el.hasT1 && el.hasT3 && t3EligibleRaw.some((t3El) => t3El.id === el.id)
    );

    if (zpCarryoverT1T3.length >= 1) {
      const sortedCarry = [...zpCarryoverT1T3].sort(
        (a, b) => a.scaleNum - b.scaleNum || a.label.localeCompare(b.label, 'pt-PT')
      );
      const c1 = sortedCarry[0];
      const c2 = sortedCarry[1] || c1;
      scale.t3.piso1_1 = c1.label;
      scale.t3.piso2_1 = c2.label;
      usedT3.add(c1.id);
      if (c2.id !== c1.id) usedT3.add(c2.id);
      t3ZpFilledByCarryover = true;
    }

    const t3Pool = analysis.byShift.T3.filter((i) => !usedT3.has(i.id) && isPostEligible(i));
    const t3Rotator = makeShiftRotator(t3Pool, history, reader, 'T3', dateISO, true);
    const t3Template = t3ZpFilledByCarryover
      ? [
          { key: 'cctv_1', postGroup: 'CCTV', rotKey: 't3.cctv' },
          { key: 'portaria_1', postGroup: 'Portaria', rotKey: 't3.portaria' },
          { key: 'posto2_1', postGroup: 'Posto 2', rotKey: 't3.posto2' },
          { key: 'portaria_2', postGroup: 'Portaria', rotKey: 't3.portaria' },
          { key: 'torre_1', postGroup: 'Torre', rotKey: 't3.torre' }
        ]
      : [
          { key: 'cctv_1', postGroup: 'CCTV', rotKey: 't3.cctv' },
          { key: 'zp', postGroup: 'Zona Prisional', rotKey: 't3.zp' },
          { key: 'portaria_1', postGroup: 'Portaria', rotKey: 't3.portaria' },
          { key: 'posto2_1', postGroup: 'Posto 2', rotKey: 't3.posto2' },
          { key: 'portaria_2', postGroup: 'Portaria', rotKey: 't3.portaria' },
          { key: 'torre_1', postGroup: 'Torre', rotKey: 't3.torre' }
        ];
    const activeT3 = t3Template
      .slice(0, t3Pool.length)
      .map((s) => Object.assign({ assigned: null, locked: false }, s));

    const t3PortSlot = activeT3.find((s) => s.key === 'portaria_1');
    const t3PortCandidates = [
      analysis.portariaRotation.t3.chosen,
      ...analysis.portariaRotation.t3.extras
    ].filter((el) => el && !usedT3.has(el.id) && t3Pool.some((p) => p.id === el.id));
    if (t3PortSlot && t3PortCandidates.length > 0) {
      t3PortSlot.assigned = t3PortCandidates[0];
      t3PortSlot.locked = true;
      usedT3.add(t3PortCandidates[0].id);
    }

    assignFemininasRotated(
      t3Pool, activeT3,
      ['cctv_1', 'portaria_1', 'posto2_1', 'portaria_2', 'torre_1'],
      usedT3, t3Rotator, history, true
    );

    activeT3.forEach((slot) => {
      if (!slot.assigned) {
        slot.assigned = t3Rotator.pick(t3Pool, usedT3, slot.postGroup, slot.rotKey);
      }
    });
    resolveEmptyRestrictedSlots(activeT3, t3Pool, usedT3, true);

    activeT3.forEach((slot) => {
      if (!slot.assigned) return;
      if (slot.key === 'zp') {
        scale.t3.piso1_1 = slot.assigned.label;
        scale.t3.piso2_1 = slot.assigned.label;
      } else {
        scale.t3[slot.key] = slot.assigned.label;
      }
    });

    scale.relatorios.T0 = syncReportFromScale(scale.relatorios.T0, 'T0', scale, analysis, false);
    scale.relatorios.T1T2 = syncReportFromScale(scale.relatorios.T1T2, 'T1T2', scale, analysis, false);
    scale.relatorios.T3 = syncReportFromScale(scale.relatorios.T3, 'T3', scale, analysis, false);

    return { scale, analysis };
  }

  function getEffectiveChamadaList(scale, analysis, shiftOrChamadaKey) {
    const key = shiftOrChamadaKey === 'T1T2' ? 'DIURNO' : shiftOrChamadaKey;
    const baseList = key === 'T0'
      ? ((analysis && analysis.byShift && analysis.byShift.T0) || [])
      : (key === 'T3'
        ? ((analysis && analysis.byShift && analysis.byShift.T3) || [])
        : ((analysis && analysis.diurnoAll) || []));

    const s = ensureDayScaleShape(scale, analysis ? analysis.dateISO : '');
    const meta = s.chamada[key] || { overrides: {}, extraRows: [] };
    const overrides = meta.overrides || {};
    const extraRows = Array.isArray(meta.extraRows) ? meta.extraRows : [];
    const elMap = (analysis && analysis.elementInfoMap) || {};

    const EXCLUDED_CHAMADA_ROLES = new Set(['Chefia', 'Chefia/Adjunto', 'Graduado de Serviço']);
    const result = baseList
      .filter((info) => !EXCLUDED_CHAMADA_ROLES.has(info.mainRole))
      .map((info) => {
      const origId = String(info.id);
      const ov = overrides[origId];
      const defaultTurnos = info.codes.join(' + ');

      if (ov && typeof ov === 'object') {
        const repInfo = ov.elementId ? elMap[String(ov.elementId)] : null;
        const hasCustomPerson = Boolean(
          ov.elementId ||
          String(ov.label || '').trim() !== '' ||
          String(ov.name || '').trim() !== ''
        );
        const label = hasCustomPerson
          ? (String(ov.label || '').trim() !== '' ? String(ov.label).trim() : (repInfo ? repInfo.label : ''))
          : info.label;
        const name = hasCustomPerson
          ? (String(ov.name || '').trim() !== '' ? String(ov.name).trim() : (repInfo ? repInfo.el.name : ''))
          : info.el.name;
        const turnosText = ov.turnos !== undefined && ov.turnos !== null && String(ov.turnos).trim() !== ''
          ? String(ov.turnos).trim()
          : defaultTurnos;
        const personChanged = Boolean(
          (ov.elementId && String(ov.elementId) !== origId) ||
          (!ov.elementId && hasCustomPerson && (label !== info.label || name !== info.el.name))
        );

        return {
          rowType: 'scheduled', origId, origLabel: info.label, origName: info.el.name,
          hasOverride: true, isReplaced: personChanged, defaultTurnos,
          elementId: ov.elementId ? String(ov.elementId) : '', label, name, turnosText
        };
      }

      return {
        rowType: 'scheduled', origId, origLabel: info.label, origName: info.el.name,
        hasOverride: false, isReplaced: false, defaultTurnos,
        elementId: origId, label: info.label, name: info.el.name, turnosText: defaultTurnos
      };
    });

    extraRows.forEach((row, idx) => {
      const repInfo = row.elementId ? elMap[String(row.elementId)] : null;
      result.push({
        rowType: 'extra', extraIdx: idx, origId: null, origLabel: '', origName: '',
        hasOverride: false, isReplaced: false, defaultTurnos: '',
        elementId: String(row.elementId || ''),
        label: String(row.label || (repInfo ? repInfo.label : '')),
        name: String(row.name || (repInfo ? repInfo.el.name : '')),
        turnosText: String(row.turnos || '')
      });
    });

    return result;
  }

  const MULTI_POST_GROUPS = {
    T0: [
      { path: 'chefia.gradT0', group: 'Graduado T0' },
      { path: 't0.piso1_1', group: 'Zona Prisional' },
      { path: 't0.piso1_2', group: 'Zona Prisional' },
      { path: 't0.piso2_1', group: 'Zona Prisional' },
      { path: 't0.piso2_2', group: 'Zona Prisional' },
      { path: 't0.posto2_1', group: 'Posto 2' },
      { path: 't0.posto2_2', group: 'Posto 2' },
      { path: 't0.portaria_1', group: 'Portaria' },
      { path: 't0.portaria_2', group: 'Portaria' },
      { path: 't0.cctv_1', group: 'CCTV' },
      { path: 't0.torre_1', group: 'Torre' }
    ],
    DIURNO: [
      { path: 'chefia.adjunto', group: 'Adjunto' },
      { path: 'chefia.gradT1', group: 'Graduado T1' },
      { path: 'chefia.gradT2', group: 'Graduado T2' },
      { path: 'diurno.chefeAla_1', group: 'Chefe de Ala' },
      { path: 'diurno.chefeAla_2', group: 'Chefe de Ala' },
      { path: 'diurno.piso1_1', group: 'Zona Prisional 1.º Piso' },
      { path: 'diurno.piso1_2', group: 'Zona Prisional 1.º Piso' },
      { path: 'diurno.piso2_1', group: 'Zona Prisional 2.º Piso' },
      { path: 'diurno.piso2_2', group: 'Zona Prisional 2.º Piso' },
      { path: 'diurno.patio_1', group: 'Pátio' },
      { path: 'diurno.patio_2', group: 'Pátio' },
      { path: 'diurno.patio_3', group: 'Pátio' },
      { path: 'diurno.motoristaDia', group: 'Motorista Dia' },
      { path: 'diurno.cctv_1', group: 'CCTV' },
      { path: 'diurno.cctv_2', group: 'CCTV' },
      { path: 'diurno.posto2_1', group: 'Posto 2' },
      { path: 'diurno.posto2_2', group: 'Posto 2' },
      { path: 'diurno.posto3_1', group: 'Posto 3' },
      { path: 'diurno.posto3_2', group: 'Posto 3' },
      { path: 'diurno.portaria_1', group: 'Portaria' },
      { path: 'diurno.portaria_2', group: 'Portaria' },
      { path: 'diurno.portaria_3', group: 'Portaria' },
      { path: 'diurno.torre_t1', group: 'Torre 1.º T' },
      { path: 'diurno.torre_t2', group: 'Torre 2.º T' },
      { path: 'diurno.brigadas.man', group: 'Brigada MAN' },
      { path: 'diurno.brigadas.polis', group: 'Brigada POLIS' },
      { path: 'diurno.visitas.acesso_m1', group: 'Visitas (Acesso)' },
      { path: 'diurno.visitas.acesso_m2', group: 'Visitas (Acesso)' },
      { path: 'diurno.visitas.acesso_t1', group: 'Visitas (Acesso)' },
      { path: 'diurno.visitas.acesso_t2', group: 'Visitas (Acesso)' },
      { path: 'diurno.visitas.parl_m1', group: 'Visitas (Parlatório)' },
      { path: 'diurno.visitas.parl_m2', group: 'Visitas (Parlatório)' },
      { path: 'diurno.visitas.parl_t1', group: 'Visitas (Parlatório)' },
      { path: 'diurno.visitas.parl_t2', group: 'Visitas (Parlatório)' },
      { path: 'diurno.visitas.sacos_m', group: 'Sacos' },
      { path: 'diurno.visitas.sacos_t', group: 'Sacos' },
      { path: 'diurno.diligenciasSlots.d1', group: 'Diligência 1' },
      { path: 'diurno.diligenciasSlots.d2', group: 'Diligência 2' },
      { path: 'diurno.diligenciasSlots.d3', group: 'Diligência 3' },
      { path: 'diurno.diligenciasSlots.d4', group: 'Diligência 4' },
      { path: 'diurno.diligenciasSlots.d5', group: 'Diligência 5' },
      { path: 'diurno.diligenciasSlots.d6', group: 'Diligência 6' }
    ],
    T3: [
      { path: 'chefia.gradT3', group: 'Graduado T3' },
      { path: 't3.piso1_1', group: 'Zona Prisional' },
      { path: 't3.piso1_2', group: 'Zona Prisional' },
      { path: 't3.piso2_1', group: 'Zona Prisional' },
      { path: 't3.piso2_2', group: 'Zona Prisional' },
      { path: 't3.posto2_1', group: 'Posto 2' },
      { path: 't3.posto2_2', group: 'Posto 2' },
      { path: 't3.portaria_1', group: 'Portaria' },
      { path: 't3.portaria_2', group: 'Portaria' },
      { path: 't3.cctv_1', group: 'CCTV' },
      { path: 't3.torre_1', group: 'Torre' }
    ]
  };

  function validateDayScale(scale, analysis) {
    const s = ensureDayScaleShape(scale, analysis.dateISO);
    const warnings = [];
    const restrictedPaths = new Set();
    const multiPost = { T0: {}, DIURNO: {}, T3: {} };
    const multiPostPaths = new Set();
    const assigned = { T0: new Set(), DIURNO: new Set(), T3: new Set() };

    const addVal = (set, v) => {
      const str = String(v || '').trim();
      if (!str) return;
      str.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean).forEach((tok) => set.add(tok));
    };

    addVal(assigned.T0, s.chefia.gradT0);
    Object.values(s.t0).forEach((v) => addVal(assigned.T0, v));

    addVal(assigned.DIURNO, s.chefia.adjunto);
    addVal(assigned.DIURNO, s.chefia.gradT1);
    addVal(assigned.DIURNO, s.chefia.gradT2);
    Object.entries(s.diurno).forEach(([k, v]) => {
      if (k === 'diligencias' || k === 'outrosServicos') return;
      if (typeof v === 'string') addVal(assigned.DIURNO, v);
      else if (v && typeof v === 'object') Object.values(v).forEach((sv) => addVal(assigned.DIURNO, sv));
    });

    addVal(assigned.T3, s.chefia.gradT3);
    Object.values(s.t3).forEach((v) => addVal(assigned.T3, v));

    const checkUnallocated = (list, set, shiftLabel) => {
      list.forEach((info) => {
        if (NON_POST_ROLES.has(info.mainRole)) return;
        if (!set.has(info.label) && !set.has(info.shortName)) {
          warnings.push({
            type: 'unallocated', shift: shiftLabel,
            text: `${shiftLabel}: ${info.label} (${info.shortName}) está de serviço mas ainda não tem posto.`
          });
        }
      });
    };

    checkUnallocated(analysis.byShift.T0, assigned.T0, 'T0');
    checkUnallocated(analysis.diurnoAll, assigned.DIURNO, 'Diurno/T1/T2');
    checkUnallocated(analysis.byShift.T3, assigned.T3, 'T3');

    const elList = Object.values(analysis.elementInfoMap || {});
    const findByLabel = (val) => {
      const str = String(val || '').trim();
      if (!str) return null;
      return elList.find((i) => i.label === str) || elList.find((i) => i.shortName === str) || null;
    };

    const getByPath = (obj, path) =>
      path.split('.').reduce((acc, k) => (acc ? acc[k] : ''), obj) || '';

    Object.entries(MULTI_POST_GROUPS).forEach(([blockKey, slots]) => {
      const shiftLabel = blockKey === 'DIURNO' ? 'Diurno/T1/T2' : blockKey;
      const byPerson = new Map();

      slots.forEach(({ path, group }) => {
        const rawVal = String(getByPath(s, path) || '').trim();
        if (!rawVal) return;
        const tokens = rawVal.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean);
        tokens.forEach((tok) => {
          const info = findByLabel(tok);
          const personKey = info ? `id:${info.id}` : `raw:${tok}`;
          if (!byPerson.has(personKey)) {
            byPerson.set(personKey, {
              info, display: info ? `${info.label} (${info.shortName})` : tok,
              groups: new Set(), paths: []
            });
          }
          const rec = byPerson.get(personKey);
          rec.groups.add(group);
          rec.paths.push(path);
        });
      });

      byPerson.forEach((rec) => {
        const postList = Array.from(rec.groups);
        const entry = { count: postList.length, posts: postList, display: rec.display };
        if (rec.info) multiPost[blockKey][rec.info.id] = entry;
        else multiPost[blockKey][`raw:${rec.display}`] = entry;

        const onlyMotoristaAndDiligencia =
          blockKey === 'DIURNO' &&
          postList.includes('Motorista Dia') &&
          postList.every((g) => g === 'Motorista Dia' || g.startsWith('Diligência'));

        const isWeekendCctvParlRotation =
          analysis.isWeekend &&
          blockKey === 'DIURNO' &&
          postList.length === 2 &&
          postList.includes('CCTV') &&
          postList.includes('Visitas (Parlatório)');

        const isWeekdayCctvPosto2Rotation =
          !analysis.isWeekend &&
          blockKey === 'DIURNO' &&
          postList.length === 2 &&
          postList.includes('CCTV') &&
          postList.includes('Posto 2');

        if (postList.length >= 2 && !onlyMotoristaAndDiligencia && !isWeekendCctvParlRotation && !isWeekdayCctvPosto2Rotation) {
          rec.paths.forEach((p) => multiPostPaths.add(p));
          warnings.push({
            type: 'multi-post', shift: shiftLabel, count: postList.length, posts: postList,
            text: `${shiftLabel}: ${rec.display} está escalado em ${postList.length} postos (${postList.join(', ')}).`
          });
        }
      });
    });

    const checks = [
      ['diurno.piso1_1', 'Zona Prisional 1º Piso', 'Diurno 1º Piso'],
      ['diurno.piso1_2', 'Zona Prisional 1º Piso', 'Diurno 1º Piso (2)'],
      ['diurno.piso2_1', 'Zona Prisional 2º Piso', 'Diurno 2º Piso'],
      ['diurno.piso2_2', 'Zona Prisional 2º Piso', 'Diurno 2º Piso (2)'],
      ['diurno.patio_1', 'Pátio', 'Diurno Pátio (1)'],
      ['diurno.patio_2', 'Pátio', 'Diurno Pátio (2)'],
      ['diurno.patio_3', 'Pátio', 'Diurno Pátio (3)'],
      ['diurno.cctv_1', 'CCTV', 'Diurno CCTV (1)'],
      ['diurno.cctv_2', 'CCTV', 'Diurno CCTV (2)'],
      ['diurno.posto2_1', 'Posto 2', 'Diurno Posto 2 (1)'],
      ['diurno.posto2_2', 'Posto 2', 'Diurno Posto 2 (2)'],
      ['diurno.posto3_1', 'Posto 3', 'Diurno Posto 3 (1)'],
      ['diurno.posto3_2', 'Posto 3', 'Diurno Posto 3 (2)'],
      ['diurno.portaria_1', 'Portaria', 'Diurno Portaria (1)'],
      ['diurno.portaria_2', 'Portaria', 'Diurno Portaria (2)'],
      ['diurno.portaria_3', 'Portaria', 'Diurno Portaria (3)'],
      ['diurno.torre_t1', 'Torre', 'Torre 1º Turno'],
      ['diurno.torre_t2', 'Torre', 'Torre 2º Turno'],
      ['diurno.visitas.acesso_m1', 'Visitas', 'Visitas Acesso M 1ªH'],
      ['diurno.visitas.acesso_m2', 'Visitas', 'Visitas Acesso M 2ªH'],
      ['diurno.visitas.acesso_t1', 'Visitas', 'Visitas Acesso T 1ªH'],
      ['diurno.visitas.acesso_t2', 'Visitas', 'Visitas Acesso T 2ªH'],
      ['diurno.visitas.parl_m1', 'Visitas', 'Parlatório M 1ªH'],
      ['diurno.visitas.parl_m2', 'Visitas', 'Parlatório M 2ªH'],
      ['diurno.visitas.parl_t1', 'Visitas', 'Parlatório T 1ªH'],
      ['diurno.visitas.parl_t2', 'Visitas', 'Parlatório T 2ªH'],
      ['diurno.visitas.sacos_m', 'Visitas', 'Sacos Manhã'],
      ['diurno.visitas.sacos_t', 'Visitas', 'Sacos Tarde']
    ];

    checks.forEach(([path, postGroup, labelText]) => {
      const rawVal = String(getByPath(s, path) || '').trim();
      if (!rawVal) return;
      const tokens = rawVal.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean);
      tokens.forEach((tok) => {
        const info = findByLabel(tok);
        if (info && isRestrictedForPost(info, postGroup, false)) {
          const matchedRule = info.restricted.includes(postGroup) ? postGroup : 'Zona Prisional';
          restrictedPaths.add(path);
          warnings.push({
            type: 'restriction', path,
            text: `Restrição: ${info.label} (${info.shortName}) está em ${labelText}, mas tem restrição para "${matchedRule}".`
          });
        }
      });
    });

    const zpDistinct = new Map();
    [s.diurno.piso1_1, s.diurno.piso1_2, s.diurno.piso2_1, s.diurno.piso2_2].forEach((val) => {
      const raw = String(val || '').trim();
      if (!raw) return;
      const info = findByLabel(raw);
      const key = info ? `id:${info.id}` : `raw:${raw}`;
      if (!zpDistinct.has(key)) {
        zpDistinct.set(key, info ? `${info.label} (${info.shortName})` : raw);
      }
    });
    if (zpDistinct.size === 0) {
      warnings.push({
        type: 'zp-min', shift: 'Diurno/T1/T2',
        text: 'Diurno/T1/T2: Zona Prisional sem elementos escalados (tem de ter sempre 2 elementos distintos: 1.º e 2.º Piso).'
      });
    } else if (zpDistinct.size === 1) {
      const only = Array.from(zpDistinct.values())[0];
      warnings.push({
        type: 'zp-min', shift: 'Diurno/T1/T2',
        text: `Diurno/T1/T2: Zona Prisional tem apenas 1 elemento distinto (${only}) — tem de ter sempre 2 elementos (1.º e 2.º Piso).`
      });
    }

    // Verificação de elementos nos postos que não constam de serviço (ausências / fora do turno)
    const offDutyPaths = new Set();
    const buildDutyIdSet = (list) => {
      const set = new Set();
      (list || []).forEach((info) => {
        if (info && info.id !== undefined) set.add(String(info.id));
      });
      return set;
    };
    const dutyIdsByBlock = {
      T0: buildDutyIdSet(analysis.byShift && analysis.byShift.T0),
      DIURNO: buildDutyIdSet(analysis.diurnoAll),
      T3: buildDutyIdSet(analysis.byShift && analysis.byShift.T3)
    };
    const absenceMap = new Map();
    const registerAbsenceGroup = (list, defaultLabel) => {
      (list || []).forEach((info) => {
        const absCode = info.badge || (info.codes || []).find((c) => ['O', 'GF', 'GT', 'DC', 'F', 'A', 'AS', 'PAT'].includes(c)) || defaultLabel;
        absenceMap.set(String(info.id), absCode);
      });
    };
    registerAbsenceGroup(analysis.byShift && analysis.byShift.FOLGAS, 'O');
    registerAbsenceGroup(analysis.byShift && analysis.byShift.FALTAS, 'A');
    registerAbsenceGroup(analysis.byShift && analysis.byShift.FERIAS, 'F');
    const seenOffDutyWarnings = new Set();

    Object.entries(MULTI_POST_GROUPS).forEach(([blockKey, slots]) => {
      const shiftLabel = blockKey === 'DIURNO' ? 'Diurno/T1/T2' : blockKey;
      const dutySet = dutyIdsByBlock[blockKey] || new Set();
      slots.forEach(({ path, group }) => {
        const rawVal = String(getByPath(s, path) || '').trim();
        if (!rawVal) return;
        const tokens = rawVal.split(/[\\/]+/).map((t) => t.trim()).filter(Boolean);
        tokens.forEach((tok) => {
          const info = findByLabel(tok);
          if (!info) return;
          if (!dutySet.has(String(info.id))) {
            offDutyPaths.add(path);
            const absCode = absenceMap.get(String(info.id));
            const motivo = absCode ? `em ${absCode}` : `sem turno ${shiftLabel} na Turnos EP`;
            const warnKey = `${blockKey}|${info.id}|${group}|${motivo}`;
            if (!seenOffDutyWarnings.has(warnKey)) {
              seenOffDutyWarnings.add(warnKey);
              warnings.push({
                type: 'off-duty',
                path,
                shift: shiftLabel,
                text: `${shiftLabel}: ${info.label} (${info.shortName}) está em ${group}, mas consta ${motivo}.`
              });
            }
          }
        });
      });
    });

    return { warnings, assigned, restrictedPaths, offDutyPaths, multiPost, multiPostPaths };
  }

  global.EscalaEngine = {
    MAIN_ROLES,
    NON_POST_ROLES,
    RESTRICTED_POSTS,
    DEFAULT_OBS,
    createEmptyDayScale,
    createEmptyReport,
    ensureDayScaleShape,
    ensureReportShape,
    syncReportFromScale,
    getEffectiveChamadaList,
    getScaleSlotsSnapshot,
    hasScaleChanges,
    getScaleNumValue,
    isNonPostRole,
    isRestrictedForPost,
    getWeekdayName,
    getDayTypeInfo,
    analyzeDayFromTurnos,
    autoFillDayScale,
    validateDayScale
  };
})(window);
