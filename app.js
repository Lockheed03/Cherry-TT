(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const THEME_KEY = 'weekwise-mobile-theme';
  const SELECTED_WEEK_KEY = 'weekwise-static-week';
  const DAY_NAMES = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const DAY_SHORT = ['MON','TUE','WED','THU','FRI','SAT','SUN'];
  const state = { timetable: null, selectedWeek: 0 };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  }
  function text(value) { return value === null || value === undefined ? '' : String(value).trim(); }
  function isoDate(year, month, day) { return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`; }
  function dateToIso(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return isoDate(value.getFullYear(), value.getMonth()+1, value.getDate());
    if (typeof value === 'number' && Number.isFinite(value) && window.XLSX?.SSF) {
      const parsed = window.XLSX.SSF.parse_date_code(value);
      if (!parsed) return null;
      return isoDate(parsed.y, parsed.m, parsed.d);
    }
    const raw = text(value);
    if (!raw) return null;
    let match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) return isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
    match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (match) return isoDate(Number(match[3]), Number(match[2]), Number(match[1]));
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : isoDate(parsed.getFullYear(), parsed.getMonth()+1, parsed.getDate());
  }
  function utcDate(iso) { return new Date(`${iso}T00:00:00Z`); }
  function toIso(date) { return isoDate(date.getUTCFullYear(), date.getUTCMonth()+1, date.getUTCDate()); }
  function addDays(iso, count) { const date = utcDate(iso); date.setUTCDate(date.getUTCDate()+count); return toIso(date); }
  function mondayOf(iso) { const date = utcDate(iso); date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7)); return toIso(date); }
  function formatDate(iso, options = { day:'2-digit', month:'short' }) {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone:'UTC' }).format(utcDate(iso));
  }
  function formatWeekRange(weekStart) {
    const weekEnd = addDays(weekStart, 6);
    return `${formatDate(weekStart,{month:'short',day:'numeric'})} – ${formatDate(weekEnd,{month:'short',day:'numeric',year:'numeric'})}`;
  }
  function todayIso() {
    const now = new Date();
    return isoDate(now.getFullYear(), now.getMonth()+1, now.getDate());
  }
  function chooseInitialWeek(weeks) {
    const today = todayIso();
    const current = weeks.findIndex((week) => today >= week.weekStart && today <= addDays(week.weekStart,6));
    if (current >= 0) return current;
    const upcoming = weeks.findIndex((week) => week.weekStart > today);
    return upcoming >= 0 ? upcoming : Math.max(0, weeks.length-1);
  }
  function normaliseDayName(value, date) {
    const found = DAY_NAMES.find((day) => day.toLowerCase() === text(value).toLowerCase());
    return found || DAY_NAMES[(utcDate(date).getUTCDay()+6)%7];
  }

  function findHeaderRow(rows) {
    return rows.findIndex((row) => {
      const values = row.map((item) => text(item).toLowerCase());
      return values.includes('week') && values.includes('date') && values.includes('day');
    });
  }
  function parseWorkbook(workbook, fileName) {
    let chosen = null;
    for (const sheetName of workbook.SheetNames) {
      const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header:1, raw:true, defval:'', blankrows:false });
      const headerIndex = findHeaderRow(rows);
      if (headerIndex >= 0) { chosen = { sheetName, rows, headerIndex }; break; }
    }
    if (!chosen) throw new Error('The workbook does not contain the expected Week, Date and Day headings.');

    const { rows, headerIndex, sheetName } = chosen;
    const header = rows[headerIndex].map(text);
    const weekIndex = header.findIndex((value) => value.toLowerCase() === 'week');
    const dateIndex = header.findIndex((value) => value.toLowerCase() === 'date');
    const dayIndex = header.findIndex((value) => value.toLowerCase() === 'day');
    const notesIndex = header.findIndex((value) => value.toLowerCase() === 'notes');
    const timeColumns = header.map((label,index) => ({label,index}))
      .filter(({label,index}) => index > dayIndex && index !== notesIndex && Boolean(label));
    if (!timeColumns.length) throw new Error('No class-time columns were found in the workbook.');

    const title = text(rows[0]?.[0]) || 'My timetable';
    const subtitle = text(rows[1]?.[0]);
    const classroom = subtitle.match(/classroom\s+([^|]+)/i)?.[1]?.trim() || '';
    const groups = new Map();
    let previousWeekLabel = '';

    for (const row of rows.slice(headerIndex+1)) {
      const label = text(row[weekIndex]) || previousWeekLabel;
      if (label) previousWeekLabel = label;
      const date = dateToIso(row[dateIndex]);
      if (!date) continue;
      const weekStart = mondayOf(date);
      const key = label || weekStart;
      if (!groups.has(key)) groups.set(key, {key,label:label || `Week of ${formatDate(weekStart)}`,weekStart,byDate:new Map()});
      const cells = {};
      for (const column of timeColumns) cells[column.label] = text(row[column.index]);
      groups.get(key).byDate.set(date, {
        date,
        dayName:normaliseDayName(row[dayIndex],date),
        cells,
        notes:notesIndex >= 0 ? text(row[notesIndex]) : ''
      });
    }
    if (!groups.size) throw new Error('No usable dates were found in the Date column.');

    const weeks = Array.from(groups.values()).map((group) => ({
      key:group.key,
      label:group.label,
      weekStart:group.weekStart,
      days:Array.from({length:7},(_,index) => group.byDate.get(addDays(group.weekStart,index)) || null)
    })).sort((a,b) => a.weekStart.localeCompare(b.weekStart));

    return {
      title,
      classroom,
      timeSlots:timeColumns.map((column) => column.label),
      weeks,
      fileName,
      sheetName
    };
  }

  function typeOf(value) {
    const valueLower = text(value).toLowerCase();
    if (!valueLower) return 'empty';
    if (/holiday|weekly off/.test(valueLower)) return 'holiday';
    if (valueLower.includes('lunch')) return 'lunch';
    if (/(exam|conclave|workshop|guest session|commencement)/i.test(valueLower)) return 'event';
    const known = {
      eb:'blue', ermir:'gold', ihrm:'green', hrc:'orange',
      'pt&t':'purple', 'pt&t-bhajan sir':'purple', b2b:'cyan', photography:'rose',
      mlai:'purple', inb:'blue', valu:'gold', dvvs:'cyan'
    };
    if (known[valueLower]) return known[valueLower];
    const tones = ['blue','gold','green','orange','purple','cyan','rose'];
    let hash = 0;
    for (const char of valueLower) hash = (hash + char.charCodeAt(0)) % 997;
    return tones[hash % tones.length];
  }
  function allDaySpecial(day) {
    if (!day) return '';
    return Object.values(day.cells).find((value) => /holiday|weekly off/i.test(value)) || '';
  }
  function weekMatrix(week, slots) {
    return slots.map((slot) => week.days.map((day) => day ? (allDaySpecial(day) || day.cells[slot] || '') : ''));
  }
  function timeParts(slot) {
    const normal = text(slot).replace(/\./g,':').replace(/\s+/g,'');
    const parts = normal.split(/\s*[-–]\s*/);
    return parts.length === 2
      ? `<span class="time-start">${escapeHtml(parts[0])}</span><span class="time-end">${escapeHtml(parts[1])}</span>`
      : escapeHtml(normal);
  }
  function buildGridHtml(week, slots) {
    const matrix = weekMatrix(week,slots);
    const occupied = Array.from({length:slots.length},() => Array(7).fill(false));
    let html = '<thead><tr><th class="time-heading" scope="col">TIME</th>';
    for (let column=0;column<7;column++) {
      const date = addDays(week.weekStart,column);
      const isToday = date === todayIso();
      const missing = !week.days[column];
      html += `<th class="day-heading${isToday?' today':''}${missing?' missing':''}" scope="col"><span class="day-short">${DAY_SHORT[column]}</span><span class="day-number">${formatDate(date,{day:'2-digit'})}</span></th>`;
    }
    html += '</tr></thead><tbody>';

    for (let row=0;row<slots.length;row++) {
      html += '<tr>';
      html += `<th class="time-cell" scope="row">${timeParts(slots[row])}</th>`;
      for (let column=0;column<7;column++) {
        if (occupied[row][column]) continue;
        const value = matrix[row][column] || '';
        if (!value) {
          html += '<td class="schedule-cell tone-empty" aria-label="No class"></td>';
          continue;
        }
        const tone = typeOf(value);
        const canMergeAcross = ['lunch','holiday','event'].includes(tone);
        let colSpan = 1;
        if (canMergeAcross) {
          while (column+colSpan<7 && !occupied[row][column+colSpan] && matrix[row][column+colSpan]===value) colSpan++;
        }
        let rowSpan = 1;
        while (row+rowSpan<slots.length) {
          let same = true;
          for (let offset=0;offset<colSpan;offset++) {
            if (occupied[row+rowSpan][column+offset] || matrix[row+rowSpan][column+offset]!==value) { same=false; break; }
          }
          if (!same) break;
          rowSpan++;
        }
        for (let r=row;r<row+rowSpan;r++) for (let c=column;c<column+colSpan;c++) occupied[r][c]=true;
        const spans = `${rowSpan>1?` rowspan="${rowSpan}"`:''}${colSpan>1?` colspan="${colSpan}"`:''}`;
        const compactLabel = /^photography$/i.test(value) ? 'PHOTO' : (/^pt&t-bhajan sir$/i.test(value) ? 'PT&T' : value);
        html += `<td class="schedule-cell tone-${tone}"${spans} aria-label="${escapeHtml(value)}"><span class="cell-label" title="${escapeHtml(value)}">${escapeHtml(compactLabel)}</span></td>`;
      }
      html += '</tr>';
    }
    return html + '</tbody>';
  }
  function weekStats(week) {
    let classes = 0, special = 0;
    for (const day of week.days) {
      if (!day) continue;
      if (allDaySpecial(day)) { special++; continue; }
      for (const value of Object.values(day.cells)) {
        if (!value || typeOf(value)==='lunch') continue;
        if (['event','holiday'].includes(typeOf(value))) special++;
        else classes++;
      }
    }
    return {classes,special,days:week.days.filter(Boolean).length};
  }
  function getSubjects(week) {
    const found = new Map();
    for (const day of week.days) {
      if (!day || allDaySpecial(day)) continue;
      for (const value of Object.values(day.cells)) {
        if (!value || ['empty','lunch','holiday','event'].includes(typeOf(value))) continue;
        found.set(value,typeOf(value));
      }
    }
    return Array.from(found.entries()).sort((a,b) => a[0].localeCompare(b[0]));
  }
  function saveSelectedWeek() {
    try { localStorage.setItem(SELECTED_WEEK_KEY,state.timetable.weeks[state.selectedWeek]?.weekStart || ''); } catch (_) {}
  }
  function renderWeekChips() {
    const holder = $('weekChips');
    holder.innerHTML = state.timetable.weeks.map((week,index) => {
      const active = index===state.selectedWeek;
      const range = `${formatDate(week.weekStart,{day:'numeric',month:'short'})} – ${formatDate(addDays(week.weekStart,6),{day:'numeric',month:'short'})}`;
      const number = week.label.match(/Week\s+\d+/i)?.[0] || `Week ${index+1}`;
      return `<button type="button" class="week-chip${active?' active':''}" data-week-index="${index}" aria-current="${active?'date':'false'}"><span>${escapeHtml(number)}</span><small>${escapeHtml(range)}</small></button>`;
    }).join('');
    holder.querySelectorAll('[data-week-index]').forEach((button) => button.addEventListener('click',() => {
      state.selectedWeek = Number(button.dataset.weekIndex);
      renderWeek();
    }));
    const active = holder.querySelector('.week-chip.active');
    if (active) {
      const target = active.offsetLeft - (holder.clientWidth-active.clientWidth)/2;
      holder.scrollTo({left:Math.max(0,target),behavior:'smooth'});
    }
  }
  function renderWeek() {
    if (!state.timetable) return;
    const week = state.timetable.weeks[state.selectedWeek];
    if (!week) return;
    $('periodLabel').textContent = formatWeekRange(week.weekStart);
    $('weekSubline').textContent = `${week.label.match(/Week\s+\d+/i)?.[0] || `Week ${state.selectedWeek+1}`} of ${state.timetable.weeks.length} · ${week.days.filter(Boolean).length} of 7 days listed`;
    $('timetableGrid').innerHTML = buildGridHtml(week,state.timetable.timeSlots);

    const stats = weekStats(week);
    $('weekSummary').innerHTML = `<span class="legend-item"><span class="legend-dot" style="--legend:#35a5cc"></span>${stats.classes} class entries</span><span class="legend-item"><span class="legend-dot" style="--legend:#d6a34b"></span>${stats.special} events / holidays</span>`;
    const subjects = getSubjects(week);
    const colors = {blue:'#6e9fe0',gold:'#dab05e',green:'#69bb89',orange:'#da906c',purple:'#a88ae4',cyan:'#64c4d5',rose:'#dc89a6'};
    $('subjectLegend').innerHTML = subjects.length
      ? subjects.map(([name,tone]) => `<span class="legend-item"><span class="legend-dot" style="--legend:${colors[tone]||'#8c9ab1'}"></span>${escapeHtml(name)}</span>`).join('')
      : '<span class="legend-note">No classes listed for this week</span>';

    $('weekPrevious').disabled = state.selectedWeek===0;
    $('weekNext').disabled = state.selectedWeek===state.timetable.weeks.length-1;
    renderWeekChips();
    saveSelectedWeek();
  }
  function setSelectedWeek(nextIndex) {
    if (!state.timetable) return;
    const bounded = Math.max(0,Math.min(state.timetable.weeks.length-1,nextIndex));
    if (bounded===state.selectedWeek) return;
    state.selectedWeek = bounded;
    renderWeek();
  }
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('app')?.setAttribute('data-theme',theme);
    const button = $('themeToggle');
    if (button) {
      button.innerHTML = theme==='dark'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.8 13A8.5 8.5 0 0 1 11 3.2 8.6 8.6 0 1 0 20.8 13Z"/></svg>';
      button.setAttribute('aria-label',theme==='dark'?'Switch to light mode':'Switch to dark mode');
      button.title = theme==='dark'?'Light mode':'Dark mode';
    }
    try { localStorage.setItem(THEME_KEY,theme); } catch (_) {}
  }
  function initTheme() {
    let theme = 'dark';
    try { theme = localStorage.getItem(THEME_KEY) || 'dark'; } catch (_) {}
    setTheme(theme==='light'?'light':'dark');
  }
  function showError(message) {
    $('loadState').hidden = true;
    $('loadError').hidden = false;
    $('loadErrorText').textContent = message;
    $('weekPanel').hidden = true;
    $('weekNavigation').hidden = true;
  }
  function showTimetable(timetable) {
    state.timetable = timetable;
    const weeks = timetable.weeks;
    let chosen = chooseInitialWeek(weeks);
    let remembered = '';
    try { remembered = localStorage.getItem(SELECTED_WEEK_KEY) || ''; } catch (_) {}
    const today = todayIso();
    const currentIndex = weeks.findIndex((week) => today>=week.weekStart && today<=addDays(week.weekStart,6));
    const rememberedIndex = weeks.findIndex((week) => week.weekStart===remembered);
    // Default to the real current week when the schedule covers today.
    // Outside the semester, restore the last week the user browsed to.
    if (currentIndex<0 && rememberedIndex>=0) chosen = rememberedIndex;
    state.selectedWeek = chosen;
    $('classroomLabel').textContent = timetable.classroom ? `TERM V · ROOM ${timetable.classroom}` : 'TERM V · PERSONAL TIMETABLE';
    $('loadState').hidden = true;
    $('loadError').hidden = true;
    $('weekPanel').hidden = false;
    $('weekNavigation').hidden = false;
    renderWeek();
  }
  async function loadStaticWorkbook() {
    $('loadState').hidden = false;
    $('loadError').hidden = true;
    $('weekPanel').hidden = true;
    $('weekNavigation').hidden = true;
    $('loadState').querySelector('span:last-child').textContent = 'Preparing your timetable…';
    try {
      const timetable = window.WEEKWISE_STATIC_DATA;
      if (!timetable || !Array.isArray(timetable.weeks) || !Array.isArray(timetable.timeSlots)) {
        throw new Error('The timetable data file is missing or could not be read. Keep timetable-data.js in the same folder as index.html.');
      }
      if (!timetable.weeks.length || !timetable.timeSlots.length) {
        throw new Error('The timetable data file does not contain any weeks or time slots.');
      }
      showTimetable(timetable);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'An unexpected error occurred while loading the timetable.');
    }
  }
  function bindSwipeNavigation() {
    const panel = $('weekPanel');
    let startX = 0;
    let startY = 0;
    panel.addEventListener('touchstart',(event) => {
      const touch = event.changedTouches[0];
      startX = touch.clientX;
      startY = touch.clientY;
    },{passive:true});
    panel.addEventListener('touchend',(event) => {
      const touch = event.changedTouches[0];
      const deltaX = touch.clientX-startX;
      const deltaY = touch.clientY-startY;
      if (Math.abs(deltaX)>55 && Math.abs(deltaX)>Math.abs(deltaY)*1.25) {
        setSelectedWeek(state.selectedWeek+(deltaX<0?1:-1));
      }
    },{passive:true});
  }
  function registerWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      window.addEventListener('load',() => navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('Offline support could not be enabled:',error)));
    }
  }
  function setupHome() {
    $('themeToggle').addEventListener('click',() => setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));
    $('weekPrevious').addEventListener('click',() => setSelectedWeek(state.selectedWeek-1));
    $('weekNext').addEventListener('click',() => setSelectedWeek(state.selectedWeek+1));
    $('retryLoad').addEventListener('click',loadStaticWorkbook);
    bindSwipeNavigation();
    loadStaticWorkbook();
  }

  initTheme();
  registerWorker();
  setupHome();

  // Exposed for lightweight local validation. The Excel file is a bundled source asset;
  // timetable-data.js contains the static data generated from it.
  window.Weekwise = {buildGridHtml,weekStats,formatWeekRange,loadStaticWorkbook};
})();
