/* Weekwise mobile reading experience. The original seven-day table remains intact for desktop. */
(() => {
  'use strict';

  const DATA = window.WEEKWISE_STATIC_DATA;
  if (!DATA || !Array.isArray(DATA.weeks) || !Array.isArray(DATA.timeSlots)) return;

  const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const DAY_SHORT = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const DAY_STORAGE_PREFIX = 'weekwise-mobile-day-';
  const STYLE_ID = 'weekwise-mobile-style';
  const VIEW_ID = 'weekwise-mobile-view';

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const clean = (value) => String(value ?? '').trim();
  const iso = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  const fromIso = (value) => new Date(`${value}T00:00:00Z`);
  const plusDays = (value, amount) => {
    const date = fromIso(value);
    date.setUTCDate(date.getUTCDate() + amount);
    return iso(date);
  };
  const todayIso = () => {
    const now = new Date();
    return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
  };
  const dateNumber = (value) => new Intl.DateTimeFormat('en-IN', { day: '2-digit', timeZone: 'UTC' }).format(fromIso(value));
  const dateLong = (value) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(fromIso(value));

  function toneOf(value) {
    const v = clean(value).toLowerCase();
    if (!v) return 'empty';
    if (/holiday|weekly off/.test(v)) return 'holiday';
    if (v.includes('lunch')) return 'lunch';
    if (/(exam|conclave|workshop|guest session|commencement)/i.test(v)) return 'event';
    const known = {
      eb: 'blue', ermir: 'gold', ihrm: 'green', hrc: 'orange',
      'pt&t': 'purple', 'pt&t-bhajan sir': 'purple', b2b: 'cyan', photography: 'rose',
      mlai: 'purple', inb: 'blue', valu: 'gold', dvvs: 'cyan'
    };
    if (known[v]) return known[v];
    const colors = ['blue', 'gold', 'green', 'orange', 'purple', 'cyan', 'rose'];
    let hash = 0;
    for (const char of v) hash = (hash + char.charCodeAt(0)) % 997;
    return colors[hash % colors.length];
  }

  function timeParts(slot) {
    const parts = clean(slot).replace(/\./g, ':').split(/\s*[-–]\s*/);
    return parts.length === 2 ? parts : [clean(slot), clean(slot)];
  }

  function dayHasClasses(day) {
    if (!day) return false;
    return Object.values(day.cells || {}).some((value) => {
      const tone = toneOf(value);
      return value && tone !== 'holiday' && tone !== 'lunch';
    });
  }

  function chooseDay(week) {
    const today = todayIso();
    if (today >= week.weekStart && today <= plusDays(week.weekStart, 6)) {
      const index = Math.round((fromIso(today) - fromIso(week.weekStart)) / 86400000);
      if (dayHasClasses(week.days[index])) return index;
    }
    const withClasses = week.days.findIndex(dayHasClasses);
    if (withClasses >= 0) return withClasses;
    const listed = week.days.findIndex(Boolean);
    return listed >= 0 ? listed : 0;
  }

  function selectedWeekIndex() {
    const active = document.querySelector('#weekChips .week-chip.active');
    const index = Number(active?.dataset.weekIndex);
    return Number.isInteger(index) && DATA.weeks[index] ? index : 0;
  }

  function weekDayStorageKey(week) {
    return DAY_STORAGE_PREFIX + week.weekStart;
  }

  function getRememberedDay(week) {
    try {
      const value = Number(localStorage.getItem(weekDayStorageKey(week)));
      if (Number.isInteger(value) && value >= 0 && value < 7 && week.days[value]) return value;
    } catch (_) { /* Storage is optional. */ }
    return chooseDay(week);
  }

  function rememberDay(week, index) {
    try { localStorage.setItem(weekDayStorageKey(week), String(index)); } catch (_) { /* Storage is optional. */ }
  }

  function classEntries(day, slots) {
    const entries = [];
    let i = 0;
    while (i < slots.length) {
      const value = clean(day.cells?.[slots[i]]);
      if (!value) { i += 1; continue; }
      const first = i;
      while (i + 1 < slots.length && clean(day.cells?.[slots[i + 1]]) === value) i += 1;
      const last = i;
      entries.push({
        value,
        tone: toneOf(value),
        start: timeParts(slots[first])[0],
        end: timeParts(slots[last])[1]
      });
      i += 1;
    }
    return entries;
  }

  function renderAgenda(week, dayIndex) {
    const day = week.days[dayIndex];
    const date = plusDays(week.weekStart, dayIndex);
    const title = document.getElementById('weekwiseMobileDayTitle');
    const badge = document.getElementById('weekwiseMobileDayBadge');
    const list = document.getElementById('weekwiseMobileAgenda');
    if (!title || !badge || !list) return;

    title.textContent = `${DAY_NAMES[dayIndex]} · ${dateLong(date)}`;
    if (!day) {
      badge.textContent = 'Not listed';
      list.innerHTML = '<div class="wm-empty"><strong>No timetable entry</strong><span>This date is not listed in the source schedule.</span></div>';
      return;
    }

    const entries = classEntries(day, DATA.timeSlots);
    const allDayHoliday = entries.length > 0 && entries.every((entry) => entry.tone === 'holiday' || entry.tone === 'lunch') && entries.some((entry) => entry.tone === 'holiday');

    if (allDayHoliday) {
      const holiday = entries.find((entry) => entry.tone === 'holiday');
      let detail = holiday.value.replace(/^holiday\s*/i, '').replace(/^\((.*)\)$/, '$1').trim();
      if (!detail || /^weekly off$/i.test(detail)) detail = 'No classes scheduled';
      badge.textContent = 'Holiday';
      list.innerHTML = `<article class="wm-special tone-holiday"><span>ALL DAY</span><strong>${esc(detail)}</strong></article>`;
      return;
    }

    if (!entries.length) {
      badge.textContent = 'Free day';
      list.innerHTML = '<div class="wm-empty"><strong>No classes scheduled</strong><span>There are no entries for this day.</span></div>';
      return;
    }

    const classCount = entries.filter((entry) => !['lunch', 'holiday'].includes(entry.tone)).length;
    badge.textContent = classCount ? `${classCount} ${classCount === 1 ? 'class' : 'classes'}` : 'No classes';
    list.innerHTML = entries.map((entry) => {
      const label = /^pt&t-bhajan sir$/i.test(entry.value) ? 'PT&T' : entry.value;
      const meta = entry.tone === 'lunch' ? 'BREAK' : (entry.tone === 'holiday' ? 'HOLIDAY' : (entry.tone === 'event' ? 'SCHEDULED EVENT' : 'CLASS'));
      return `<article class="wm-entry tone-${entry.tone}">
        <div class="wm-time"><strong>${esc(entry.start)}</strong><span>to ${esc(entry.end)}</span></div>
        <div class="wm-entry-main"><strong>${esc(label)}</strong><span>${meta}</span></div>
      </article>`;
    }).join('');
  }

  function renderLegend(week) {
    const legend = document.getElementById('weekwiseMobileLegend');
    if (!legend) return;
    const found = new Map();
    week.days.forEach((day) => {
      if (!day) return;
      Object.values(day.cells || {}).forEach((value) => {
        const name = clean(value);
        const tone = toneOf(name);
        if (name && !['lunch', 'holiday', 'event', 'empty'].includes(tone)) found.set(name, tone);
      });
    });
    legend.innerHTML = [...found.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, tone]) =>
      `<span class="wm-legend-item"><i class="wm-dot tone-${tone}"></i>${esc(/^pt&t-bhajan sir$/i.test(name) ? 'PT&T' : name)}</span>`
    ).join('');
  }

  function renderMobile(weekIndex) {
    const week = DATA.weeks[weekIndex];
    const view = document.getElementById(VIEW_ID);
    if (!week || !view) return;

    const dayIndex = getRememberedDay(week);
    view.dataset.weekStart = week.weekStart;

    const strip = document.getElementById('weekwiseMobileDayTabs');
    strip.innerHTML = DAY_NAMES.map((name, index) => {
      const date = plusDays(week.weekStart, index);
      const day = week.days[index];
      const active = index === dayIndex;
      const today = date === todayIso();
      const hasEntries = day && Object.values(day.cells || {}).some((value) => clean(value));
      return `<button type="button" class="wm-day-tab${active ? ' active' : ''}${today ? ' today' : ''}${hasEntries ? ' has-entries' : ''}${!day ? ' missing' : ''}" data-day="${index}" ${!day ? 'disabled' : ''} aria-pressed="${active}">
        <span>${DAY_SHORT[index]}</span><strong>${dateNumber(date)}</strong>
      </button>`;
    }).join('');

    strip.querySelectorAll('[data-day]').forEach((button) => button.addEventListener('click', () => {
      const next = Number(button.dataset.day);
      if (!Number.isInteger(next) || !week.days[next]) return;
      rememberDay(week, next);
      renderMobile(weekIndex);
    }));

    renderAgenda(week, dayIndex);
    renderLegend(week);
  }

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${VIEW_ID} { display:none; }
      @media (max-width:719px) {
        #weekPanel > .legend:not(#weekwiseMobileLegend),
        #weekPanel > .table-scroll,
        #weekPanel > .swipe-hint { display:none !important; }
        #${VIEW_ID} { display:block; }
        .topbar { width:calc(100% - 20px); min-height:57px; margin-top:2px; padding:7px 10px; }
        .brand { gap:9px; }
        .brand-mark { width:34px; height:34px; flex-basis:34px; font-size:18px; }
        .brand-name { font-size:15px; }
        .brand-sub { font-size:8px; letter-spacing:.4px; }
        .icon-button { width:36px; height:36px; }
        .page { width:calc(100% - 20px); }
        .schedule-page { padding-top:9px; }
        .home-heading { margin:9px 0 11px; }
        .home-heading h1 { font-size:23px; letter-spacing:-.6px; }
        .home-heading p { margin-top:4px; font-size:10px; }
        .period-card { min-height:47px; margin-bottom:11px; padding:9px; border-radius:13px; font-size:13px; }
        .period-icon { font-size:17px; }
        .week-panel { padding:10px; border-radius:18px; }
        .wm-day-tabs { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px; margin:0 0 11px; }
        .wm-day-tab { position:relative; display:flex; min-width:0; min-height:55px; flex-direction:column; align-items:center; justify-content:center; gap:4px; padding:5px 1px; border:1px solid var(--line); border-radius:10px; color:var(--muted); background:var(--panel-2); }
        .wm-day-tab span { font-size:8px; font-weight:850; letter-spacing:.2px; }
        .wm-day-tab strong { font-size:15px; line-height:1; font-weight:950; }
        .wm-day-tab.has-entries:after { content:""; position:absolute; top:5px; right:5px; width:4px; height:4px; border-radius:50%; background:#64d4a4; }
        .wm-day-tab.active { border-color:var(--accent); color:#fff; background:linear-gradient(145deg,#ec174a,#a90d3e); box-shadow:0 4px 13px rgba(242,20,75,.2); }
        .wm-day-tab.active:after { background:#fff; }
        .wm-day-tab.today:not(.active) { border-color:rgba(255,65,106,.7); color:var(--accent-2); }
        .wm-day-tab.missing { opacity:.3; }
        .wm-day-heading { display:flex; justify-content:space-between; align-items:center; gap:8px; margin:0 0 9px; padding:10px 11px; border:1px solid var(--line); border-radius:11px; background:var(--panel-2); }
        .wm-day-heading strong { min-width:0; color:var(--ink); font-size:13px; font-weight:900; }
        .wm-day-badge { flex:0 0 auto; padding:5px 8px; border:1px solid rgba(102,207,165,.24); border-radius:999px; color:#73d9ae; background:rgba(56,178,132,.09); font-size:8px; font-weight:900; letter-spacing:.5px; text-transform:uppercase; }
        [data-theme="light"] .wm-day-badge { color:#177e5b; }
        .wm-agenda { display:grid; gap:7px; }
        .wm-entry { display:grid; grid-template-columns:88px minmax(0,1fr); align-items:center; gap:11px; min-height:67px; padding:11px 12px; border:1px solid rgba(177,164,201,.1); border-radius:12px; box-shadow:0 4px 12px rgba(0,0,0,.08); }
        .wm-time { display:flex; flex-direction:column; gap:3px; font-size:11px; line-height:1.2; }
        .wm-time strong { font-size:12px; font-weight:950; }
        .wm-time span { font-size:10px; font-weight:700; opacity:.78; }
        .wm-entry-main { min-width:0; display:flex; flex-direction:column; gap:4px; }
        .wm-entry-main strong { font-size:16px; line-height:1.18; font-weight:950; overflow-wrap:anywhere; }
        .wm-entry-main span { font-size:8px; letter-spacing:.8px; font-weight:850; opacity:.76; }
        .wm-special { min-height:94px; display:flex; flex-direction:column; justify-content:center; gap:6px; padding:16px; border-radius:13px; }
        .wm-special span { font-size:9px; letter-spacing:.9px; font-weight:900; }
        .wm-special strong { font-size:17px; line-height:1.3; }
        .wm-empty { padding:23px 14px; border:1px dashed var(--line); border-radius:12px; color:var(--muted); background:var(--panel-2); text-align:center; }
        .wm-empty strong { display:block; color:var(--ink); font-size:14px; }
        .wm-empty span { display:block; margin-top:5px; font-size:10px; }
        .wm-legend { display:flex; flex-wrap:wrap; gap:8px 12px; margin-top:11px; padding:10px 2px 0; border-top:1px solid var(--line); color:var(--muted); }
        .wm-legend-item { display:inline-flex; align-items:center; gap:5px; font-size:9px; font-weight:750; }
        .wm-dot { display:inline-block; width:8px; height:8px; border-radius:50%; }
        .week-bottom { gap:5px; margin-top:10px; padding:6px; border-radius:15px; }
        .week-arrow { flex-basis:32px; width:32px; height:37px; }
        .week-chips { gap:5px; }
        .week-chip { min-width:92px; padding:8px 9px; font-size:9px; }
        .week-chip small { font-size:8px; }
        .footer { display:none; }
      }
      @media (max-width:360px) {
        .wm-day-tab { min-height:50px; }
        .wm-day-tab span { font-size:7px; }
        .wm-day-tab strong { font-size:14px; }
        .wm-entry { grid-template-columns:78px minmax(0,1fr); gap:8px; padding:10px; }
        .wm-entry-main strong { font-size:15px; }
      }
    `;
    document.head.appendChild(style);
  }

  function buildView() {
    const panel = document.getElementById('weekPanel');
    if (!panel || document.getElementById(VIEW_ID)) return;
    const view = document.createElement('div');
    view.id = VIEW_ID;
    view.innerHTML = `
      <nav class="wm-day-tabs" id="weekwiseMobileDayTabs" aria-label="Choose a day"></nav>
      <div class="wm-day-heading"><strong id="weekwiseMobileDayTitle"></strong><span class="wm-day-badge" id="weekwiseMobileDayBadge"></span></div>
      <div class="wm-agenda" id="weekwiseMobileAgenda" aria-live="polite"></div>
      <div class="wm-legend" id="weekwiseMobileLegend"></div>
      <p class="swipe-hint">Choose a day above · Swipe to change week</p>`;
    panel.insertBefore(view, panel.firstChild);
  }

  let renderedWeek = -1;
  function refresh() {
    if (!document.getElementById('weekPanel') || document.getElementById('weekPanel').hidden) return;
    buildView();
    const weekIndex = selectedWeekIndex();
    if (weekIndex !== renderedWeek) {
      renderedWeek = weekIndex;
      renderMobile(weekIndex);
    }
  }

  function init() {
    addStyles();
    buildView();
    refresh();

    const chips = document.getElementById('weekChips');
    const panel = document.getElementById('weekPanel');
    const period = document.getElementById('periodLabel');
    if (chips) new MutationObserver(refresh).observe(chips, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    if (period) new MutationObserver(refresh).observe(period, { childList: true, characterData: true, subtree: true });
    if (panel) new MutationObserver(refresh).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

    window.addEventListener('pageshow', refresh);
    window.addEventListener('resize', refresh, { passive: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
