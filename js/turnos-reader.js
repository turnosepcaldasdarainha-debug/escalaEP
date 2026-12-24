/* Horas EP — Motor de Leitura de Escalas e Trocas da Turnos EP (v1.4.2) */
(function (global) {
  'use strict';

  const CYCLE_SEQUENCE = ['T0', 'O', 'T1', 'T2', 'T3', 'O'];
  const WORK_SHIFT_CODES = ['T0', 'T1', 'T2', 'T3'];
  const ABSENCE_SCHEDULE_CODES = ['A', 'F', 'AS', 'DC', 'GF', 'GT', 'PAT'];
  const CORE_SHIFT_KEYS = ['T0', 'T1', 'T2', 'T3', 'DIURNO', 'O', 'F', 'A', 'AS', 'DC', 'GF', 'GT', 'O +SE', 'PAT'];

  const V2_TO_V3_MAP = { F: 'O', FER: 'F', FLT: 'A' };
  function normalizeV3State(rawState) {
    if (!rawState || typeof rawState !== 'object') {
      return { elements: [], guests: [], schedules: [], swapRules: [], manualOverrides: {}, userPrefs: {}, shiftSchemaVersion: 3 };
    }
    if (Number(rawState.shiftSchemaVersion || 1) >= 3) return rawState;
    const mapCode = (c) => {
      const u = String(c || '').trim().toUpperCase();
      return V2_TO_V3_MAP[u] || u;
    };
    const schedules = Array.isArray(rawState.schedules)
      ? rawState.schedules.map((sch) => {
          if (!sch || typeof sch !== 'object') return sch;
          const rawIdx = String(sch.startCycleIndex ?? '').trim().toUpperCase();
          if (rawIdx === 'FER') return { ...sch, startCycleIndex: 'F' };
          if (rawIdx === 'FLT') return { ...sch, startCycleIndex: 'A' };
          return sch;
        })
      : [];
    const manualOverrides = {};
    if (rawState.manualOverrides && typeof rawState.manualOverrides === 'object') {
      Object.keys(rawState.manualOverrides).forEach((mk) => {
        const arr = rawState.manualOverrides[mk];
        manualOverrides[mk] = Array.isArray(arr)
          ? arr.map((it) => (it && typeof it === 'object' ? { ...it, code: mapCode(it.code) } : it))
          : arr;
      });
    }
    return { ...rawState, shiftSchemaVersion: 3, schedules, manualOverrides };
  }

  function parseDateISO(iso) {
    const [y, m, d] = String(iso || '').split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }

  function formatDateISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function diffDays(isoStart, isoEnd) {
    const a = parseDateISO(isoStart);
    const b = parseDateISO(isoEnd);
    return Math.round((b - a) / 86400000);
  }

  function addDaysISO(iso, days) {
    const d = parseDateISO(iso);
    d.setDate(d.getDate() + days);
    return formatDateISO(d);
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function getEasterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  const holidaysCache = {};
  function getHolidayName(dateISO) {
    const year = Number(String(dateISO).slice(0, 4));
    if (!holidaysCache[year]) {
      const map = {
        [`${year}-01-01`]: 'Ano Novo',
        [`${year}-04-25`]: 'Dia da Liberdade',
        [`${year}-05-01`]: 'Dia do Trabalhador',
        [`${year}-06-10`]: 'Dia de Portugal',
        [`${year}-08-15`]: 'Assunção de Nossa Senhora',
        [`${year}-10-05`]: 'Implantação da República',
        [`${year}-11-01`]: 'Todos os Santos',
        [`${year}-12-01`]: 'Restauração da Independência',
        [`${year}-12-08`]: 'Imaculada Conceição',
        [`${year}-12-25`]: 'Natal'
      };
      const easter = getEasterSunday(year);
      const easterISO = formatDateISO(easter);
      map[addDaysISO(easterISO, -47)] = 'Carnaval';
      map[addDaysISO(easterISO, -2)] = 'Sexta-feira Santa';
      map[easterISO] = 'Páscoa';
      map[addDaysISO(easterISO, 60)] = 'Corpo de Deus';
      holidaysCache[year] = map;
    }
    return holidaysCache[year][dateISO] || null;
  }

  function isWeekendOrHolidayDate(dateISO) {
    if (!dateISO) return false;
    const dObj = parseDateISO(dateISO);
    const dow = dObj.getDay();
    if (dow === 0 || dow === 6) return true;
    return Boolean(getHolidayName(dateISO));
  }

  function isAbsenceScheduleCode(code) {
    const c = String(code || '').trim().toUpperCase();
    return ABSENCE_SCHEDULE_CODES.includes(c);
  }

  function parseShiftCodesList(codeStr) {
    if (!codeStr) return [];
    const clean = String(codeStr).split('|')[0].trim().toUpperCase();
    if (!clean || clean === 'O' || clean === 'O +SE' || clean === 'AUTO') return [];
    return clean.split('+').map((c) => c.trim()).filter((c) => WORK_SHIFT_CODES.includes(c));
  }

  function getFirstAndLastName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return parts[0] || '';
    return `${parts[0]} ${parts[parts.length - 1]}`;
  }

  function getHabitualName(el) {
    if (!el) return '';
    const sn = String(el.scaleName || '').trim();
    if (sn) return sn;
    return getFirstAndLastName(el.name || '');
  }

  function createTurnosReader(turnosState) {
    const state = normalizeV3State(turnosState);

    const elementsById = new Map();
    (Array.isArray(state.elements) ? state.elements : []).forEach((el) => {
      if (el && el.id !== undefined) elementsById.set(Number(el.id), el);
    });

    function getElementById(id) {
      return elementsById.get(Number(id)) || null;
    }

    // Apenas trocas autorizadas/aprovadas entram na contabilização oficial de horas
    function isRuleApproved(rule) {
      if (!rule) return false;
      const st = rule.status || 'approved';
      return st === 'approved';
    }

    function hasManualBaseOverrideOnDate(elementId, dateISO) {
      const mk = `${dateISO}|${elementId}`;
      const raw = state.manualOverrides && state.manualOverrides[mk];
      if (!Array.isArray(raw)) return false;
      if (raw.length === 0) return true;
      return raw.some((it) => it && (CORE_SHIFT_KEYS.includes(it.code) || Boolean(it.baseOverridden)));
    }

    function getManualItemsForElement(elementId, dateISO) {
      const mk = `${dateISO}|${elementId}`;
      const raw = state.manualOverrides && state.manualOverrides[mk];
      if (!Array.isArray(raw)) return null;
      if (!hasManualBaseOverrideOnDate(elementId, dateISO)) return null;
      return raw
        .filter((it) => it && CORE_SHIFT_KEYS.includes(String(it.code || '').toUpperCase()))
        .map((it) => ({ ...it, code: String(it.code).toUpperCase(), isManual: true }));
    }

    const ABSENCE_LABELS = {
      A: 'Ausência',
      F: 'Férias',
      AS: 'Ativ. Sindical',
      DC: 'Descanso Compensatório',
      GF: 'Gozo Feriado',
      GT: 'Gozo Tolerância',
      PAT: 'Plano Anual de Tiro'
    };

    function getAbsenceScheduleOnDate(elementId, dateISO) {
      const elId = Number(elementId);
      const manual = getManualItemsForElement(elId, dateISO);
      if (manual !== null) {
        for (const ac of ABSENCE_SCHEDULE_CODES) {
          const hit = manual.find((it) => it.code === ac);
          if (hit) return { code: ac, label: ABSENCE_LABELS[ac] || ac, isManual: true };
        }
        return null;
      }
      const schedules = Array.isArray(state.schedules) ? state.schedules : [];
      for (let i = schedules.length - 1; i >= 0; i--) {
        const sch = schedules[i];
        if (Number(sch.elementId) !== elId) continue;
        if (dateISO >= sch.startDate && dateISO <= sch.endDate) {
          const code = String(sch.startCycleIndex ?? '').trim().toUpperCase();
          if (isAbsenceScheduleCode(code)) {
            return { code, label: ABSENCE_LABELS[code] || code, isManual: false };
          }
          return null;
        }
      }
      return null;
    }

    function hasSwapOverrideOnDate(elementId, dateISO) {
      const elId = Number(elementId);
      return (Array.isArray(state.swapRules) ? state.swapRules : []).some((rule) => {
        if (!isRuleApproved(rule)) return false;
        if (rule.category === 'certas') {
          if (dateISO < rule.startDate || dateISO > rule.endDate) return false;
          return Number(rule.elA) === elId || Number(rule.elB) === elId || Number(rule.elC) === elId;
        }
        if (rule.category === 'normal') {
          if (dateISO === rule.startDate || dateISO === rule.endDate) {
            return Number(rule.el1) === elId || Number(rule.el2) === elId;
          }
        }
        return false;
      });
    }

    function resolveScheduleEntryShiftCode(sch, dateISO) {
      if (!sch || !dateISO) return null;
      const rawCycle = String(sch.startCycleIndex ?? '').toUpperCase();
      if (isAbsenceScheduleCode(rawCycle)) return rawCycle;
      if (rawCycle === 'DIURNO') {
        return isWeekendOrHolidayDate(dateISO) ? 'O' : 'DIURNO';
      }
      const d = diffDays(sch.startDate, dateISO);
      const idx = mod(Number(sch.startCycleIndex) + d, 6);
      return CYCLE_SEQUENCE[idx];
    }

    function getExplicitBaseShift(elementId, dateISO) {
      const absence = getAbsenceScheduleOnDate(elementId, dateISO);
      if (absence) return absence.code;
      if (hasSwapOverrideOnDate(elementId, dateISO)) return null;

      const elId = Number(elementId);
      const schedules = Array.isArray(state.schedules) ? state.schedules : [];
      for (let i = schedules.length - 1; i >= 0; i--) {
        const sch = schedules[i];
        if (Number(sch.elementId) !== elId) continue;
        if (dateISO >= sch.startDate && dateISO <= sch.endDate) {
          return resolveScheduleEntryShiftCode(sch, dateISO);
        }
      }
      return null;
    }

    function getEffectiveBaseShift(elementId, dateISO) {
      const explicit = getExplicitBaseShift(elementId, dateISO);
      if (explicit !== null) return explicit;

      const elId = Number(elementId);
      const swapRules = Array.isArray(state.swapRules) ? state.swapRules : [];
      for (let i = swapRules.length - 1; i >= 0; i--) {
        const rule = swapRules[i];
        if (!isRuleApproved(rule) || rule.category !== 'certas') continue;
        if (dateISO < rule.startDate || dateISO > rule.endDate) continue;

        let startIdx = null;
        if (Number(rule.elA) === elId) startIdx = rule.elevador === '08-16' ? 2 : 4;
        else if (Number(rule.elB) === elId) startIdx = rule.elevador === '08-16' ? 4 : 2;
        else if (Number(rule.elC) === elId) startIdx = 0;

        if (startIdx !== null) {
          const d = diffDays(rule.startDate, dateISO);
          return CYCLE_SEQUENCE[mod(startIdx + d, 6)];
        }
      }
      return null;
    }

    function applyCertaRuleToItems(rule, elId, dateISO, currentItems) {
      const elA = Number(rule.elA);
      const elB = Number(rule.elB);
      const elC = Number(rule.elC);
      if (elId !== elA && elId !== elB && elId !== elC) return currentItems;

      let items = [];
      const d = diffDays(rule.startDate, dateISO);
      const phase = mod(d, 6);

      const objA = getElementById(elA);
      const objB = getElementById(elB);
      const objC = getElementById(elC);
      const nameA = objA ? getHabitualName(objA) : 'A';
      const nameB = objB ? getHabitualName(objB) : 'B';
      const nameC = objC ? getHabitualName(objC) : 'C';
      const curElObj = getElementById(elId);

      const setRestFromSwap = (noteText, coveringEl = null, ownerEl = curElObj, swappedShiftCode = '') => {
        items = [{
          code: 'O',
          swapped: false,
          swapFolga: true,
          swappedShiftCode: String(swappedShiftCode || '').toUpperCase(),
          doerEl: coveringEl || curElObj,
          ownerEl: ownerEl || curElObj,
          note: noteText
        }];
      };

      if (rule.subType === '1_2') {
        if (phase === 0) {
          if (elId === elA) setRestFromSwap(`Troca 1/2: Folga (${nameB} faz T3)`, objB, objA, 'T3');
          if (elId === elB) items = [
            { code: 'T1', swapped: false, note: '' },
            { code: 'T3', swapped: true, doerEl: objB, ownerEl: objA, note: `Troca 1/2: T1 próprio + T3 de ${nameA}` }
          ];
          if (elId === elC) items = [{ code: 'T0', swapped: false, note: '' }];
        } else if (phase === 1) {
          if (elId === elA) items = [{ code: 'T2', swapped: true, doerEl: objA, ownerEl: objB, note: `Troca 1/2: faz T2 de ${nameB}` }];
          if (elId === elB) setRestFromSwap(`Troca 1/2: Folga (${nameA} faz T2)`, objA, objB, 'T2');
          if (elId === elC) items = [{ code: 'O', swapped: false, note: '' }];
        } else if (phase === 2) {
          if (elId === elA) items = [{ code: 'T0', swapped: false, note: '' }];
          if (elId === elB) setRestFromSwap(`Troca 1/2: Folga (${nameC} faz T3)`, objC, objB, 'T3');
          if (elId === elC) items = [
            { code: 'T1', swapped: false, note: '' },
            { code: 'T3', swapped: true, doerEl: objC, ownerEl: objB, note: `Troca 1/2: T1 próprio + T3 de ${nameB}` }
          ];
        } else if (phase === 3) {
          if (elId === elA) items = [{ code: 'O', swapped: false, note: '' }];
          if (elId === elB) items = [{ code: 'T2', swapped: true, doerEl: objB, ownerEl: objC, note: `Troca 1/2: faz T2 de ${nameC}` }];
          if (elId === elC) setRestFromSwap(`Troca 1/2: Folga (${nameB} faz T2)`, objB, objC, 'T2');
        } else if (phase === 4) {
          if (elId === elA) items = [
            { code: 'T1', swapped: false, note: '' },
            { code: 'T3', swapped: true, doerEl: objA, ownerEl: objC, note: `Troca 1/2: T1 próprio + T3 de ${nameC}` }
          ];
          if (elId === elB) items = [{ code: 'T0', swapped: false, note: '' }];
          if (elId === elC) setRestFromSwap(`Troca 1/2: Folga (${nameA} faz T3)`, objA, objC, 'T3');
        } else if (phase === 5) {
          if (elId === elA) setRestFromSwap(`Troca 1/2: Folga (${nameC} faz T2)`, objC, objA, 'T2');
          if (elId === elB) items = [{ code: 'O', swapped: false, note: '' }];
          if (elId === elC) items = [{ code: 'T2', swapped: true, doerEl: objC, ownerEl: objA, note: `Troca 1/2: faz T2 de ${nameA}` }];
        }
      } else if (rule.subType === '2_4') {
        const elev = rule.elevador || '16-00';
        if (elev === '16-00' || elev === '00-08') {
          if (phase === 0) {
            if (elId === elA) items = [{ code: 'T0', swapped: true, doerEl: objA, ownerEl: objC, note: `Troca 2/4: faz T0 de ${nameC}` }];
            if (elId === elB) items = [
              { code: 'T1', swapped: false, note: '' },
              { code: 'T3', swapped: true, doerEl: objB, ownerEl: objA, note: `Troca 2/4: T1 próprio + T3 de ${nameA}` }
            ];
            if (elId === elC) setRestFromSwap(`Troca 2/4: Folga (${nameA} faz T0)`, objA, objC, 'T0');
          } else if (phase === 1) {
            if (elId === elA) items = [{ code: 'O', swapped: false, note: '' }];
            if (elId === elB) items = [{ code: 'T2', swapped: false, note: '' }];
            if (elId === elC) items = [{ code: 'O', swapped: false, note: '' }];
          } else if (phase === 2) {
            if (elId === elA) setRestFromSwap(`Troca 2/4: Folga (${nameB} faz T0)`, objB, objA, 'T0');
            if (elId === elB) items = [{ code: 'T0', swapped: true, doerEl: objB, ownerEl: objA, note: `Troca 2/4: faz T0 de ${nameA}` }];
            if (elId === elC) items = [
              { code: 'T1', swapped: false, note: '' },
              { code: 'T3', swapped: true, doerEl: objC, ownerEl: objB, note: `Troca 2/4: T1 próprio + T3 de ${nameB}` }
            ];
          } else if (phase === 3) {
            if (elId === elA) items = [{ code: 'O', swapped: false, note: '' }];
            if (elId === elB) items = [{ code: 'O', swapped: false, note: '' }];
            if (elId === elC) items = [{ code: 'T2', swapped: false, note: '' }];
          } else if (phase === 4) {
            if (elId === elA) items = [
              { code: 'T1', swapped: false, note: '' },
              { code: 'T3', swapped: true, doerEl: objA, ownerEl: objC, note: `Troca 2/4: T1 próprio + T3 de ${nameC}` }
            ];
            if (elId === elB) setRestFromSwap(`Troca 2/4: Folga (${nameC} faz T0)`, objC, objB, 'T0');
            if (elId === elC) items = [{ code: 'T0', swapped: true, doerEl: objC, ownerEl: objB, note: `Troca 2/4: faz T0 de ${nameB}` }];
          } else if (phase === 5) {
            if (elId === elA) items = [{ code: 'T2', swapped: false, note: '' }];
            if (elId === elB) items = [{ code: 'O', swapped: false, note: '' }];
            if (elId === elC) items = [{ code: 'O', swapped: false, note: '' }];
          }
        } else if (elev === '08-16') {
          if (phase === 0) {
            if (elId === elA) setRestFromSwap(`Troca 2/4: Folga (${nameB} faz T1)`, objB, objA, 'T1');
            if (elId === elB) items = [
              { code: 'T1', swapped: true, doerEl: objB, ownerEl: objA, note: `Troca 2/4: T1 de ${nameA} + T3 próprio` },
              { code: 'T3', swapped: false, note: '' }
            ];
            if (elId === elC) items = [{ code: 'T0', swapped: false, note: '' }];
          } else if (phase === 1) {
            if (elId === elA) setRestFromSwap(`Troca 2/4: Folga (${nameB} faz T2)`, objB, objA, 'T2');
            if (elId === elB) items = [{ code: 'T2', swapped: true, doerEl: objB, ownerEl: objA, note: `Troca 2/4: faz T2 de ${nameA}` }];
            if (elId === elC) items = [{ code: 'O', swapped: false, note: '' }];
          } else if (phase === 2) {
            if (elId === elA) items = [
              { code: 'T1', swapped: true, doerEl: objA, ownerEl: objC, note: `Troca 2/4: T1 de ${nameC} + T3 próprio` },
              { code: 'T3', swapped: false, note: '' }
            ];
            if (elId === elB) items = [{ code: 'T0', swapped: false, note: '' }];
            if (elId === elC) setRestFromSwap(`Troca 2/4: Folga (${nameA} faz T1)`, objA, objC, 'T1');
          } else if (phase === 3) {
            if (elId === elA) items = [{ code: 'T2', swapped: true, doerEl: objA, ownerEl: objC, note: `Troca 2/4: faz T2 de ${nameC}` }];
            if (elId === elB) items = [{ code: 'O', swapped: false, note: '' }];
            if (elId === elC) setRestFromSwap(`Troca 2/4: Folga (${nameA} faz T2)`, objA, objC, 'T2');
          } else if (phase === 4) {
            if (elId === elA) items = [{ code: 'T0', swapped: false, note: '' }];
            if (elId === elB) setRestFromSwap(`Troca 2/4: Folga (${nameC} faz T1)`, objC, objB, 'T1');
            if (elId === elC) items = [
              { code: 'T1', swapped: true, doerEl: objC, ownerEl: objB, note: `Troca 2/4: T1 de ${nameB} + T3 próprio` },
              { code: 'T3', swapped: false, note: '' }
            ];
          } else if (phase === 5) {
            if (elId === elA) items = [{ code: 'O', swapped: false, note: '' }];
            if (elId === elB) setRestFromSwap(`Troca 2/4: Folga (${nameC} faz T2)`, objC, objB, 'T2');
            if (elId === elC) items = [{ code: 'T2', swapped: true, doerEl: objC, ownerEl: objB, note: `Troca 2/4: faz T2 de ${nameB}` }];
          }
        } else if (elev === '08-19') {
          const baseCode = CYCLE_SEQUENCE[mod((elId === elA ? 4 : elId === elB ? 2 : 0) + d, 6)];
          items = [{ code: baseCode, swapped: false, note: '' }];
          const addSwappedShift = (code, noteText, ownerEl) => {
            items = items.filter((it) => it.code !== 'O');
            items.unshift({ code, swapped: true, doerEl: curElObj, ownerEl, note: noteText });
          };
          if (phase === 0) {
            if (elId === elA) setRestFromSwap(`Troca 2/4: ${nameB} faz T2`, objB, objA, 'T2');
            if (elId === elB) addSwappedShift('T2', `Troca 2/4: faz T2 de ${nameA}`, objA);
          } else if (phase === 1) {
            if (elId === elC) setRestFromSwap(`Troca 2/4: ${nameA} faz T1`, objA, objC, 'T1');
            if (elId === elA) addSwappedShift('T1', `Troca 2/4: faz T1 de ${nameC}`, objC);
          } else if (phase === 2) {
            if (elId === elC) setRestFromSwap(`Troca 2/4: ${nameA} faz T2`, objA, objC, 'T2');
            if (elId === elA) addSwappedShift('T2', `Troca 2/4: faz T2 de ${nameC}`, objC);
          } else if (phase === 3) {
            if (elId === elB) setRestFromSwap(`Troca 2/4: ${nameC} faz T1`, objC, objB, 'T1');
            if (elId === elC) addSwappedShift('T1', `Troca 2/4: faz T1 de ${nameB}`, objB);
          } else if (phase === 4) {
            if (elId === elB) setRestFromSwap(`Troca 2/4: ${nameC} faz T2`, objC, objB, 'T2');
            if (elId === elC) addSwappedShift('T2', `Troca 2/4: faz T2 de ${nameB}`, objB);
          } else if (phase === 5) {
            if (elId === elA) setRestFromSwap(`Troca 2/4: ${nameB} faz T1`, objB, objA, 'T1');
            if (elId === elB) addSwappedShift('T1', `Troca 2/4: faz T1 de ${nameA}`, objA);
          }
        }
      }
      return items;
    }

    function getItemsBeforeNormalSwaps(elementId, dateISO) {
      const elId = Number(elementId);
      const manual = getManualItemsForElement(elId, dateISO);
      const swapRules = Array.isArray(state.swapRules) ? state.swapRules : [];
      const hasCertasOnDate = swapRules.some((rule) =>
        rule && rule.category === 'certas' && isRuleApproved(rule) &&
        dateISO >= rule.startDate && dateISO <= rule.endDate &&
        [Number(rule.elA), Number(rule.elB), Number(rule.elC)].includes(elId)
      );

      let items;
      let manualWorkItems = [];
      if (manual !== null) {
        if (manual.some((it) => isAbsenceScheduleCode(it.code))) {
          return manual.map((it) => ({ ...it }));
        }
        manualWorkItems = manual.filter((it) => WORK_SHIFT_CODES.includes(it.code));
        const manualOnlyFolga = manualWorkItems.length === 0 && manual.some((it) => it.code === 'O');
        if (!hasCertasOnDate && (manualOnlyFolga || manual.length === 0)) {
          return manual.map((it) => ({ ...it }));
        }
        if (!hasCertasOnDate) {
          items = manual.map((it) => ({ ...it }));
        } else {
          const baseCode = getEffectiveBaseShift(elId, dateISO);
          items = baseCode ? [{ code: baseCode, swapped: false, note: '' }] : [];
        }
      } else {
        const baseCode = getEffectiveBaseShift(elId, dateISO);
        items = baseCode ? [{ code: baseCode, swapped: false, note: '' }] : [];
      }

      for (const rule of swapRules) {
        if (!isRuleApproved(rule) || rule.category !== 'certas') continue;
        if (dateISO < rule.startDate || dateISO > rule.endDate) continue;
        items = applyCertaRuleToItems(rule, elId, dateISO, items);
      }

      if (hasCertasOnDate && manualWorkItems.length > 0) {
        const certasCodes = new Set(items.filter((it) => WORK_SHIFT_CODES.includes(it.code)).map((it) => it.code));
        const keptManualWork = manualWorkItems
          .filter((mw) => !certasCodes.has(mw.code))
          .map((mw) => ({ ...mw, swapped: true, note: mw.note || 'Turno avulso' }));
        items = [...keptManualWork, ...items.filter((it) => it.code !== 'O')];
      }

      return items;
    }

    function ensureElementHasOwnBaseShiftOnDate(items, elId, dateISO, excludeCode = null) {
      if (items.some((it) => WORK_SHIFT_CODES.includes(it.code))) return items;
      if (getManualItemsForElement(elId, dateISO) !== null) return items;
      const schedules = Array.isArray(state.schedules) ? state.schedules : [];
      for (let i = schedules.length - 1; i >= 0; i--) {
        const sch = schedules[i];
        if (Number(sch.elementId) !== elId) continue;
        if (dateISO >= sch.startDate && dateISO <= sch.endDate) {
          if (isAbsenceScheduleCode(sch.startCycleIndex)) continue;
          const baseCode = resolveScheduleEntryShiftCode(sch, dateISO);
          if ((WORK_SHIFT_CODES.includes(baseCode) || baseCode === 'DIURNO') && baseCode !== excludeCode) {
            return [{ code: baseCode, swapped: false, note: '' }];
          }
        }
      }
      return items;
    }

    function getComputedDayItemsForElement(elementId, dateISO) {
      const elId = Number(elementId);
      const manualToday = getManualItemsForElement(elId, dateISO);
      if (manualToday !== null && manualToday.some((it) => isAbsenceScheduleCode(it.code))) {
        return manualToday.map((it) => ({ ...it }));
      }
      let items = getItemsBeforeNormalSwaps(elId, dateISO).map((it) => ({ ...it }));
      const swapRules = Array.isArray(state.swapRules) ? state.swapRules : [];

      for (const rule of swapRules) {
        if (!isRuleApproved(rule) || rule.category !== 'normal') continue;
        const el1 = Number(rule.el1);
        const el2 = Number(rule.el2);
        if (elId !== el1 && elId !== el2) continue;

        const e1Obj = getElementById(el1);
        const e2Obj = getElementById(el2);
        const name1 = e1Obj ? getHabitualName(e1Obj) : 'El.1';
        const name2 = e2Obj ? getHabitualName(e2Obj) : 'El.2';

        const dataTroca = rule.startDate;
        const dataDestroca = rule.endDate;
        const turnoEl1 = rule.shiftCode1 || rule.shiftCode;
        const shift1CodesList = parseShiftCodesList(turnoEl1);

        const rawShift2 = String(rule.shiftCode2 || rule.shiftCode || '');
        const [turnoEl2Clean, shift2Source] = rawShift2.includes('|')
          ? rawShift2.split('|')
          : [rawShift2, (dataTroca === dataDestroca ? 'TROCA' : 'DESTROCA')];
        const shift2CodesList = parseShiftCodesList(turnoEl2Clean);
        const isSameDayAccumulation = Boolean(dataDestroca && (shift2Source === 'TROCA' || dataTroca === dataDestroca));

        const replaceCededWithFolgaOrCard = (codesList, doerObj, ownerObj, doerNameStr, noteForFolga) => {
          const remaining = items.filter((it) => !(codesList.includes(it.code) && !it.isCededNormalCard));
          const hasOtherWork = remaining.some((it) => WORK_SHIFT_CODES.includes(it.code) && !it.isCededNormalCard);
          if (!hasOtherWork) {
            items = [{
              code: 'O',
              swapped: false,
              swapFolga: true,
              isNormalSwap: true,
              doerEl: doerObj || ownerObj,
              ownerEl: ownerObj,
              swappedShiftCode: codesList.join('+'),
              note: noteForFolga
            }];
            return;
          }
          items = remaining.filter((it) => it.code !== 'O');
        };

        const hasSwapFolgaFromCerta = items.some((it) => it && it.swapFolga);

        if (isSameDayAccumulation) {
          if (dateISO === dataTroca && shift2CodesList.length > 0) {
            if (elId === el1) {
              if (!hasSwapFolgaFromCerta) {
                items = ensureElementHasOwnBaseShiftOnDate(items, elId, dateISO, shift2CodesList[0]);
              }
              items = items.filter((it) => it.code !== 'O');
              shift2CodesList.forEach((sc2) => {
                items.push({
                  code: sc2,
                  swapped: true,
                  isNormalSwap: true,
                  doerEl: e1Obj,
                  ownerEl: e2Obj,
                  note: `Acumula ${sc2} de ${name2}`
                });
              });
            } else if (elId === el2) {
              replaceCededWithFolgaOrCard(shift2CodesList, e1Obj, e2Obj, name1, `Troca: ${name1} faz ${shift2CodesList.join('+')}`);
            }
          }
        } else {
          if (dateISO === dataTroca && shift1CodesList.length > 0) {
            if (elId === el1) {
              replaceCededWithFolgaOrCard(shift1CodesList, e2Obj, e1Obj, name2, `Troca: ${name2} faz ${shift1CodesList.join('+')}`);
            } else if (elId === el2) {
              if (!hasSwapFolgaFromCerta) {
                items = ensureElementHasOwnBaseShiftOnDate(items, elId, dateISO, shift1CodesList[0]);
              }
              items = items.filter((it) => it.code !== 'O');
              shift1CodesList.forEach((sc1) => {
                const idxExisting = items.findIndex((it) => it.code === sc1 && !it.isCededNormalCard);
                if (idxExisting !== -1) {
                  items[idxExisting] = { ...items[idxExisting], swapped: true, isNormalSwap: true, doerEl: e2Obj, ownerEl: e1Obj, note: `Faz ${sc1} de ${name1}` };
                } else {
                  items.push({ code: sc1, swapped: true, isNormalSwap: true, doerEl: e2Obj, ownerEl: e1Obj, note: `Faz ${sc1} de ${name1}` });
                }
              });
            }
          }
          if (dataDestroca && dateISO === dataDestroca && shift2CodesList.length > 0) {
            if (elId === el1) {
              if (!hasSwapFolgaFromCerta) {
                items = ensureElementHasOwnBaseShiftOnDate(items, elId, dateISO, shift2CodesList[0]);
              }
              items = items.filter((it) => it.code !== 'O');
              shift2CodesList.forEach((sc2) => {
                items.push({ code: sc2, swapped: true, isNormalSwap: true, doerEl: e1Obj, ownerEl: e2Obj, note: `Destroca: faz ${sc2} de ${name2}` });
              });
            } else if (elId === el2) {
              replaceCededWithFolgaOrCard(shift2CodesList, e1Obj, e2Obj, name1, `Destroca: ${name1} faz ${shift2CodesList.join('+')}`);
            }
          }
        }
      }

      return items;
    }

    function getDayItemsForElement(elementId, dateISO) {
      const manualBaseToday = getManualItemsForElement(elementId, dateISO);
      // Se o Escalador fez override manual explícito neste dia, respeita-o sempre (mesmo havendo trocas)
      if (manualBaseToday !== null && manualBaseToday.some((it) => it && it.escaladorOverride)) {
        return manualBaseToday.filter(
          (it) => it && CORE_SHIFT_KEYS.includes(String(it.code || '').toUpperCase())
        );
      }
      const computedToday = getComputedDayItemsForElement(elementId, dateISO);
      const useComputedToday = manualBaseToday === null || hasSwapOverrideOnDate(elementId, dateISO);
      const list = useComputedToday ? computedToday : manualBaseToday;
      return (Array.isArray(list) ? list : []).filter(
        (it) => it && CORE_SHIFT_KEYS.includes(String(it.code || '').toUpperCase())
      );
    }

    function getOriginalDayItemsForElement(elementId, dateISO) {
      const elId = Number(elementId);
      const swapRules = Array.isArray(state.swapRules) ? state.swapRules : [];

      let baseCode = null;
      const schedules = Array.isArray(state.schedules) ? state.schedules : [];
      for (let i = schedules.length - 1; i >= 0; i--) {
        const sch = schedules[i];
        if (Number(sch.elementId) !== elId) continue;
        if (dateISO >= sch.startDate && dateISO <= sch.endDate) {
          baseCode = resolveScheduleEntryShiftCode(sch, dateISO);
          break;
        }
      }

      let items = baseCode ? [{ code: baseCode, swapped: false, note: '' }] : [];

      for (const rule of swapRules) {
        if (!isRuleApproved(rule) || rule.category !== 'certas') continue;
        if (dateISO < rule.startDate || dateISO > rule.endDate) continue;
        items = applyCertaRuleToItems(rule, elId, dateISO, items);
      }

      for (const rule of swapRules) {
        if (!isRuleApproved(rule) || rule.category !== 'normal') continue;
        const el1 = Number(rule.el1);
        const el2 = Number(rule.el2);
        if (elId !== el1 && elId !== el2) continue;

        const dataTroca = rule.startDate;
        const dataDestroca = rule.endDate;
        const shift1CodesList = parseShiftCodesList(rule.shiftCode1 || rule.shiftCode);
        const rawShift2 = String(rule.shiftCode2 || rule.shiftCode || '');
        const [turnoEl2Clean, shift2Source] = rawShift2.includes('|')
          ? rawShift2.split('|')
          : [rawShift2, (dataTroca === dataDestroca ? 'TROCA' : 'DESTROCA')];
        const shift2CodesList = parseShiftCodesList(turnoEl2Clean);
        const isSameDay = Boolean(dataDestroca && (shift2Source === 'TROCA' || dataTroca === dataDestroca));

        if (isSameDay && dateISO === dataTroca && shift2CodesList.length > 0) {
          if (elId === el1) {
            items = items.filter((it) => it.code !== 'O');
            shift2CodesList.forEach((sc2) => items.push({ code: sc2, swapped: true }));
          } else if (elId === el2) {
            items = items.filter((it) => !shift2CodesList.includes(it.code));
            if (items.length === 0) items = [{ code: 'O', swapFolga: true }];
          }
        } else {
          if (dateISO === dataTroca && shift1CodesList.length > 0) {
            if (elId === el1) {
              items = items.filter((it) => !shift1CodesList.includes(it.code));
              if (items.length === 0) items = [{ code: 'O', swapFolga: true }];
            } else if (elId === el2) {
              items = items.filter((it) => it.code !== 'O');
              shift1CodesList.forEach((sc1) => items.push({ code: sc1, swapped: true }));
            }
          }
          if (dataDestroca && dateISO === dataDestroca && shift2CodesList.length > 0) {
            if (elId === el1) {
              items = items.filter((it) => it.code !== 'O');
              shift2CodesList.forEach((sc2) => items.push({ code: sc2, swapped: true }));
            } else if (elId === el2) {
              items = items.filter((it) => !shift2CodesList.includes(it.code));
              if (items.length === 0) items = [{ code: 'O', swapFolga: true }];
            }
          }
        }
      }

      return items;
    }

    return {
      state,
      getElementById,
      getDayItemsForElement,
      getOriginalDayItemsForElement,
      getHolidayName,
      isWeekendOrHolidayDate
    };
  }

  global.HorasEPTurnosReader = {
    createTurnosReader,
    parseDateISO,
    formatDateISO,
    addDaysISO,
    diffDays,
    getHolidayName,
    isWeekendOrHolidayDate,
    getFirstAndLastName,
    getHabitualName
  };
})(window);
