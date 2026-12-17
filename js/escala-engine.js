/* Escala EP — Motor de Distribuição Automática e Validação (v1.1.0) */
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
    'Impedido',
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

  function createEmptyChamadaMeta() {
    return {
      T0: { presencas: '', faltas: '', dispensado: '', obs: '' },
      DIURNO: { presencas: '', faltas: '', dispensado: '', obs: '' },
      T3: { presencas: '', faltas: '', dispensado: '', obs: '' }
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
      chamada: createEmptyChamadaMeta(),
      observacoes: DEFAULT_OBS,
      manualEdited: false,
      updatedAt: Date.now()
    };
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
    out.diurno.brigadas = Object.assign({}, base.diurno.brigadas, sd.brigadas || {});
    out.diurno.visitas = Object.assign({}, base.diurno.visitas, sd.visitas || {});
    out.diurno.rendicoes = Object.assign({}, base.diurno.rendicoes, sd.rendicoes || {});
    const sc = scale.chamada || {};
    out.chamada = {
      T0: Object.assign({}, base.chamada.T0, sc.T0 || {}),
      DIURNO: Object.assign({}, base.chamada.DIURNO, sc.DIURNO || {}),
      T3: Object.assign({}, base.chamada.T3, sc.T3 || {})
    };
    return out;
  }

  function getScaleNumValue(el) {
    const raw = String((el && el.scaleNum) || '').trim();
    const n = parseInt(raw.replace(/\D+/g, ''), 10);
    if (Number.isFinite(n)) return n;
    // Chefias com siglas (ex: Ro, Vt) ficam no topo da lista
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

  function getProfile(profiles, elId) {
    const p = (profiles && profiles[String(elId)]) || {};
    return {
      mainRole: p.mainRole || 'Guarda (Geral)',
      restricted: Array.isArray(p.restricted) ? p.restricted : []
    };
  }

  function isWeekendDate(dateISO) {
    const d = global.HorasEPTurnosReader.parseDateISO(dateISO);
    const dow = d.getDay();
    return dow === 0 || dow === 6;
  }

  function getDayIndexParity(dateISO) {
    const d = global.HorasEPTurnosReader.parseDateISO(dateISO);
    return Math.floor(d.getTime() / 86400000);
  }

  function splitGuardsForSummary(list) {
    const escala = [];
    const mot = [];
    const port = [];
    list.forEach((info) => {
      if (info.mainRole === 'Chefia' || info.mainRole === 'Graduado de Serviço') return;
      if (info.mainRole === 'Motorista') mot.push(info);
      else if (info.mainRole === 'Portaria') port.push(info);
      else escala.push(info);
    });
    return { escala, mot, port };
  }

  /**
   * Lê o estado da Turnos EP para uma data e classifica elementos, resumo e trocas.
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
      const doerLabel = getDisplayLabel(doerEl);
      const doerName = getShortName(doerEl);
      const dn = shiftCode === 'T0' ? 'N' : (shiftCode === 'T3' ? 'D/N' : 'D');
      const detail = {
        shiftCode,
        ownerLabel,
        ownerName,
        doerLabel,
        doerName,
        dn,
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
        mainRole: prof.mainRole,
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

      // Ler trocas reais devolvidas por turnos-reader.js (swapped + ownerEl/doerEl)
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
              shiftCode: c,
              ownerLabel: info.label,
              ownerName: info.shortName,
              doerLabel: String(it.swapWith),
              doerName: '',
              dn: c === 'T0' ? 'N' : (c === 'T3' ? 'D/N' : 'D'),
              text: txt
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

    // Quadro resumo "Elementos de Serviço" (igual à folha Dia 1 do Excel)
    const hrPool = byShift.DIURNO.filter(
      (i) => i.mainRole !== 'Chefia' && i.mainRole !== 'Graduado de Serviço'
    );
    const shiftSummary = {
      t0: splitGuardsForSummary(byShift.T0),
      t1: splitGuardsForSummary(byShift.T1),
      t2: splitGuardsForSummary(byShift.T2),
      t3: splitGuardsForSummary(byShift.T3),
      hr: {
        masc: hrPool.filter((i) => !['Feminina', 'Impedido', 'Chefe de Ala', 'Motorista'].includes(i.mainRole)),
        fem: hrPool.filter((i) => i.mainRole === 'Feminina'),
        impedidos: hrPool.filter((i) => i.mainRole === 'Impedido'),
        chefeAla: diurnoAll.filter((i) => i.mainRole === 'Chefe de Ala'),
        motorista: diurnoAll.filter((i) => i.mainRole === 'Motorista')
      }
    };

    return {
      dateISO,
      isWeekend: isWeekendDate(dateISO),
      holidayName: reader.getHolidayName ? reader.getHolidayName(dateISO) : '',
      byShift,
      diurnoAll,
      elementInfoMap,
      swaps,
      swapDetails,
      shiftSummary
    };
  }

  /**
   * Preenche automaticamente a escala diária com base nas regras oficiais e no Excel.
   */
  function autoFillDayScale(turnosState, dateISO, profiles, existingScale) {
    const analysis = analyzeDayFromTurnos(turnosState, dateISO, profiles);
    const scale = createEmptyDayScale(dateISO);
    if (existingScale && existingScale.observacoes) {
      scale.observacoes = existingScale.observacoes;
    }
    if (existingScale && existingScale.chamada) {
      scale.chamada = ensureDayScaleShape(existingScale, dateISO).chamada;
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

    const notImpedido = (i) => i.mainRole !== 'Impedido';

    // ==================== 1. CHEFIA / ADJUNTO ====================
    const usedDiurno = new Set();
    if (!analysis.isWeekend) {
      const adjunto = pickFirst(
        analysis.diurnoAll,
        usedDiurno,
        null,
        (i) => i.mainRole === 'Chefia'
      );
      if (adjunto) scale.chefia.adjunto = adjunto.shortName;
    }

    // ==================== 2. T0 (00:00 - 08:00) ====================
    const usedT0 = new Set();
    const gradT0 = pickFirst(
      analysis.byShift.T0,
      usedT0,
      null,
      (i) => i.mainRole === 'Graduado de Serviço'
    );
    if (gradT0) scale.chefia.gradT0 = gradT0.shortName;

    const t0Pool = analysis.byShift.T0.filter((i) => !usedT0.has(i.id));
    // Prioridade para elemento com perfil Portaria (coluna AZ67 no Excel)
    const t0PortRole = pickFirst(t0Pool, usedT0, 'Portaria', (i) => i.mainRole === 'Portaria');
    if (t0PortRole) scale.t0.portaria_1 = t0PortRole.label;

    const t0PickGuard = (post) =>
      pickFirst(t0Pool, usedT0, post, (i) => i.mainRole !== 'Motorista' && notImpedido(i)) ||
      pickFirst(t0Pool, usedT0, post, notImpedido);

    const t0Cctv = t0PickGuard('CCTV');
    if (t0Cctv) scale.t0.cctv_1 = t0Cctv.label;

    const t0Piso = t0PickGuard('Zona Prisional');
    if (t0Piso) {
      scale.t0.piso1_1 = t0Piso.label;
      scale.t0.piso2_1 = t0Piso.label;
    }

    if (!scale.t0.portaria_1) {
      const t0Port1 = t0PickGuard('Portaria');
      if (t0Port1) scale.t0.portaria_1 = t0Port1.label;
    }

    const t0Posto2 = t0PickGuard('Posto 2');
    if (t0Posto2) scale.t0.posto2_1 = t0Posto2.label;

    const t0Port2 = t0PickGuard('Portaria');
    if (t0Port2) scale.t0.portaria_2 = t0Port2.label;

    // ==================== 3. BLOCO DIURNO (T1 + T2 + DIURNO) ====================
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

    const chefeAla = pickFirst(
      analysis.diurnoAll,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Chefe de Ala'
    );
    if (chefeAla) scale.diurno.chefeAla_1 = chefeAla.label;

    const motorista = pickFirst(
      analysis.diurnoAll,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Motorista'
    );
    if (motorista) scale.diurno.motoristaDia = motorista.label;

    const totalDiurnoCount = analysis.diurnoAll.length;

    // Impedidos -> Brigadas POLIS / CHO / MAN (alinhado com Dia 1 linha 91 do Excel)
    const imp1 = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Impedido');
    if (imp1) scale.diurno.brigadas.polis = imp1.label;
    const imp2 = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Impedido');
    if (imp2) scale.diurno.brigadas.cho = imp2.label;
    const imp3 = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Impedido');
    if (imp3) scale.diurno.brigadas.man = imp3.label;

    // Manutenção -> Brigada MAN se houver > 10 elementos e ainda estiver livre
    if (totalDiurnoCount > 10 && !scale.diurno.brigadas.man) {
      const manut = pickFirst(
        analysis.diurnoAll,
        usedDiurno,
        null,
        (i) => i.mainRole === 'Manutenção'
      );
      if (manut) scale.diurno.brigadas.man = manut.label;
    }

    const femininas = analysis.diurnoAll.filter(
      (i) => !usedDiurno.has(i.id) && i.mainRole === 'Feminina'
    );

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

    // Zona Prisional (2 elementos: 1º e 2º Piso) — prioridade: extra Portaria -> T2 -> T1+T3 -> Diurno -> T1
    const hasIncomingT3 = analysis.byShift.T3.some(
      (i) => i.mainRole !== 'Graduado de Serviço' && i.mainRole !== 'Impedido'
    );
    const zpCandidates = [];

    extraPortariaForZP.forEach((el) => {
      if (!usedDiurno.has(el.id) && !el.restricted.includes('Zona Prisional')) {
        zpCandidates.push({ info: el, priority: 1 });
      }
    });

    analysis.diurnoAll.forEach((el) => {
      if (usedDiurno.has(el.id)) return;
      if (!notImpedido(el) || el.mainRole === 'Chefia') return;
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

    let firstPisoEl = null;
    let secondPisoEl = null;
    if (zpChosen.length === 2) {
      zpChosen.sort((a, b) => a.scaleNum - b.scaleNum);
      const swapOrder = getDayIndexParity(dateISO) % 2 === 1;
      firstPisoEl = swapOrder ? zpChosen[1] : zpChosen[0];
      secondPisoEl = swapOrder ? zpChosen[0] : zpChosen[1];
      scale.diurno.piso1_1 = firstPisoEl.label;
      scale.diurno.piso2_1 = secondPisoEl.label;
    } else if (zpChosen.length === 1) {
      firstPisoEl = zpChosen[0];
      scale.diurno.piso1_1 = firstPisoEl.label;
      scale.diurno.piso2_1 = firstPisoEl.label;
    }

    // Pátio (valida restrição no elemento efetivo de cada piso após rotação)
    if (firstPisoEl && !firstPisoEl.restricted.includes('Pátio')) {
      scale.diurno.patio_1 = firstPisoEl.label;
    }
    if (secondPisoEl && !secondPisoEl.restricted.includes('Pátio')) {
      scale.diurno.patio_2 = secondPisoEl.label;
    }
    if (totalDiurnoCount > 9 && motorista && !motorista.restricted.includes('Pátio')) {
      scale.diurno.patio_3 = motorista.label;
    }

    // Restantes postos diurnos
    const remainingDiurno = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && notImpedido(i));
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
    const t3PortRole = pickFirst(t3Pool, usedT3, 'Portaria', (i) => i.mainRole === 'Portaria');
    if (t3PortRole) scale.t3.portaria_1 = t3PortRole.label;

    const t3PickGuard = (post) =>
      pickFirst(t3Pool, usedT3, post, (i) => i.mainRole !== 'Motorista' && notImpedido(i)) ||
      pickFirst(t3Pool, usedT3, post, notImpedido);

    const t3Cctv = t3PickGuard('CCTV');
    if (t3Cctv) scale.t3.cctv_1 = t3Cctv.label;

    const t3Piso = t3PickGuard('Zona Prisional');
    if (t3Piso) {
      scale.t3.piso1_1 = t3Piso.label;
      scale.t3.piso2_1 = t3Piso.label;
    }

    if (!scale.t3.portaria_1) {
      const t3Port1 = t3PickGuard('Portaria');
      if (t3Port1) scale.t3.portaria_1 = t3Port1.label;
    }

    const t3Posto2 = t3PickGuard('Posto 2');
    if (t3Posto2) scale.t3.posto2_1 = t3Posto2.label;

    const t3Port2 = t3PickGuard('Portaria');
    if (t3Port2) scale.t3.portaria_2 = t3Port2.label;

    return { scale, analysis };
  }

  /**
   * Valida todos os slots atribuídos, devolve avisos e caminhos com restrição violada.
   */
  function validateDayScale(scale, analysis) {
    const s = ensureDayScaleShape(scale, analysis.dateISO);
    const warnings = [];
    const restrictedPaths = new Set();
    const assigned = {
      T0: new Set(),
      DIURNO: new Set(),
      T3: new Set()
    };

    const addVal = (set, v) => {
      const str = String(v || '').trim();
      if (str) set.add(str);
    };

    addVal(assigned.T0, s.chefia.gradT0);
    Object.values(s.t0).forEach((v) => addVal(assigned.T0, v));

    addVal(assigned.DIURNO, s.chefia.adjunto);
    addVal(assigned.DIURNO, s.chefia.gradT1);
    addVal(assigned.DIURNO, s.chefia.gradT2);
    Object.values(s.diurno).forEach((v) => {
      if (typeof v === 'string') addVal(assigned.DIURNO, v);
      else if (v && typeof v === 'object') Object.values(v).forEach((sv) => addVal(assigned.DIURNO, sv));
    });

    addVal(assigned.T3, s.chefia.gradT3);
    Object.values(s.t3).forEach((v) => addVal(assigned.T3, v));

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

    const findByLabel = (val) => {
      const str = String(val || '').trim();
      if (!str) return null;
      return Object.values(analysis.elementInfoMap).find(
        (i) => i.label === str || i.shortName === str
      );
    };

    const getByPath = (obj, path) =>
      path.split('.').reduce((acc, k) => (acc ? acc[k] : ''), obj) || '';

    const checks = [
      ['t0.piso1_1', 'Zona Prisional', 'T0 1º Piso'],
      ['t0.piso1_2', 'Zona Prisional', 'T0 1º Piso (2)'],
      ['t0.piso2_1', 'Zona Prisional', 'T0 2º Piso'],
      ['t0.piso2_2', 'Zona Prisional', 'T0 2º Piso (2)'],
      ['t0.posto2_1', 'Posto 2', 'T0 Posto 2'],
      ['t0.posto2_2', 'Posto 2', 'T0 Posto 2 (2)'],
      ['t0.portaria_1', 'Portaria', 'T0 Portaria'],
      ['t0.portaria_2', 'Portaria', 'T0 Portaria (2)'],
      ['t0.cctv_1', 'CCTV', 'T0 CCTV'],
      ['t0.torre_1', 'Torre', 'T0 Torre'],
      ['diurno.piso1_1', 'Zona Prisional', 'Diurno 1º Piso'],
      ['diurno.piso1_2', 'Zona Prisional', 'Diurno 1º Piso (2)'],
      ['diurno.piso2_1', 'Zona Prisional', 'Diurno 2º Piso'],
      ['diurno.piso2_2', 'Zona Prisional', 'Diurno 2º Piso (2)'],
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
      ['diurno.visitas.sacos_t', 'Visitas', 'Sacos Tarde'],
      ['diurno.rendicoes.portaria_12', 'Portaria', 'Rendição Portaria 12h'],
      ['diurno.rendicoes.portaria_13', 'Portaria', 'Rendição Portaria 13h'],
      ['diurno.rendicoes.zp_12', 'Zona Prisional', 'Rendição ZP 12h'],
      ['diurno.rendicoes.zp_13', 'Zona Prisional', 'Rendição ZP 13h'],
      ['diurno.rendicoes.posto2_12', 'Posto 2', 'Rendição Posto 2 12h'],
      ['diurno.rendicoes.posto2_13', 'Posto 2', 'Rendição Posto 2 13h'],
      ['diurno.rendicoes.cctv_12', 'CCTV', 'Rendição CCTV 12h'],
      ['diurno.rendicoes.cctv_13', 'CCTV', 'Rendição CCTV 13h'],
      ['t3.piso1_1', 'Zona Prisional', 'T3 1º Piso'],
      ['t3.piso1_2', 'Zona Prisional', 'T3 1º Piso (2)'],
      ['t3.piso2_1', 'Zona Prisional', 'T3 2º Piso'],
      ['t3.piso2_2', 'Zona Prisional', 'T3 2º Piso (2)'],
      ['t3.posto2_1', 'Posto 2', 'T3 Posto 2'],
      ['t3.posto2_2', 'Posto 2', 'T3 Posto 2 (2)'],
      ['t3.portaria_1', 'Portaria', 'T3 Portaria'],
      ['t3.portaria_2', 'Portaria', 'T3 Portaria (2)'],
      ['t3.cctv_1', 'CCTV', 'T3 CCTV'],
      ['t3.torre_1', 'Torre', 'T3 Torre']
    ];

    checks.forEach(([path, postGroup, labelText]) => {
      const val = getByPath(s, path);
      const info = findByLabel(val);
      if (info && info.restricted.includes(postGroup)) {
        restrictedPaths.add(path);
        warnings.push({
          type: 'restriction',
          path,
          text: `Restrição: ${info.label} (${info.shortName}) está em ${labelText}, mas tem restrição para "${postGroup}".`
        });
      }
    });

    return { warnings, assigned, restrictedPaths };
  }

  global.EscalaEngine = {
    MAIN_ROLES,
    RESTRICTED_POSTS,
    DEFAULT_OBS,
    createEmptyDayScale,
    ensureDayScaleShape,
    getScaleNumValue,
    analyzeDayFromTurnos,
    autoFillDayScale,
    validateDayScale
  };
})(window);
