/* Escala EP — Motor de Distribuição Automática, Validação e Relatórios (v1.2.0) */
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

  const NON_POST_ROLES = new Set([
    'Chefia',
    'Escalador',
    'Graduado de Serviço'
  ]);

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
      T0: { presencas: '', faltas: '', dispensado: '', obs: '' },
      DIURNO: { presencas: '', faltas: '', dispensado: '', obs: '' },
      T3: { presencas: '', faltas: '', dispensado: '', obs: '' }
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
      obs: '',
      ocorrencias: '',
      pop: createEmptyPopData(),
      mudancasCela: createEmptyCellChangeRows(3)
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
      manualEdited: false,
      updatedAt: Date.now()
    };
  }

  function ensureReportShape(rep, shiftKey) {
    const base = createEmptyReport(shiftKey);
    if (!rep || typeof rep !== 'object') return base;
    const out = Object.assign({}, base, rep);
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
    const sc = scale.chamada || {};
    out.chamada = {
      T0: Object.assign({}, base.chamada.T0, sc.T0 || {}),
      DIURNO: Object.assign({}, base.chamada.DIURNO, sc.DIURNO || {}),
      T3: Object.assign({}, base.chamada.T3, sc.T3 || {})
    };
    const sr = scale.relatorios || {};
    out.relatorios = {
      T0: ensureReportShape(sr.T0, 'T0'),
      T1T2: ensureReportShape(sr.T1T2, 'T1T2'),
      T3: ensureReportShape(sr.T3, 'T3')
    };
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

  function getProfile(profiles, elId) {
    const p = (profiles && profiles[String(elId)]) || {};
    return {
      mainRole: p.mainRole || 'Guarda (Geral)',
      restricted: Array.isArray(p.restricted) ? p.restricted : []
    };
  }

  function isNonPostRole(role) {
    return NON_POST_ROLES.has(role);
  }

  function isPostEligible(info) {
    return Boolean(info && !NON_POST_ROLES.has(info.mainRole) && info.mainRole !== 'Impedido');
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

  /**
   * Conta quantas vezes um conjunto de elementos coincidiu no mesmo bloco nos últimos 90 dias
   * anteriores a `dateISO` (evita paridade fixa em ciclos de 6 dias!).
   */
  function countCoincidencesPrior(turnosState, elementIds, blockKey, dateISO) {
    if (!Array.isArray(elementIds) || elementIds.length < 2) return 0;
    const reader = global.HorasEPTurnosReader.createTurnosReader(turnosState);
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

  /**
   * Divide elementos de um turno para o quadro resumo "Elementos de Serviço".
   * Quando há >1 elemento com função Portaria no mesmo bloco/turno, apenas o escolhido
   * pela rotação fica em `Port.` e os restantes passam para `Escala` (logo ao lado esquerdo).
   */
  function splitGuardsForSummary(list, chosenPortIdSet) {
    const escala = [];
    const mot = [];
    const port = [];
    const displacedPort = [];

    list.forEach((info) => {
      if (NON_POST_ROLES.has(info.mainRole)) return;
      if (info.mainRole === 'Motorista') {
        mot.push(info);
      } else if (info.mainRole === 'Portaria') {
        if (chosenPortIdSet && chosenPortIdSet.has(info.id)) {
          port.push(info);
        } else {
          displacedPort.push(info);
        }
      } else {
        escala.push(info);
      }
    });

    // Os elementos de Portaria deslocados ficam em Escala (logo ao lado esquerdo de Mot./Port.)
    displacedPort.forEach((d) => escala.push(d));
    return { escala, mot, port };
  }

  function pickRotatedPortaria(portList, turnosState, blockKey, dateISO) {
    if (!portList || portList.length === 0) return { chosen: null, extras: [] };
    const sorted = [...portList].sort((a, b) => a.scaleNum - b.scaleNum);
    if (sorted.length === 1) {
      return { chosen: sorted[0], extras: [] };
    }
    const ids = sorted.map((p) => p.id);
    const rotCount = countCoincidencesPrior(turnosState, ids, blockKey, dateISO);
    const idx = rotCount % sorted.length;
    const chosen = sorted[idx];
    const extras = sorted.filter((_, i) => i !== idx);
    return { chosen, extras };
  }

  /**
   * Lê o estado da Turnos EP para uma data e classifica elementos, resumo (com rotação de Portaria) e trocas.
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

    // Rotação de elementos com perfil "Portaria" (elegíveis e sem restrição para Portaria)
    const eligiblePort = (arr) => arr.filter((i) => i.mainRole === 'Portaria' && isPostEligible(i) && !i.restricted.includes('Portaria'));
    const t0PortRot = pickRotatedPortaria(eligiblePort(byShift.T0), turnosState, 'T0', dateISO);
    const diurnoPortRot = pickRotatedPortaria(eligiblePort(diurnoAll), turnosState, 'DIURNO', dateISO);
    const t3PortRot = pickRotatedPortaria(eligiblePort(byShift.T3), turnosState, 'T3', dateISO);

    const t0PortSet = new Set(t0PortRot.chosen ? [t0PortRot.chosen.id] : []);
    const diurnoPortSet = new Set(diurnoPortRot.chosen ? [diurnoPortRot.chosen.id] : []);
    const t3PortSet = new Set(t3PortRot.chosen ? [t3PortRot.chosen.id] : []);

    // Quadro resumo "Elementos de Serviço"
    const hrPool = byShift.DIURNO.filter((i) => !NON_POST_ROLES.has(i.mainRole));
    const shiftSummary = {
      t0: splitGuardsForSummary(byShift.T0, t0PortSet),
      t1: splitGuardsForSummary(byShift.T1, diurnoPortSet),
      t2: splitGuardsForSummary(byShift.T2, diurnoPortSet),
      t3: splitGuardsForSummary(byShift.T3, t3PortSet),
      hr: {
        masc: hrPool.filter((i) => !['Feminina', 'Impedido', 'Chefe de Ala', 'Motorista'].includes(i.mainRole)),
        fem: hrPool.filter((i) => i.mainRole === 'Feminina'),
        impedidos: hrPool.filter((i) => i.mainRole === 'Impedido'),
        chefeAla: diurnoAll.filter((i) => i.mainRole === 'Chefe de Ala'),
        motorista: diurnoAll.filter((i) => i.mainRole === 'Motorista')
      }
    };

    const dayInfo = getDayTypeInfo(dateISO);

    return {
      dateISO,
      dayInfo,
      isWeekend: dayInfo.isWeekend,
      isHoliday: dayInfo.isHoliday,
      holidayName: dayInfo.holidayName,
      byShift,
      diurnoAll,
      elementInfoMap,
      swaps,
      swapDetails,
      shiftSummary,
      portariaRotation: {
        t0: t0PortRot,
        diurno: diurnoPortRot,
        t3: t3PortRot
      }
    };
  }

  /**
   * Atualiza os campos derivados da escala (rotações T0/T3, batimento grades, pátio) num relatório
   * sem apagar valores introduzidos manualmente pelo graduado (população, ocorrências, etc.).
   */
  function syncReportFromScale(report, shiftKey, scale, analysis, forceOverwrite) {
    const rep = ensureReportShape(report, shiftKey);
    const setIf = (cur, val) => (forceOverwrite || !String(cur || '').trim()) ? (val || '') : cur;

    if (shiftKey === 'T0') {
      const s = scale.t0 || {};
      const firstVals = [s.portaria_1, s.posto2_1, s.piso1_1, s.cctv_1];
      for (let i = 0; i < 4; i++) {
        rep.rotacoes[i].c0.elem = setIf(rep.rotacoes[i].c0.elem, firstVals[i] || '');
      }
    } else if (shiftKey === 'T3') {
      const d = scale.diurno || {};
      const t = scale.t3 || {};
      // 16:00 começa com quem sai do diurno/T2; 19:00 assume a equipa T3
      const h16 = [d.portaria_1, d.posto2_1, d.piso1_1, d.cctv_1];
      const h19 = [t.portaria_1, t.posto2_1, t.piso1_1, t.cctv_1];
      for (let i = 0; i < 4; i++) {
        rep.rotacoes[i].c0.elem = setIf(rep.rotacoes[i].c0.elem, h16[i] || '');
        rep.rotacoes[i].c1.elem = setIf(rep.rotacoes[i].c1.elem, h19[i] || '');
      }
    } else if (shiftKey === 'T1T2') {
      const d = scale.diurno || {};
      const findInfo = (lbl) => {
        const str = String(lbl || '').trim();
        if (!str) return null;
        return Object.values(analysis.elementInfoMap).find((i) => i.label === str || i.shortName === str) || null;
      };
      const zp = [d.piso1_1, d.piso2_1].filter(Boolean);
      const uniqueZp = [];
      zp.forEach((z) => { if (!uniqueZp.includes(z)) uniqueZp.push(z); });
      const pt = [d.patio_1, d.patio_2, d.patio_3].filter(Boolean);
      const uniquePt = [];
      pt.forEach((p) => { if (!uniquePt.includes(p)) uniquePt.push(p); });
      const gradStr = [scale.chefia.gradT1, scale.chefia.gradT2].filter(Boolean).join(' / ');

      for (let i = 0; i < 2; i++) {
        const zInfo = uniqueZp[i] ? findInfo(uniqueZp[i]) : null;
        rep.grades[i].num = setIf(rep.grades[i].num, zInfo ? zInfo.label : (uniqueZp[i] || ''));
        rep.grades[i].elem = setIf(rep.grades[i].elem, zInfo ? zInfo.shortName : '');
        rep.grades[i].graduado = setIf(rep.grades[i].graduado, gradStr);

        const pInfo = uniquePt[i] ? findInfo(uniquePt[i]) : null;
        rep.patio[i].num = setIf(rep.patio[i].num, pInfo ? pInfo.label : (uniquePt[i] || ''));
        rep.patio[i].elem = setIf(rep.patio[i].elem, pInfo ? pInfo.shortName : '');
      }
    }
    return rep;
  }

  /**
   * Preenche automaticamente a escala diária segundo todas as regras oficiais.
   */
  function autoFillDayScale(turnosState, dateISO, profiles, existingScale) {
    const analysis = analyzeDayFromTurnos(turnosState, dateISO, profiles);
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

    // Helper: privilegia elementos Femininos, depois guardas elegíveis (nunca Chefia/Escalador/Graduado/Impedido)
    const pickPreferFemale = (pool, usedSet, postGroup, extraPred) => {
      const fem = pickFirst(
        pool, usedSet, postGroup,
        (i) => isPostEligible(i) && i.mainRole === 'Feminina' && (!extraPred || extraPred(i))
      );
      if (fem) return fem;
      return pickFirst(
        pool, usedSet, postGroup,
        (i) => isPostEligible(i) && (!extraPred || extraPred(i))
      );
    };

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

    const t0Pool = analysis.byShift.T0.filter((i) => !usedT0.has(i.id) && isPostEligible(i));
    // Portaria rotativa se houver >1 elemento com perfil Portaria em T0
    const t0PortChosen = analysis.portariaRotation.t0.chosen;
    if (t0PortChosen && !t0PortChosen.restricted.includes('Portaria') && isPostEligible(t0PortChosen)) {
      scale.t0.portaria_1 = t0PortChosen.label;
      usedT0.add(t0PortChosen.id);
    }

    // Privilegiar Femininas em CCTV -> Posto 2 -> Portaria -> Torre
    const t0Pick = (post) =>
      pickFirst(t0Pool, usedT0, post, (i) => i.mainRole === 'Feminina') ||
      pickFirst(t0Pool, usedT0, post, (i) => i.mainRole !== 'Motorista') ||
      pickFirst(t0Pool, usedT0, post);

    const t0Cctv = t0Pick('CCTV');
    if (t0Cctv) scale.t0.cctv_1 = t0Cctv.label;

    // Se ainda houver Feminina disponível, privilegiar Posto 2 / Portaria / Torre antes da ZP
    const t0FemPosto2 = pickFirst(t0Pool, usedT0, 'Posto 2', (i) => i.mainRole === 'Feminina');
    if (t0FemPosto2) scale.t0.posto2_1 = t0FemPosto2.label;

    if (!scale.t0.portaria_1) {
      const t0FemPort = pickFirst(t0Pool, usedT0, 'Portaria', (i) => i.mainRole === 'Feminina');
      if (t0FemPort) scale.t0.portaria_1 = t0FemPort.label;
    }

    const t0Piso = pickFirst(t0Pool, usedT0, 'Zona Prisional', (i) => i.mainRole !== 'Motorista') ||
      pickFirst(t0Pool, usedT0, 'Zona Prisional');
    if (t0Piso) {
      scale.t0.piso1_1 = t0Piso.label;
      scale.t0.piso2_1 = t0Piso.label;
    }

    if (!scale.t0.portaria_1) {
      const t0Port1 = t0Pick('Portaria');
      if (t0Port1) scale.t0.portaria_1 = t0Port1.label;
    }
    if (!scale.t0.posto2_1) {
      const t0Posto2 = t0Pick('Posto 2');
      if (t0Posto2) scale.t0.posto2_1 = t0Posto2.label;
    }
    const t0Port2 = t0Pick('Portaria');
    if (t0Port2) scale.t0.portaria_2 = t0Port2.label;
    const t0Torre = t0Pick('Torre');
    if (t0Torre) scale.t0.torre_1 = t0Torre.label;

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

    // Chefe de Ala (apenas fora do fim de semana ou se existir)
    const chefeAla = pickFirst(
      analysis.diurnoAll,
      usedDiurno,
      null,
      (i) => i.mainRole === 'Chefe de Ala'
    );
    if (chefeAla) scale.diurno.chefeAla_1 = chefeAla.label;

    // Impedidos -> Brigadas POLIS / MAN (SANT, CAM e CHO removidas)
    const imp1 = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Impedido');
    if (imp1) scale.diurno.brigadas.polis = imp1.label;
    const imp2 = pickFirst(analysis.diurnoAll, usedDiurno, null, (i) => i.mainRole === 'Impedido');
    if (imp2) scale.diurno.brigadas.man = imp2.label;

    // Contar guardas elegíveis para postos (sem Chefia, Escalador, Graduado, Impedido)
    const eligibleDiurno = analysis.diurnoAll.filter((i) => !usedDiurno.has(i.id) && isPostEligible(i));
    const totalDiurnoCount = analysis.diurnoAll.length;

    let firstPisoEl = null;
    let secondPisoEl = null;

    // Helper para escolher 1 ou 2 elementos para a Zona Prisional (1º/2º Piso)
    const chooseZP = (pool, extraPortList, maxCount) => {
      const hasIncomingT3 = analysis.byShift.T3.some((i) => isPostEligible(i));
      const candidates = [];

      (extraPortList || []).forEach((el) => {
        if (!usedDiurno.has(el.id) && isPostEligible(el) && !el.restricted.includes('Zona Prisional')) {
          candidates.push({ info: el, priority: 1 });
        }
      });

      pool.forEach((el) => {
        if (usedDiurno.has(el.id) || !isPostEligible(el)) return;
        if (el.restricted.includes('Zona Prisional')) return;
        if (candidates.some((c) => c.info.id === el.id)) return;

        let prio = 5;
        if (el.hasT1 && el.hasT3) prio = 2;
        else if (el.hasT2) prio = 2;
        else if (el.hasDiurno) prio = 3;
        else if (el.hasT1 && !el.hasT3) prio = hasIncomingT3 ? 4 : 9;

        candidates.push({ info: el, priority: prio });
      });

      candidates.sort((a, b) => a.priority - b.priority || a.info.scaleNum - b.info.scaleNum);
      const chosen = candidates.slice(0, maxCount).map((c) => c.info);
      chosen.forEach((el) => usedDiurno.add(el.id));

      if (chosen.length === 2) {
        chosen.sort((a, b) => a.scaleNum - b.scaleNum);
        const coCount = countCoincidencesPrior(
          turnosState,
          [chosen[0].id, chosen[1].id],
          'DIURNO',
          dateISO
        );
        const swapOrder = coCount % 2 === 1;
        firstPisoEl = swapOrder ? chosen[1] : chosen[0];
        secondPisoEl = swapOrder ? chosen[0] : chosen[1];
        scale.diurno.piso1_1 = firstPisoEl.label;
        scale.diurno.piso2_1 = secondPisoEl.label;
      } else if (chosen.length === 1) {
        firstPisoEl = chosen[0];
        scale.diurno.piso1_1 = firstPisoEl.label;
        scale.diurno.piso2_1 = firstPisoEl.label;
      }
      return chosen;
    };

    const diurnoPortChosen = analysis.portariaRotation.diurno.chosen;
    const extraPortariaForZP = analysis.portariaRotation.diurno.extras.filter((i) => isPostEligible(i));

    if (analysis.isWeekend) {
      // ==================== FIM DE SEMANA ====================
      // Ordem oficial de importância:
      // 1) CCTV  2) Portaria  3) Posto 2  4) Visitas-Parlatório
      // 5) 1º Piso e 2º Piso da Zona Prisional  6) Acesso  7) Pátio  8) Sacos
      const availCount = () => eligibleDiurno.filter((i) => !usedDiurno.has(i.id)).length;

      // Se houver elemento com função Portaria e pelo menos 2 guardas disponíveis, reservar para Portaria
      let reservedPortEl = null;
      if (
        diurnoPortChosen &&
        isPostEligible(diurnoPortChosen) &&
        !diurnoPortChosen.restricted.includes('Portaria') &&
        availCount() >= 2
      ) {
        reservedPortEl = diurnoPortChosen;
      }

      // 1) CCTV (privilegia Feminina; evita reservar o elemento escolhido de Portaria se houver outro)
      const cctvEl =
        pickPreferFemale(eligibleDiurno, usedDiurno, 'CCTV', (i) => !reservedPortEl || i.id !== reservedPortEl.id) ||
        pickPreferFemale(eligibleDiurno, usedDiurno, 'CCTV');
      if (cctvEl) scale.diurno.cctv_1 = cctvEl.label;

      // 2) Portaria (usa o elemento Portaria rotacionado se livre, senão privilegia Feminina)
      if (reservedPortEl && !usedDiurno.has(reservedPortEl.id)) {
        scale.diurno.portaria_1 = reservedPortEl.label;
        usedDiurno.add(reservedPortEl.id);
      } else {
        const portEl = pickPreferFemale(eligibleDiurno, usedDiurno, 'Portaria');
        if (portEl) scale.diurno.portaria_1 = portEl.label;
      }

      // 3) Posto 2 (privilegia Feminina)
      const p2El = pickPreferFemale(eligibleDiurno, usedDiurno, 'Posto 2');
      if (p2El) scale.diurno.posto2_1 = p2El.label;

      // 4) Visitas — Parlatório
      const parlEl = pickFirst(eligibleDiurno, usedDiurno, 'Visitas');
      if (parlEl) {
        scale.diurno.visitas.parl_m1 = parlEl.label;
        scale.diurno.visitas.parl_m2 = parlEl.label;
        scale.diurno.visitas.parl_t1 = parlEl.label;
        scale.diurno.visitas.parl_t2 = parlEl.label;
      }

      // 5) 1º Piso e 2º Piso da Zona Prisional (1 guard -> ambos os pisos; 2+ -> 1 em cada com rotação)
      const remainingBeforeZP = availCount();
      if (remainingBeforeZP >= 1) {
        chooseZP(eligibleDiurno, extraPortariaForZP, remainingBeforeZP >= 2 ? 2 : 1);
      }

      // 6) Visitas — Acesso
      const acessoEl = pickFirst(eligibleDiurno, usedDiurno, 'Visitas');
      if (acessoEl) {
        scale.diurno.visitas.acesso_m1 = acessoEl.label;
        scale.diurno.visitas.acesso_m2 = acessoEl.label;
        scale.diurno.visitas.acesso_t1 = acessoEl.label;
        scale.diurno.visitas.acesso_t2 = acessoEl.label;
      }

      // 7) Pátio
      const patioEl = pickFirst(eligibleDiurno, usedDiurno, 'Pátio');
      if (patioEl) scale.diurno.patio_1 = patioEl.label;

      // 8) Sacos
      const sacosEl = pickFirst(eligibleDiurno, usedDiurno, 'Visitas');
      if (sacosEl) {
        scale.diurno.visitas.sacos_m = sacosEl.label;
        scale.diurno.visitas.sacos_t = sacosEl.label;
      }

      // Guardas extra no FDS (10+): Torre -> Posto 3 -> CCTV 2 -> Portaria 2
      const t1Extra = pickPreferFemale(eligibleDiurno, usedDiurno, 'Torre');
      if (t1Extra) scale.diurno.torre_t1 = t1Extra.label;
      const t2Extra = pickPreferFemale(eligibleDiurno, usedDiurno, 'Torre');
      if (t2Extra) scale.diurno.torre_t2 = t2Extra.label;
      const p3Extra = pickFirst(eligibleDiurno, usedDiurno, 'Posto 3');
      if (p3Extra) scale.diurno.posto3_1 = p3Extra.label;
      const c2Extra = pickPreferFemale(eligibleDiurno, usedDiurno, 'CCTV');
      if (c2Extra) scale.diurno.cctv_2 = c2Extra.label;
      const port2Extra = pickPreferFemale(eligibleDiurno, usedDiurno, 'Portaria');
      if (port2Extra) scale.diurno.portaria_2 = port2Extra.label;
    } else {
      // ==================== DIAS ÚTEIS ====================
      const motorista = pickFirst(
        analysis.diurnoAll,
        usedDiurno,
        null,
        (i) => i.mainRole === 'Motorista'
      );
      if (motorista) scale.diurno.motoristaDia = motorista.label;

      if (totalDiurnoCount > 10 && !scale.diurno.brigadas.man) {
        const manut = pickFirst(
          analysis.diurnoAll,
          usedDiurno,
          null,
          (i) => i.mainRole === 'Manutenção'
        );
        if (manut) scale.diurno.brigadas.man = manut.label;
      }

      // Portaria dedicada (apenas 1 quando há >1; o(s) outro(s) vai para Escala/ZP em rotação)
      if (
        diurnoPortChosen &&
        !usedDiurno.has(diurnoPortChosen.id) &&
        isPostEligible(diurnoPortChosen) &&
        !diurnoPortChosen.restricted.includes('Portaria')
      ) {
        scale.diurno.portaria_1 = diurnoPortChosen.label;
        usedDiurno.add(diurnoPortChosen.id);
      }

      // Privilegiar Femininas na ordem exata: CCTV -> Posto 2 -> Portaria -> Torre
      const femininas = eligibleDiurno.filter(
        (i) => !usedDiurno.has(i.id) && i.mainRole === 'Feminina'
      );
      femininas.forEach((fem) => {
        if (usedDiurno.has(fem.id)) return;
        if (!scale.diurno.cctv_1 && !fem.restricted.includes('CCTV')) {
          scale.diurno.cctv_1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.posto2_1 && !fem.restricted.includes('Posto 2')) {
          scale.diurno.posto2_1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.portaria_1 && !fem.restricted.includes('Portaria')) {
          scale.diurno.portaria_1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.torre_t1 && !fem.restricted.includes('Torre')) {
          scale.diurno.torre_t1 = fem.label;
          usedDiurno.add(fem.id);
        } else if (!scale.diurno.torre_t2 && !fem.restricted.includes('Torre')) {
          scale.diurno.torre_t2 = fem.label;
          usedDiurno.add(fem.id);
        }
      });

      // Zona Prisional (2 elementos: 1º e 2º Piso)
      chooseZP(eligibleDiurno, extraPortariaForZP, 2);

      // Pátio (valida restrição no elemento efetivo após rotação)
      if (firstPisoEl && !firstPisoEl.restricted.includes('Pátio')) {
        scale.diurno.patio_1 = firstPisoEl.label;
      }
      if (secondPisoEl && !secondPisoEl.restricted.includes('Pátio')) {
        scale.diurno.patio_2 = secondPisoEl.label;
      }
      if (totalDiurnoCount > 9 && motorista && !motorista.restricted.includes('Pátio')) {
        scale.diurno.patio_3 = motorista.label;
      }

      // Preencher restantes postos diurnos
      const remainingDiurno = eligibleDiurno.filter((i) => !usedDiurno.has(i.id));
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

    const t3Pool = analysis.byShift.T3.filter((i) => !usedT3.has(i.id) && isPostEligible(i));

    // REGRA: Se na Zona Prisional diurna estiver um elemento que acumula T1 e T3,
    // será esse elemento a ficar no 1.º Piso e 2.º Piso do T3 (após as 19:00)!
    const zpDiurnoEls = [];
    [firstPisoEl, secondPisoEl].forEach((el) => {
      if (el && !zpDiurnoEls.some((x) => x.id === el.id)) zpDiurnoEls.push(el);
    });
    const zpCarryoverT1T3 = zpDiurnoEls.filter(
      (el) =>
        el.hasT1 &&
        el.hasT3 &&
        t3Pool.some((t3El) => t3El.id === el.id) &&
        !el.restricted.includes('Zona Prisional')
    );

    if (zpCarryoverT1T3.length >= 1) {
      const c1 = zpCarryoverT1T3[0];
      const c2 = zpCarryoverT1T3[1] || c1;
      scale.t3.piso1_1 = c1.label;
      scale.t3.piso2_1 = c2.label;
      usedT3.add(c1.id);
      if (c2.id !== c1.id) usedT3.add(c2.id);
    }

    // Portaria rotativa se houver >1 elemento com perfil Portaria em T3
    const t3PortCandidates = [
      analysis.portariaRotation.t3.chosen,
      ...analysis.portariaRotation.t3.extras
    ].filter((el) => el && !usedT3.has(el.id) && isPostEligible(el) && !el.restricted.includes('Portaria'));
    if (t3PortCandidates.length > 0) {
      scale.t3.portaria_1 = t3PortCandidates[0].label;
      usedT3.add(t3PortCandidates[0].id);
    }

    const t3Pick = (post) =>
      pickFirst(t3Pool, usedT3, post, (i) => i.mainRole === 'Feminina') ||
      pickFirst(t3Pool, usedT3, post, (i) => i.mainRole !== 'Motorista') ||
      pickFirst(t3Pool, usedT3, post);

    const t3Cctv = t3Pick('CCTV');
    if (t3Cctv) scale.t3.cctv_1 = t3Cctv.label;

    const t3FemPosto2 = pickFirst(t3Pool, usedT3, 'Posto 2', (i) => i.mainRole === 'Feminina');
    if (t3FemPosto2) scale.t3.posto2_1 = t3FemPosto2.label;

    if (!scale.t3.portaria_1) {
      const t3FemPort = pickFirst(t3Pool, usedT3, 'Portaria', (i) => i.mainRole === 'Feminina');
      if (t3FemPort) scale.t3.portaria_1 = t3FemPort.label;
    }

    if (!scale.t3.piso1_1) {
      const t3Piso =
        pickFirst(t3Pool, usedT3, 'Zona Prisional', (i) => i.mainRole !== 'Motorista') ||
        pickFirst(t3Pool, usedT3, 'Zona Prisional');
      if (t3Piso) {
        scale.t3.piso1_1 = t3Piso.label;
        scale.t3.piso2_1 = t3Piso.label;
      }
    }

    if (!scale.t3.portaria_1) {
      const t3Port1 = t3Pick('Portaria');
      if (t3Port1) scale.t3.portaria_1 = t3Port1.label;
    }
    if (!scale.t3.posto2_1) {
      const t3Posto2 = t3Pick('Posto 2');
      if (t3Posto2) scale.t3.posto2_1 = t3Posto2.label;
    }
    const t3Port2 = t3Pick('Portaria');
    if (t3Port2) scale.t3.portaria_2 = t3Port2.label;
    const t3Torre = t3Pick('Torre');
    if (t3Torre) scale.t3.torre_1 = t3Torre.label;

    // Sincronizar campos iniciais dos 3 Relatórios dos Graduados sem apagar notas já preenchidas
    scale.relatorios.T0 = syncReportFromScale(scale.relatorios.T0, 'T0', scale, analysis, false);
    scale.relatorios.T1T2 = syncReportFromScale(scale.relatorios.T1T2, 'T1T2', scale, analysis, false);
    scale.relatorios.T3 = syncReportFromScale(scale.relatorios.T3, 'T3', scale, analysis, false);

    return { scale, analysis };
  }

  /**
   * Valida todos os slots atribuídos, devolve avisos e caminhos com restrição violada.
   * Chefia, Escalador e Graduado de Serviço não geram aviso de "sem posto".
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
    NON_POST_ROLES,
    RESTRICTED_POSTS,
    DEFAULT_OBS,
    createEmptyDayScale,
    createEmptyReport,
    ensureDayScaleShape,
    ensureReportShape,
    syncReportFromScale,
    getScaleNumValue,
    isNonPostRole,
    getWeekdayName,
    getDayTypeInfo,
    analyzeDayFromTurnos,
    autoFillDayScale,
    validateDayScale
  };
})(window);
