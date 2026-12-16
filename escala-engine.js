/* Escala EP — Motor de Distribuição Automática e Validação (v1.0.0) */
(function (global) {
  'use strict';

  const MAIN_ROLES = [
    'Guarda (Geral)',
    'Chefia',
    'Escalador',
    'Graduado de Serviço',
    'Chefe de Ala',
    'Motorista',
    'Portaria',
    'Manutenção',
    'Feminina'
  ];

  const RESTRICTED_POSTS = [
    'Zona Prisional',
    'Portaria',
    'Pátio',
    'CCTV',
    'Posto 2',
    'Posto 3',
    'Torre',
    'Visitas'
  ];

  const DEFAULT_OBS =
    'CADA PERÍODO DE SERVIÇO NO CCTV NÃO PODERÁ EXCEDER O TEMPO DE 60 MINUTOS.';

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
        brigadas: { sant: '', cam: '', cho: '', man: '', polis: '' },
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
      observacoes: DEFAULT_OBS,
      manualEdited: false,
      updatedAt: Date.now()
    };
  }

  function getScaleNumValue(el) {
    const n = parseInt(String(el && el.scaleNum || '').replace(/\D+/g, ''), 10);
    return Number.isFinite(n) ? n : 9999;
  }

  function getDisplayLabel(el) {
    if (!el) return '';
    const sn = String(el.scaleNum || '').trim();
    if (sn) return sn;
    return String(el.scaleName || el.name || '').trim();
  }

  function getShortName(el) {
    if (!el) return '';
    return String(el.scaleName || el.name || '').trim();
  }

  function getProfile(profiles, elId) {
    const p = (profiles && profiles[String(elId)]) || {};
    return {
      mainRole: p.mainRole || 'Guarda (Geral)',
      restricted: Array.isArray(p.restricted) ? p.restricted : []
    };
  }

  function isRestricted(profiles, elId, postGroup) {
    const p = getProfile(profiles, elId);
    return p.restricted.includes(postGroup);
  }

  function isWeekendDate(dateISO) {
    const d = global.HorasEPTurnosReader.parseDateISO(dateISO);
    const dow = d.getDay();
    return dow === 0 || dow === 6;
  }

  function getDayIndexParity(dateISO) {
    // Simple deterministic rotation index based on days since epoch
    const d = global.HorasEPTurnosReader.parseDateISO(dateISO);
    return Math.floor(d.getTime() / 86400000);
  }

  /**
   * Reads Turnos EP state for a specific date and classifies all elements by shift.
   */
  function analyzeDayFromTurnos(turnosState, dateISO, profiles) {
    const reader = global.HorasEPTurnosReader.createTurnosReader(turnosState);
    const elements = Array.isArray(turnosState && turnosState.elements) ? turnosState.elements : [];

    const byShift = {
      T0: [],
      T1: [],
      T2: [],
      T3: [],
      DIURNO: [],
      FOLGAS: [],
      FALTAS: [],
      FERIAS: [],
      OUTROS: []
    };

    const elementInfoMap = {};
    const swaps = { t0: [], diurno: [], t3: [] };

    elements.forEach((el) => {
      const items = reader.getDayItemsForElement(el.id, dateISO) || [];
      const origItems = reader.getOriginalDayItemsForElement ? (reader.getOriginalDayItemsForElement(el.id, dateISO) || []) : [];
      const codes = items.map((it) => String(it.code || '').toUpperCase());
      const prof = getProfile(profiles, el.id);

      const info = {
        id: String(el.id),
        el,
        scaleNum: getScaleNumValue(el),
        label: getDisplayLabel(el),
        shortName: getShortName(el),
        codes,
        items,
        mainRole: prof.mainRole,
        restricted: prof.restricted,
        hasT0: codes.includes('T0'),
        hasT1: codes.includes('T1'),
        hasT2: codes.includes('T2'),
        hasT3: codes.includes('T3'),
        hasDiurno: codes.includes('DIURNO') || codes.includes('DIA')
      };
      elementInfoMap[info.id] = info;

      if (info.hasT0) byShift.T0.push(info);
      if (info.hasT1) byShift.T1.push(info);
      if (info.hasT2) byShift.T2.push(info);
      if (info.hasT3) byShift.T3.push(info);
      if (info.hasDiurno) byShift.DIURNO.push(info);

      // Classify absences / folgas (only if not working any main shift)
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

      // Detect swaps for the "Trocas de Serviço" table
      items.forEach((it) => {
        if (it.swapped || it.swapWith || it.fromSwap) {
          const c = String(it.code || '').toUpperCase();
          const txt = `${info.label}${it.swapWith ? ' ↔ ' + it.swapWith : ''}`;
          if (c === 'T0') swaps.t0.push(txt);
          else if (c === 'T1' || c === 'T2' || c === 'DIURNO') swaps.diurno.push(txt);
          else if (c === 'T3') swaps.t3.push(txt);
        }
      });
    });

    // Sort all lists by scaleNum ascending
    Object.keys(byShift).forEach((k) => {
      byShift[k].sort((a, b) => a.scaleNum - b.scaleNum);
    });

    // Unique list of elements in Diurno block (T1 + T2 + DIURNO)
    const diurnoMap = new Map();
    [...byShift.T1, ...byShift.T2, ...byShift.DIURNO].forEach((info) => {
      diurnoMap.set(info.id, info);
    });
    const diurnoAll = Array.from(diurnoMap.values()).sort((a, b) => a.scaleNum - b.scaleNum);

    return {
      dateISO,
      isWeekend: isWeekendDate(dateISO),
      holidayName: reader.getHolidayName ? reader.getHolidayName(dateISO) : '',
      byShift,
      diurnoAll,
      elementInfoMap,
      swaps
    };
  }

  /**
   * Auto-fills the entire day scale according to the official rules.
   */
  function autoFillDayScale(turnosState, dateISO, profiles, existingScale) {
    const analysis = analyzeDayFromTurnos(turnosState, dateISO, profiles);
    const scale = createEmptyDayScale(dateISO);
    if (existingScale && existingScale.observacoes) {
      scale.observacoes = existingScale.observacoes;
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
    const adjunto = pickFirst(
      analysis.diurnoAll,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Chefia'
    );
    if (adjunto) scale.chefia.adjunto = adjunto.shortName;

    // ==================== 2. T0 (00:00 - 08:00) ====================
    const usedT0 = new Set();
    const gradT0 = pickFirst(
      analysis.byShift.T0,
      usedT0,
      null,
      (i) => i.mainRole === 'Graduado de Serviço'
    );
    if (gradT0) scale.chefia.gradT0 = gradT0.shortName;

    // T0 Priority: 1º CCTV -> 2º 1º Piso (e 2º Piso) -> 3º Portaria -> 4º Posto 2 -> 5º Portaria (slot 2)
    const t0Pool = analysis.byShift.T0.filter((i) => !usedT0.has(i.id));
    const t0Cctv = pickFirst(t0Pool, usedT0, 'CCTV');
    if (t0Cctv) scale.t0.cctv_1 = t0Cctv.label;

    const t0Piso = pickFirst(t0Pool, usedT0, 'Zona Prisional');
    if (t0Piso) {
      scale.t0.piso1_1 = t0Piso.label;
      scale.t0.piso2_1 = t0Piso.label;
    }

    const t0Port1 = pickFirst(t0Pool, usedT0, 'Portaria');
    if (t0Port1) scale.t0.portaria_1 = t0Port1.label;

    const t0Posto2 = pickFirst(t0Pool, usedT0, 'Posto 2');
    if (t0Posto2) scale.t0.posto2_1 = t0Posto2.label;

    const t0Port2 = pickFirst(t0Pool, usedT0, 'Portaria');
    if (t0Port2) scale.t0.portaria_2 = t0Port2.label;

    // ==================== 3. BLOCO DIURNO (T1 + T2 + DIURNO) ====================
    // 3a. Graduados T1 e T2 (ficam fora dos postos normais)
    const gradT1 = pickFirst(
      analysis.byShift.T1,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Graduado de Serviço'
    );
    if (gradT1) scale.chefia.gradT1 = gradT1.shortName;

    const gradT2 = pickFirst(
      analysis.byShift.T2,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Graduado de Serviço'
    );
    if (gradT2) scale.chefia.gradT2 = gradT2.shortName;

    // Also exclude Escalador / Chefia if any remain? Keep Escalador available unless needed, or mark Chefe de Ala
    const chefeAla = pickFirst(
      analysis.diurnoAll,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Chefe de Ala'
    );
    if (chefeAla) scale.diurno.chefeAla_1 = chefeAla.label;

    // Motorista Dia
    const motorista = pickFirst(
      analysis.diurnoAll,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Motorista'
    );
    if (motorista) scale.diurno.motoristaDia = motorista.label;

    // Count total elements in T1 + T2 + Diurno (including everyone on those shifts)
    const totalDiurnoCount = analysis.diurnoAll.length;

    // 3b. Manutenção -> Brigada MAN se houver > 10 elementos em T1, T2 e Diurno
    if (totalDiurnoCount > 10) {
      const manut = pickFirst(
        analysis.diurnoAll,
        usedDiurno,
        null,
        (i) => i.mainRole === 'Manutenção'
      );
      if (manut) scale.diurno.brigadas.man = manut.label;
    }

    // 3c. Feminina:
    // - Fim de semana: Portaria
    // - Durante a semana: prioridade para Portaria, Posto 2, CCTV, Torre
    const femininas = analysis.diurnoAll.filter(
      (i) => !usedDiurno.has(i.id) && i.mainRole === 'Feminina'
    );

    // 3d. Portaria: elemento com função Portaria vai automaticamente para Portaria.
    // Se houver >1 elemento com função Portaria, os extras vão para Zona Prisional (rotação 1º/2º Piso).
    const portariaRoleEls = analysis.diurnoAll.filter(
      (i) => !usedDiurno.has(i.id) && i.mainRole === 'Portaria'
    );

    const extraPortariaForZP = [];
    if (portariaRoleEls.length > 0) {
      const p1 = portariaRoleEls[0];
      if (!p1.restricted.includes('Portaria')) {
        scale.diurno.portaria_1 = p1.label;
        usedDiurno.add(p1.id);
      }
      for (let k = 1; k < portariaRoleEls.length; k++) {
        extraPortariaForZP.push(portariaRoleEls[k]);
      }
    }

    // Place Femininas according to weekday vs weekend
    femininas.forEach((fem) => {
      if (usedDiurno.has(fem.id)) return;
      if (analysis.isWeekend) {
        if (!fem.restricted.includes('Portaria')) {
          if (!scale.diurno.portaria_1) {
            scale.diurno.portaria_1 = fem.label;
            usedDiurno.add(fem.id);
          } else if (!scale.diurno.portaria_2) {
            scale.diurno.portaria_2 = fem.label;
            usedDiurno.add(fem.id);
          }
        }
      } else {
        // Weekday: Portaria -> Posto 2 -> CCTV -> Torre
        if (!scale.diurno.portaria_1 && !fem.restricted.includes('Portaria')) {
          scale.diurno.portaria_1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.posto2_1 && !fem.restricted.includes('Posto 2')) {
          scale.diurno.posto2_1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.cctv_1 && !fem.restricted.includes('CCTV')) {
          scale.diurno.cctv_1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.torre_t1 && !fem.restricted.includes('Torre')) {
          scale.diurno.torre_t1 = fem.label;
          usedDiurno.add(fem.id);
        }
      }
    });

    // 3e. Zona Prisional (2 elementos: 1º Piso e 2º Piso)
    // Preferência: extraPortariaForZP, depois T2 e T1+T3; evitar só T1 (a não ser que haja T3 a entrar para render).
    const hasIncomingT3 = analysis.byShift.T3.some((i) => i.mainRole !== 'Graduado de Serviço');
    const zpCandidates = [];

    // Add extra Portaria elements first (if not restricted for ZP)
    extraPortariaForZP.forEach((el) => {
      if (!usedDiurno.has(el.id) && !el.restricted.includes('Zona Prisional')) {
        zpCandidates.push({ info: el, priority: 1 });
      }
    });

    // Add remaining diurno elements scored by shift suitability
    analysis.diurnoAll.forEach((el) => {
      if (usedDiurno.has(el.id)) return;
      if (el.restricted.includes('Zona Prisional')) return;
      if (zpCandidates.some((c) => c.info.id === el.id)) return;

      let prio = 5;
      if (el.hasT2) prio = 2;
      else if (el.hasT1 && el.hasT3) prio = 2;
      else if (el.hasDiurno) prio = 3;
      else if (el.hasT1 && !el.hasT3) prio = hasIncomingT3 ? 4 : 9;

      zpCandidates.push({ info: el, priority: prio });
    });

    zpCandidates.sort((a, b) => a.priority - b.priority || a.info.scaleNum - b.info.scaleNum);

    const zpChosen = zpCandidates.slice(0, 2).map((c) => c.info);
    zpChosen.forEach((el) => usedDiurno.add(el.id));

    if (zpChosen.length === 2) {
      // Lowest scaleNum -> 1º Piso, rotating on subsequent days
      zpChosen.sort((a, b) => a.scaleNum - b.scaleNum);
      const swapOrder = getDayIndexParity(dateISO) % 2 === 1;
      const firstPiso = swapOrder ? zpChosen[1] : zpChosen[0];
      const secondPiso = swapOrder ? zpChosen[0] : zpChosen[1];
      scale.diurno.piso1_1 = firstPiso.label;
      scale.diurno.piso2_1 = secondPiso.label;
    } else if (zpChosen.length === 1) {
      scale.diurno.piso1_1 = zpChosen[0].label;
      scale.diurno.piso2_1 = zpChosen[0].label;
    }

    // 3f. Pátio: normalmente os 2 elementos da Zona Prisional; se > 9 elementos no dia, colocar o Motorista no Pátio
    if (scale.diurno.piso1_1 && !isRestricted(profiles, zpChosen[0]?.id, 'Pátio')) {
      scale.diurno.patio_1 = scale.diurno.piso1_1;
    }
    if (scale.diurno.piso2_1 && scale.diurno.piso2_1 !== scale.diurno.piso1_1 && !isRestricted(profiles, zpChosen[1]?.id, 'Pátio')) {
      scale.diurno.patio_2 = scale.diurno.piso2_1;
    }
    if (totalDiurnoCount > 9 && motorista && !motorista.restricted.includes('Pátio')) {
      scale.diurno.patio_3 = motorista.label;
    }

    // 3g. Preencher restantes postos diurnos com quem sobra: Portaria -> CCTV -> Posto 2 -> Torre -> Posto 3
    const remainingDiurno = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id));
    if (!scale.diurno.portaria_1) {
      const p = pickFirst(remainingDiurno, usedDiurno, 'Portaria');
      if (p) scale.diurno.portaria_1 = p.label;
    }
    if (!scale.diurno.cctv_1) {
      const c = pickFirst(remainingDiurno, usedDiurno, 'CCTV');
      if (c) scale.diurno.cctv_1 = c.label;
    }
    if (!scale.diurno.posto2_1) {
      const p2 = pickFirst(remainingDiurno, usedDiurno, 'Posto 2');
      if (p2) scale.diurno.posto2_1 = p2.label;
    }
    if (!scale.diurno.torre_t1) {
      const t1 = pickFirst(remainingDiurno, usedDiurno, 'Torre');
      if (t1) scale.diurno.torre_t1 = t1.label;
    }
    if (!scale.diurno.posto3_1) {
      const p3 = pickFirst(remainingDiurno, usedDiurno, 'Posto 3');
      if (p3) scale.diurno.posto3_1 = p3.label;
    }
    if (!scale.diurno.cctv_2) {
      const c2 = pickFirst(remainingDiurno, usedDiurno, 'CCTV');
      if (c2) scale.diurno.cctv_2 = c2.label;
    }

    // ==================== 4. T3 (16:00 - 00:00) ====================
    const usedT3 = new Set();
    const gradT3 = pickFirst(
      analysis.byShift.T3,
      usedT3,
      null,
      (i) => i.mainRole === 'Graduado de Serviço'
    );
    if (gradT3) scale.chefia.gradT3 = gradT3.shortName;

    const t3Pool = analysis.byShift.T3.filter((i) => !usedT3.has(i.id));
    const t3Cctv = pickFirst(t3Pool, usedT3, 'CCTV');
    if (t3Cctv) scale.t3.cctv_1 = t3Cctv.label;

    const t3Piso = pickFirst(t3Pool, usedT3, 'Zona Prisional');
    if (t3Piso) {
      scale.t3.piso1_1 = t3Piso.label;
      scale.t3.piso2_1 = t3Piso.label;
    }

    const t3Port1 = pickFirst(t3Pool, usedT3, 'Portaria');
    if (t3Port1) scale.t3.portaria_1 = t3Port1.label;

    const t3Posto2 = pickFirst(t3Pool, usedT3, 'Posto 2');
    if (t3Posto2) scale.t3.posto2_1 = t3Posto2.label;

    const t3Port2 = pickFirst(t3Pool, usedT3, 'Portaria');
    if (t3Port2) scale.t3.portaria_2 = t3Port2.label;

    return { scale, analysis };
  }

  /**
   * Collects all assigned labels in each shift block to check who is unallocated or restricted.
   */
  function validateDayScale(scale, analysis, profiles) {
    const warnings = [];
    const assigned = {
      T0: new Set(),
      DIURNO: new Set(),
      T3: new Set()
    };

    const addVal = (set, v) => {
      const s = String(v || '').trim();
      if (s) set.add(s);
    };

    addVal(assigned.T0, scale.chefia.gradT0);
    Object.values(scale.t0).forEach((v) => addVal(assigned.T0, v));

    addVal(assigned.DIURNO, scale.chefia.adjunto);
    addVal(assigned.DIURNO, scale.chefia.gradT1);
    addVal(assigned.DIURNO, scale.chefia.gradT2);
    Object.entries(scale.diurno).forEach(([k, v]) => {
      if (typeof v === 'string') addVal(assigned.DIURNO, v);
      else if (v && typeof v === 'object') Object.values(v).forEach((sv) => addVal(assigned.DIURNO, sv));
    });

    addVal(assigned.T3, scale.chefia.gradT3);
    Object.values(scale.t3).forEach((v) => addVal(assigned.T3, v));

    const checkUnallocated = (list, set, shiftLabel) => {
      list.forEach((info) => {
        if (!set.has(info.label) && !set.has(info.shortName)) {
          warnings.push({
            type: 'unallocated',
            shift: shiftLabel,
            text: `${shiftLabel}: ${info.label} (${info.shortName}) está de serviço mas ainda não tem posto.`
          });
        }
      });
    };

    checkUnallocated(analysis.byShift.T0, assigned.T0, 'T0');
    checkUnallocated(analysis.diurnoAll, assigned.DIURNO, 'Diurno/T1/T2');
    checkUnallocated(analysis.byShift.T3, assigned.T3, 'T3');

    // Check restrictions
    const findByLabel = (val) => {
      const s = String(val || '').trim();
      if (!s) return null;
      return Object.values(analysis.elementInfoMap).find(
        (i) => i.label === s || i.shortName === s
      );
    };

    const checkPost = (val, postGroup, labelText) => {
      const info = findByLabel(val);
      if (info && info.restricted.includes(postGroup)) {
        warnings.push({
          type: 'restriction',
          text: `Restrição: ${info.label} (${info.shortName}) está em ${labelText}, mas tem restrição para "${postGroup}".`
        });
      }
    };

    checkPost(scale.t0.piso1_1, 'Zona Prisional', 'T0 1º Piso');
    checkPost(scale.t0.piso2_1, 'Zona Prisional', 'T0 2º Piso');
    checkPost(scale.t0.portaria_1, 'Portaria', 'T0 Portaria');
    checkPost(scale.t0.portaria_2, 'Portaria', 'T0 Portaria');
    checkPost(scale.t0.cctv_1, 'CCTV', 'T0 CCTV');
    checkPost(scale.t0.posto2_1, 'Posto 2', 'T0 Posto 2');

    checkPost(scale.diurno.piso1_1, 'Zona Prisional', 'Diurno 1º Piso');
    checkPost(scale.diurno.piso2_1, 'Zona Prisional', 'Diurno 2º Piso');
    checkPost(scale.diurno.patio_1, 'Pátio', 'Diurno Pátio');
    checkPost(scale.diurno.patio_2, 'Pátio', 'Diurno Pátio');
    checkPost(scale.diurno.patio_3, 'Pátio', 'Diurno Pátio');
    checkPost(scale.diurno.portaria_1, 'Portaria', 'Diurno Portaria');
    checkPost(scale.diurno.portaria_2, 'Portaria', 'Diurno Portaria');
    checkPost(scale.diurno.cctv_1, 'CCTV', 'Diurno CCTV');
    checkPost(scale.diurno.posto2_1, 'Posto 2', 'Diurno Posto 2');
    checkPost(scale.diurno.posto3_1, 'Posto 3', 'Diurno Posto 3');
    checkPost(scale.diurno.torre_t1, 'Torre', 'Diurno Torre');

    checkPost(scale.t3.piso1_1, 'Zona Prisional', 'T3 1º Piso');
    checkPost(scale.t3.piso2_1, 'Zona Prisional', 'T3 2º Piso');
    checkPost(scale.t3.portaria_1, 'Portaria', 'T3 Portaria');
    checkPost(scale.t3.cctv_1, 'CCTV', 'T3 CCTV');
    checkPost(scale.t3.posto2_1, 'Posto 2', 'T3 Posto 2');

    return { warnings, assigned };
  }

  global.EscalaEngine = {
    MAIN_ROLES,
    RESTRICTED_POSTS,
    DEFAULT_OBS,
    createEmptyDayScale,
    analyzeDayFromTurnos,
    autoFillDayScale,
    validateDayScale
  };
})(window);
