/* Escala EP — Backup Local (File System Access API + IndexedDB) e Excel Estilizado (xlsx-js-style) */
(function (global) {
  'use strict';

  const DB_NAME = 'escala_ep_backup_db';
  const STORE_NAME = 'handles';
  const HANDLE_KEY = 'backup_dir_handle';
  const META_KEY = 'escala_ep_backup_meta_v1';

  const MONTH_NAMES = [
    'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
    'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
  ];

  const THIN_BORDER = { style: 'thin', color: { rgb: '334155' } };
  const MED_BORDER = { style: 'medium', color: { rgb: '0F172A' } };
  const ALL_THIN = { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER };

  const S = {
    title: {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'left', vertical: 'center' }
    },
    subtitle: {
      font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: '475569' } },
      alignment: { horizontal: 'left', vertical: 'center' }
    },
    dateBox: {
      font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'F1F5F9' } },
      border: { top: MED_BORDER, bottom: MED_BORDER, left: MED_BORDER, right: MED_BORDER },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
    },
    secBar: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '1E293B' } },
      border: ALL_THIN,
      alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
    },
    th: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'E2E8F0' } },
      border: ALL_THIN,
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
    },
    thLeft: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'E2E8F0' } },
      border: ALL_THIN,
      alignment: { horizontal: 'left', vertical: 'center', wrapText: true }
    },
    td: {
      font: { name: 'Calibri', sz: 9, color: { rgb: '0F172A' } },
      border: ALL_THIN,
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
    },
    tdBold: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0F172A' } },
      border: ALL_THIN,
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
    },
    tdLeft: {
      font: { name: 'Calibri', sz: 9, color: { rgb: '0F172A' } },
      border: ALL_THIN,
      alignment: { horizontal: 'left', vertical: 'center', wrapText: true }
    },
    totRow: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'F8FAFC' } },
      border: ALL_THIN,
      alignment: { horizontal: 'center', vertical: 'center' }
    },
    totRowLeft: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'F8FAFC' } },
      border: ALL_THIN,
      alignment: { horizontal: 'left', vertical: 'center' }
    },
    sign: {
      font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'right', vertical: 'center' }
    }
  };

  function makeSheet(rows, merges, cols, rowHeights) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!merges'] = merges || [];
    ws['!cols'] = (cols || []).map((w) => ({ wch: w }));
    if (rowHeights) {
      ws['!rows'] = rowHeights.map((h) => (h ? { hpt: h } : undefined));
    }
    return ws;
  }

  function applyStyleRange(ws, r1, c1, r2, c2, style) {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };
        ws[addr].s = style;
      }
    }
  }

  function mergeAndStyle(ws, merges, r1, c1, r2, c2, style) {
    if (r1 !== r2 || c1 !== c2) {
      merges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });
    }
    applyStyleRange(ws, r1, c1, r2, c2, style);
  }

  function formatDatePT(dateISO) {
    const [y, m, d] = String(dateISO || '').split('-').map(Number);
    if (!y || !m || !d) return dateISO;
    return `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
  }

  function toNum(v) {
    const n = parseInt(String(v == null ? '' : v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
  }

  function loadMeta() {
    try {
      return JSON.parse(localStorage.getItem(META_KEY)) || { autoDaily: true, lastBackupDate: '' };
    } catch (e) {
      return { autoDaily: true, lastBackupDate: '' };
    }
  }

  function saveMeta(meta) {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveDirHandle(handle) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getDirHandle() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function verifyPermission(handle, withWrite = true) {
    const opts = withWrite ? { mode: 'readwrite' } : {};
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    if ((await handle.requestPermission(opts)) === 'granted') return true;
    return false;
  }

  async function pickBackupDirectory() {
    if (!window.showDirectoryPicker) {
      throw new Error('O seu navegador não suporta gravação direta em pastas (use Chrome ou Edge).');
    }
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    await saveDirHandle(handle);
    return handle;
  }

  async function writeFileToDir(dirHandle, filename, blobOrString) {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable({ keepExistingData: false });
    await writable.write(blobOrString);
    await writable.close();
  }

  function buildEscalaSheet(dateISO, s, analysis) {
    const sm = analysis.shiftSummary;
    const di = analysis.dayInfo;
    const dateLabel = `${di.weekday.toUpperCase()}\n${formatDatePT(dateISO)}` +
      (di.isHoliday ? `\nFeriado: ${di.holidayName}` : (di.isWeekend ? '\nFim de Semana' : ''));

    const sumRow = (arr, n) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push(i < n - 1 ? (arr[i] ? arr[i].label : '') : arr.slice(i).map((x) => x.label).join('/'));
      }
      return out;
    };

    const hrList = (arr) => arr.map((x) => x.label).join(', ') || '—';
    const absList = (arr) => arr.map((x) => (x.badge ? `${x.label} (${x.badge})` : x.label)).join(', ') || '—';

    const rows = [
      ['ESTABELECIMENTO PRISIONAL DE CALDAS DA RAINHA', '', '', '', '', '', '', '', '', dateLabel, '', ''],
      ['Serviço de Vigilância e Segurança — Escala de Serviço', '', '', '', '', '', '', '', '', '', '', ''],
      [],
      ['CHEFIA E GRADUADOS DE SERVIÇO'],
      ['Adjunto', '', 'Graduado T0 (00-08)', '', 'Graduado T1 (08-16)', '', 'Graduado T2 (08-19)', '', 'Graduado T3 (16-00)', '', '', ''],
      [s.chefia.adjunto, '', s.chefia.gradT0, '', s.chefia.gradT1, '', s.chefia.gradT2, '', s.chefia.gradT3, '', '', ''],
      [],
      ['ELEMENTOS DE SERVIÇO (RESUMO POR TURNOS E HORÁRIO RÍGIDO)'],
      ['Turno', 'Escala', '', '', '', 'Mot.', 'Port.', 'Horário Rígido', '', 'Elementos', '', ''],
      ['T0 (00-08)', ...sumRow(sm.t0.escala, 4), sm.t0.mot.map((x) => x.label).join('/'), sm.t0.port.map((x) => x.label).join('/'), 'Guardas Masc.', '', hrList(sm.hr.masc), '', ''],
      ['T1 (08-16)', ...sumRow(sm.t1.escala, 4), sm.t1.mot.map((x) => x.label).join('/'), sm.t1.port.map((x) => x.label).join('/'), 'Guardas Fem.', '', hrList(sm.hr.fem), '', ''],
      ['T2 (08-19)', ...sumRow(sm.t2.escala, 4), sm.t2.mot.map((x) => x.label).join('/'), sm.t2.port.map((x) => x.label).join('/'), 'Impedidos', '', hrList(sm.hr.impedidos), '', ''],
      ['T3 (16-00)', ...sumRow(sm.t3.escala, 4), sm.t3.mot.map((x) => x.label).join('/'), sm.t3.port.map((x) => x.label).join('/'), 'Chefe Ala / Mot.', '', `Ala: ${hrList(sm.hr.chefeAla)} | Mot: ${hrList(sm.hr.motorista)}`, '', ''],
      [],
      ['ELEMENTOS DE SERVIÇO AO T0 (00:00 - 08:00)'],
      ['Zona Prisional — 1.º Piso', '', 'Zona Prisional — 2.º Piso', '', 'Posto 2', '', 'Portaria', '', 'CCTV', 'Torre', '', ''],
      [s.t0.piso1_1, s.t0.piso1_2, s.t0.piso2_1, s.t0.piso2_2, s.t0.posto2_1, s.t0.posto2_2, s.t0.portaria_1, s.t0.portaria_2, s.t0.cctv_1, s.t0.torre_1, '', ''],
      [],
      ['ELEMENTOS DE SERVIÇO AO T1, T2 E HORÁRIO RÍGIDO (08:00 - 16:00 / 08:00 - 19:00)'],
      ['Chefe de Ala', '', '1.º Piso', '', '2.º Piso', '', 'Pátio', '', '', 'Motorista Dia', '', ''],
      [s.diurno.chefeAla_1, s.diurno.chefeAla_2, s.diurno.piso1_1, s.diurno.piso1_2, s.diurno.piso2_1, s.diurno.piso2_2, s.diurno.patio_1, s.diurno.patio_2, s.diurno.patio_3, s.diurno.motoristaDia, '', ''],
      ['CCTV', '', 'Posto 2', '', 'Posto 3', '', 'Portaria', '', '', 'Torre 1.º T', 'Torre 2.º T', ''],
      [s.diurno.cctv_1, s.diurno.cctv_2, s.diurno.posto2_1, s.diurno.posto2_2, s.diurno.posto3_1, s.diurno.posto3_2, s.diurno.portaria_1, s.diurno.portaria_2, s.diurno.portaria_3, s.diurno.torre_t1, s.diurno.torre_t2, ''],
      ['Brigadas', '', 'Visitas — Acesso', '', '', '', 'Visitas — Parlatório', '', '', '', 'Sacos', ''],
      ['MAN', 'POLIS', 'M 1ªH', 'M 2ªH', 'T 1ªH', 'T 2ªH', 'M 1ªH', 'M 2ªH', 'T 1ªH', 'T 2ªH', 'Manhã', 'Tarde'],
      [
        s.diurno.brigadas.man, s.diurno.brigadas.polis,
        s.diurno.visitas.acesso_m1, s.diurno.visitas.acesso_m2, s.diurno.visitas.acesso_t1, s.diurno.visitas.acesso_t2,
        s.diurno.visitas.parl_m1, s.diurno.visitas.parl_m2, s.diurno.visitas.parl_t1, s.diurno.visitas.parl_t2,
        s.diurno.visitas.sacos_m, s.diurno.visitas.sacos_t
      ],
      [],
      ['Rendições', '', '12h00', '13h00', '', 'Diligências (6 lugares)', '', '', '', '', '', ''],
      ['Portaria', '', s.diurno.rendicoes.portaria_12, s.diurno.rendicoes.portaria_13, '', s.diurno.diligenciasSlots.d1, s.diurno.diligenciasSlots.d2, s.diurno.diligenciasSlots.d3, s.diurno.diligenciasSlots.d4, s.diurno.diligenciasSlots.d5, s.diurno.diligenciasSlots.d6, ''],
      ['Zona Prisional', '', s.diurno.rendicoes.zp_12, s.diurno.rendicoes.zp_13, '', 'Notas Diligências:', s.diurno.diligencias || '', '', '', '', '', ''],
      ['Posto 2', '', s.diurno.rendicoes.posto2_12, s.diurno.rendicoes.posto2_13, '', 'Outros Serviços:', s.diurno.outrosServicos || '', '', '', '', '', ''],
      ['CCTV', '', s.diurno.rendicoes.cctv_12, s.diurno.rendicoes.cctv_13, '', '', '', '', '', '', '', ''],
      [],
      ['ELEMENTOS DE SERVIÇO AO T3 (16:00 - 00:00)'],
      ['Zona Prisional — 1.º Piso', '', 'Zona Prisional — 2.º Piso', '', 'Posto 2', '', 'Portaria', '', 'CCTV', 'Torre', '', ''],
      [s.t3.piso1_1, s.t3.piso1_2, s.t3.piso2_1, s.t3.piso2_2, s.t3.posto2_1, s.t3.posto2_2, s.t3.portaria_1, s.t3.portaria_2, s.t3.cctv_1, s.t3.torre_1, '', ''],
      [],
      ['TROCAS DE SERVIÇO / FOLGAS / FALTAS / FÉRIAS'],
      ['Trocas T0', analysis.swaps.t0.join(' | ') || '—', '', '', 'Trocas T1/T2/Dia', analysis.swaps.diurno.join(' | ') || '—', '', '', 'Trocas T3', analysis.swaps.t3.join(' | ') || '—', '', ''],
      ['Folgas (O/GF/GT/DC)', absList(analysis.byShift.FOLGAS)],
      ['Faltas / Outros', absList(analysis.byShift.FALTAS), '', '', '', '', 'Férias (F)', absList(analysis.byShift.FERIAS)],
      [],
      ['Observações:', s.observacoes || ''],
      [],
      ['O Chefe: ______________________________________________']
    ];

    const merges = [];
    const ws = makeSheet(rows, merges, Array(12).fill(10.5), [
      22, 18, 6, 18, 18, 22, 6, 18, 18, 18, 18, 18, 18, 6, 18, 18, 22, 6, 18, 18, 22, 18, 22, 18, 18, 22, 6,
      18, 20, 22, 22, 18, 6, 18, 18, 22, 6, 18, 22, 22, 22, 6, 28, 8, 24
    ]);

    mergeAndStyle(ws, merges, 0, 0, 0, 8, S.title);
    mergeAndStyle(ws, merges, 1, 0, 1, 8, S.subtitle);
    mergeAndStyle(ws, merges, 0, 9, 1, 11, S.dateBox);
    [3, 7, 14, 18, 33, 37].forEach((r) => mergeAndStyle(ws, merges, r, 0, r, 11, S.secBar));

    mergeAndStyle(ws, merges, 4, 0, 4, 1, S.th);
    mergeAndStyle(ws, merges, 4, 2, 4, 3, S.th);
    mergeAndStyle(ws, merges, 4, 4, 4, 5, S.th);
    mergeAndStyle(ws, merges, 4, 6, 4, 7, S.th);
    mergeAndStyle(ws, merges, 4, 8, 4, 11, S.th);
    mergeAndStyle(ws, merges, 5, 0, 5, 1, S.tdBold);
    mergeAndStyle(ws, merges, 5, 2, 5, 3, S.tdBold);
    mergeAndStyle(ws, merges, 5, 4, 5, 5, S.tdBold);
    mergeAndStyle(ws, merges, 5, 6, 5, 7, S.tdBold);
    mergeAndStyle(ws, merges, 5, 8, 5, 11, S.tdBold);

    applyStyleRange(ws, 8, 0, 8, 0, S.th);
    mergeAndStyle(ws, merges, 8, 1, 8, 4, S.th);
    applyStyleRange(ws, 8, 5, 8, 6, S.th);
    mergeAndStyle(ws, merges, 8, 7, 8, 8, S.th);
    mergeAndStyle(ws, merges, 8, 9, 8, 11, S.th);
    for (let r = 9; r <= 12; r++) {
      applyStyleRange(ws, r, 0, r, 0, S.th);
      applyStyleRange(ws, r, 1, r, 6, S.td);
      mergeAndStyle(ws, merges, r, 7, r, 8, S.thLeft);
      mergeAndStyle(ws, merges, r, 9, r, 11, S.tdLeft);
    }

    [15, 34].forEach((hr) => {
      mergeAndStyle(ws, merges, hr, 0, hr, 1, S.th);
      mergeAndStyle(ws, merges, hr, 2, hr, 3, S.th);
      mergeAndStyle(ws, merges, hr, 4, hr, 5, S.th);
      mergeAndStyle(ws, merges, hr, 6, hr, 7, S.th);
      applyStyleRange(ws, hr, 8, hr, 8, S.th);
      mergeAndStyle(ws, merges, hr, 9, hr, 11, S.th);
      applyStyleRange(ws, hr + 1, 0, hr + 1, 8, S.td);
      mergeAndStyle(ws, merges, hr + 1, 9, hr + 1, 11, S.td);
    });

    mergeAndStyle(ws, merges, 19, 0, 19, 1, S.th);
    mergeAndStyle(ws, merges, 19, 2, 19, 3, S.th);
    mergeAndStyle(ws, merges, 19, 4, 19, 5, S.th);
    mergeAndStyle(ws, merges, 19, 6, 19, 8, S.th);
    mergeAndStyle(ws, merges, 19, 9, 19, 11, S.th);
    applyStyleRange(ws, 20, 0, 20, 8, S.td);
    mergeAndStyle(ws, merges, 20, 9, 20, 11, S.td);

    mergeAndStyle(ws, merges, 21, 0, 21, 1, S.th);
    mergeAndStyle(ws, merges, 21, 2, 21, 3, S.th);
    mergeAndStyle(ws, merges, 21, 4, 21, 5, S.th);
    mergeAndStyle(ws, merges, 21, 6, 21, 8, S.th);
    applyStyleRange(ws, 21, 9, 21, 9, S.th);
    mergeAndStyle(ws, merges, 21, 10, 21, 11, S.th);
    applyStyleRange(ws, 22, 0, 22, 9, S.td);
    mergeAndStyle(ws, merges, 22, 10, 22, 11, S.td);

    mergeAndStyle(ws, merges, 23, 0, 23, 1, S.th);
    mergeAndStyle(ws, merges, 23, 2, 23, 5, S.th);
    mergeAndStyle(ws, merges, 23, 6, 23, 9, S.th);
    mergeAndStyle(ws, merges, 23, 10, 23, 11, S.th);
    applyStyleRange(ws, 24, 0, 24, 11, S.th);
    applyStyleRange(ws, 25, 0, 25, 11, S.td);

    mergeAndStyle(ws, merges, 27, 0, 27, 1, S.th);
    applyStyleRange(ws, 27, 2, 27, 3, S.th);
    mergeAndStyle(ws, merges, 27, 5, 27, 11, S.th);
    for (let r = 28; r <= 31; r++) {
      mergeAndStyle(ws, merges, r, 0, r, 1, S.thLeft);
      applyStyleRange(ws, r, 2, r, 3, S.td);
    }
    applyStyleRange(ws, 28, 5, 28, 10, S.td);
    mergeAndStyle(ws, merges, 28, 10, 28, 11, S.td);
    applyStyleRange(ws, 29, 5, 29, 5, S.thLeft);
    mergeAndStyle(ws, merges, 29, 6, 29, 11, S.tdLeft);
    applyStyleRange(ws, 30, 5, 31, 5, S.thLeft);
    mergeAndStyle(ws, merges, 30, 6, 31, 11, S.tdLeft);

    applyStyleRange(ws, 38, 0, 38, 0, S.thLeft);
    mergeAndStyle(ws, merges, 38, 1, 38, 3, S.tdLeft);
    applyStyleRange(ws, 38, 4, 38, 4, S.thLeft);
    mergeAndStyle(ws, merges, 38, 5, 38, 7, S.tdLeft);
    applyStyleRange(ws, 38, 8, 38, 8, S.thLeft);
    mergeAndStyle(ws, merges, 38, 9, 38, 11, S.tdLeft);
    applyStyleRange(ws, 39, 0, 39, 0, S.thLeft);
    mergeAndStyle(ws, merges, 39, 1, 39, 11, S.tdLeft);
    applyStyleRange(ws, 40, 0, 40, 0, S.thLeft);
    mergeAndStyle(ws, merges, 40, 1, 40, 5, S.tdLeft);
    applyStyleRange(ws, 40, 6, 40, 6, S.thLeft);
    mergeAndStyle(ws, merges, 40, 7, 40, 11, S.tdLeft);

    applyStyleRange(ws, 42, 0, 42, 0, S.thLeft);
    mergeAndStyle(ws, merges, 42, 1, 42, 11, S.tdLeft);
    mergeAndStyle(ws, merges, 44, 0, 44, 11, S.sign);

    ws['!margins'] = { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 };
    return ws;
  }

  function buildChamadaSheet(key, title, dateISO, s, analysis) {
    const list = EscalaEngine.getEffectiveChamadaList(s, analysis, key);
    const meta = s.chamada[key] || {};
    const swaps = key === 'T0' ? analysis.swapDetails.t0 : (key === 'T3' ? analysis.swapDetails.t3 : analysis.swapDetails.diurno);
    const defaultGrad = key === 'T0'
      ? s.chefia.gradT0
      : (key === 'T3' ? s.chefia.gradT3 : (s.chefia.gradT2 || s.chefia.gradT1 || ''));
    const grad = String(meta.graduado || '').trim() || defaultGrad;
    const total = list.filter((r) => String(r.label || r.name || '').trim()).length;

    const rows = [
      ['ESTABELECIMENTO PRISIONAL DE CALDAS DA RAINHA'],
      [title],
      [`Chamada: ${formatDatePT(dateISO)} — ${analysis.dayInfo.weekday}`],
      [],
      [`ELEMENTOS DE SERVIÇO (Escalados: ${total})`],
      ['Nr. Esc.', 'Nome', '', '', 'Turnos'],
      ...list.map((r) => [r.label, r.name, '', '', r.turnosText]),
      [],
      ['Obs.:', meta.obs || '', '', '', ''],
      [],
      ['Totais', 'Valor', 'Trocas — Escalado', 'Nº', 'Efectua / Nº / D-N'],
      ['Escalados', total, swaps[0]?.ownerName || '', swaps[0]?.ownerLabel || '', swaps[0] ? `${swaps[0].doerName} (${swaps[0].doerLabel}) ${swaps[0].dn}` : ''],
      ['Presenças', meta.presencas || '', swaps[1]?.ownerName || '', swaps[1]?.ownerLabel || '', swaps[1] ? `${swaps[1].doerName} (${swaps[1].doerLabel}) ${swaps[1].dn}` : ''],
      ['Faltas', meta.faltas || '', swaps[2]?.ownerName || '', swaps[2]?.ownerLabel || '', swaps[2] ? `${swaps[2].doerName} (${swaps[2].doerLabel}) ${swaps[2].dn}` : ''],
      ['Dispensado', meta.dispensado || '', swaps[3]?.ownerName || '', swaps[3]?.ownerLabel || '', swaps[3] ? `${swaps[3].doerName} (${swaps[3].doerLabel}) ${swaps[3].dn}` : ''],
      [],
      [`O Graduado de Serviço${grad ? ` (${grad})` : ''}: ______________________________________`]
    ];

    const merges = [];
    const ws = makeSheet(rows, merges, [12, 22, 16, 8, 22]);
    mergeAndStyle(ws, merges, 0, 0, 0, 4, S.title);
    mergeAndStyle(ws, merges, 1, 0, 1, 4, S.subtitle);
    mergeAndStyle(ws, merges, 2, 0, 2, 4, S.dateBox);
    mergeAndStyle(ws, merges, 4, 0, 4, 4, S.secBar);
    applyStyleRange(ws, 5, 0, 5, 0, S.th);
    mergeAndStyle(ws, merges, 5, 1, 5, 3, S.th);
    applyStyleRange(ws, 5, 4, 5, 4, S.th);

    const endListRow = 5 + list.length;
    for (let r = 6; r <= endListRow; r++) {
      applyStyleRange(ws, r, 0, r, 0, S.tdBold);
      mergeAndStyle(ws, merges, r, 1, r, 3, S.tdLeft);
      applyStyleRange(ws, r, 4, r, 4, S.td);
    }

    const obsRow = endListRow + 2;
    applyStyleRange(ws, obsRow, 0, obsRow, 0, S.thLeft);
    mergeAndStyle(ws, merges, obsRow, 1, obsRow, 4, S.tdLeft);

    const totHdrRow = obsRow + 2;
    applyStyleRange(ws, totHdrRow, 0, totHdrRow, 4, S.th);
    for (let r = totHdrRow + 1; r <= totHdrRow + 4; r++) {
      applyStyleRange(ws, r, 0, r, 0, S.thLeft);
      applyStyleRange(ws, r, 1, r, 1, S.tdBold);
      applyStyleRange(ws, r, 2, r, 2, S.tdLeft);
      applyStyleRange(ws, r, 3, r, 3, S.td);
      applyStyleRange(ws, r, 4, r, 4, S.tdLeft);
    }

    mergeAndStyle(ws, merges, totHdrRow + 6, 0, totHdrRow + 6, 4, S.sign);
    return ws;
  }

  function buildRelatorioSheet(shiftKey, subtitle, dateISO, s, analysis) {
    const rep = EscalaEngine.ensureReportShape(s.relatorios[shiftKey], shiftKey);
    const pop = rep.pop || {};
    const totalPlus = (pop.entrados || []).filter((x) => String(x.nome || '').trim()).length;
    const totalMinus = (pop.saidos || []).filter((x) => String(x.nome || '').trim()).length;
    const aposMov = toNum(pop.transporte) + totalPlus - totalMinus;
    const existente =
      toNum(pop.piso1) + toNum(pop.piso2) + toNum(pop.camarata) +
      toNum(pop.celasAdmissao) + toNum(pop.celaDisciplinar) +
      toNum(pop.casaSaida) + toNum(pop.casaRegimeAberto);
    const diff = existente - aposMov;
    const totalGeral = existente + toNum(pop.noutrosEp) + toNum(pop.saidasPrecarias) + toNum(pop.hospitalizados) + toNum(pop.evadidos);

    const mudancas = (rep.mudancasCela || []).filter(
      (mc) => String(mc.nome || mc.de || mc.para || mc.motivo || '').trim()
    );
    const mudancasDataRows = mudancas.length
      ? mudancas.map((mc) => [mc.nome || '', mc.de || '', mc.para || '', mc.motivo || ''])
      : [['Sem mudanças de cela registadas', '', '', '']];

    const rows = [
      ['ESTABELECIMENTO PRISIONAL DE CALDAS DA RAINHA'],
      [`Relatório do Graduado de Serviço — ${subtitle}`],
      [`Data: ${formatDatePT(dateISO)} — ${analysis.dayInfo.weekday}`],
      [],
      ['RESUMO DO TURNO'],
      ['Faltas', rep.faltas || '', 'Apresentações', rep.apresentacoes || ''],
      ['Obs.:', rep.obs || '', '', ''],
      [],
      ['MOVIMENTO DA POPULAÇÃO PRISIONAL'],
      ['Transporte dia anterior', pop.transporte || '', 'Total Entrados (+) / Saídos (-)', `+${totalPlus} / -${totalMinus}`],
      ['Efetivo por Setor', 'Valor', 'Resumo Geral', 'Valor'],
      ['1.º Piso', pop.piso1 || '', 'Após Movimentos', aposMov],
      ['2.º Piso', pop.piso2 || '', 'Diferença (Exist. − Mov.)', diff],
      ['Camarata', pop.camarata || '', 'Noutros Estabelecimentos', pop.noutrosEp || ''],
      ['Celas Admissão', pop.celasAdmissao || '', 'Saídas Precárias', pop.saidasPrecarias || ''],
      ['Cela Disciplinar', pop.celaDisciplinar || '', 'Hospitalizados', pop.hospitalizados || ''],
      ['Casa de Saída', pop.casaSaida || '', 'Evadidos', pop.evadidos || ''],
      ['Casa Regime Aberto', pop.casaRegimeAberto || '', 'Total Geral', totalGeral],
      ['Total Existente', existente, 'Trânsitos', pop.transitos || ''],
      [],
      ['MUDANÇAS DE CELA'],
      ['Nome do Recluso', 'Da Cela', 'P/ Cela', 'Motivo'],
      ...mudancasDataRows,
      [],
      ['OCORRÊNCIAS'],
      [rep.ocorrencias || '']
    ];

    const merges = [];
    const ws = makeSheet(rows, merges, [26, 14, 28, 16]);
    mergeAndStyle(ws, merges, 0, 0, 0, 3, S.title);
    mergeAndStyle(ws, merges, 1, 0, 1, 3, S.subtitle);
    mergeAndStyle(ws, merges, 2, 0, 2, 3, S.dateBox);
    mergeAndStyle(ws, merges, 4, 0, 4, 3, S.secBar);
    applyStyleRange(ws, 5, 0, 5, 0, S.thLeft);
    applyStyleRange(ws, 5, 1, 5, 1, S.td);
    applyStyleRange(ws, 5, 2, 5, 2, S.thLeft);
    applyStyleRange(ws, 5, 3, 5, 3, S.td);
    applyStyleRange(ws, 6, 0, 6, 0, S.thLeft);
    mergeAndStyle(ws, merges, 6, 1, 6, 3, S.tdLeft);

    mergeAndStyle(ws, merges, 8, 0, 8, 3, S.secBar);
    applyStyleRange(ws, 9, 0, 9, 0, S.thLeft);
    applyStyleRange(ws, 9, 1, 9, 1, S.tdBold);
    applyStyleRange(ws, 9, 2, 9, 2, S.thLeft);
    applyStyleRange(ws, 9, 3, 9, 3, S.tdBold);
    applyStyleRange(ws, 10, 0, 10, 3, S.th);
    for (let r = 11; r <= 17; r++) {
      applyStyleRange(ws, r, 0, r, 0, S.thLeft);
      applyStyleRange(ws, r, 1, r, 1, S.td);
      applyStyleRange(ws, r, 2, r, 2, S.thLeft);
      applyStyleRange(ws, r, 3, r, 3, S.td);
    }
    applyStyleRange(ws, 18, 0, 18, 0, S.totRowLeft);
    applyStyleRange(ws, 18, 1, 18, 1, S.totRow);
    applyStyleRange(ws, 18, 2, 18, 2, S.thLeft);
    applyStyleRange(ws, 18, 3, 18, 3, S.td);

    const mudancasBarRow = 20;
    const mudancasHdrRow = 21;
    mergeAndStyle(ws, merges, mudancasBarRow, 0, mudancasBarRow, 3, S.secBar);
    applyStyleRange(ws, mudancasHdrRow, 0, mudancasHdrRow, 3, S.th);

    if (mudancas.length === 0) {
      mergeAndStyle(ws, merges, mudancasHdrRow + 1, 0, mudancasHdrRow + 1, 3, S.td);
    } else {
      for (let i = 0; i < mudancas.length; i++) {
        const r = mudancasHdrRow + 1 + i;
        applyStyleRange(ws, r, 0, r, 0, S.tdLeft);
        applyStyleRange(ws, r, 1, r, 2, S.td);
        applyStyleRange(ws, r, 3, r, 3, S.tdLeft);
      }
    }

    const ocorrenciasBarRow = mudancasHdrRow + mudancasDataRows.length + 2;
    mergeAndStyle(ws, merges, ocorrenciasBarRow, 0, ocorrenciasBarRow, 3, S.secBar);
    mergeAndStyle(ws, merges, ocorrenciasBarRow + 1, 0, ocorrenciasBarRow + 4, 3, S.tdLeft);
    return ws;
  }

  function buildDayWorkbook(dateISO, scale, analysis) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Biblioteca xlsx-js-style não carregada.');
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, buildEscalaSheet(dateISO, scale, analysis), 'Escala Diária');
    XLSX.utils.book_append_sheet(wb, buildChamadaSheet('T0', 'Serviço de Vigilância T0 (00:00 - 08:00)', dateISO, scale, analysis), 'Chamada T0');
    XLSX.utils.book_append_sheet(wb, buildChamadaSheet('DIURNO', 'Serviço de Vigilância T1, T2 e Horário Rígido', dateISO, scale, analysis), 'Chamada Diurno');
    XLSX.utils.book_append_sheet(wb, buildChamadaSheet('T3', 'Serviço de Vigilância T3 (16:00 - 00:00)', dateISO, scale, analysis), 'Chamada T3');
    XLSX.utils.book_append_sheet(wb, buildRelatorioSheet('T0', 'T0 (00:00 - 08:00)', dateISO, scale, analysis), 'Relatório T0');
    XLSX.utils.book_append_sheet(wb, buildRelatorioSheet('T1T2', 'T1 e T2 (08:00 - 16:00 / 19:00)', dateISO, scale, analysis), 'Relatório T1-T2');
    XLSX.utils.book_append_sheet(wb, buildRelatorioSheet('T3', 'T3 (16:00 - 00:00)', dateISO, scale, analysis), 'Relatório T3');
    return wb;
  }

  function workbookToBlob(wb) {
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  async function performBackup({ escalaData, turnosState, dateISO, scale, analysis, promptIfMissing = true }) {
    const jsonName = `EscalaEP_Backup_${dateISO}.json`;
    const xlsxName = `EscalaEP_${dateISO}.xlsx`;
    const jsonContent = JSON.stringify({
      exportedAt: new Date().toISOString(),
      escalaData,
      turnosState
    }, null, 2);

    const wb = buildDayWorkbook(dateISO, scale, analysis);
    const xlsxBlob = workbookToBlob(wb);

    if (window.showDirectoryPicker) {
      let dirHandle = await getDirHandle();
      if (!dirHandle && promptIfMissing) {
        dirHandle = await pickBackupDirectory();
      }
      if (dirHandle) {
        const ok = await verifyPermission(dirHandle, true);
        if (ok) {
          await writeFileToDir(dirHandle, jsonName, jsonContent);
          await writeFileToDir(dirHandle, xlsxName, xlsxBlob);
          const meta = loadMeta();
          meta.lastBackupDate = dateISO;
          saveMeta(meta);
          return { mode: 'folder', folderName: dirHandle.name, files: [jsonName, xlsxName] };
        }
      }
    }

    XLSX.writeFile(wb, xlsxName);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([jsonContent], { type: 'application/json' }));
    a.download = jsonName;
    a.click();
    return { mode: 'download', files: [jsonName, xlsxName] };
  }

  function exportExcelOnly(dateISO, scale, analysis) {
    const wb = buildDayWorkbook(dateISO, scale, analysis);
    XLSX.writeFile(wb, `EscalaEP_${dateISO}.xlsx`);
  }

  global.EscalaBackup = {
    loadMeta,
    saveMeta,
    getDirHandle,
    pickBackupDirectory,
    performBackup,
    exportExcelOnly
  };
})(window);
