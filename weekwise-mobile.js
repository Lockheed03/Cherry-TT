/* Weekwise compact weekly grid for phones. Keeps the complete Monday-Sunday view. */
(() => {
  'use strict';

  const DATA = window.WEEKWISE_STATIC_DATA;
  if (!DATA || !Array.isArray(DATA.weeks) || !Array.isArray(DATA.timeSlots)) return;

  const STYLE_ID = 'weekwise-compact-week-style';
  const MOBILE_QUERY = window.matchMedia('(max-width: 719px)');
  const clean = (value) => String(value ?? '').trim();

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* The phone keeps the same seven-day weekly timetable, just denser. */
      @media (max-width: 719px) {
        html, body { min-width: 320px; overflow-x: hidden; }
        .app { min-height: 100svh; padding-top: max(5px, env(safe-area-inset-top)); padding-bottom: max(7px, env(safe-area-inset-bottom)); }
        .topbar { width: calc(100% - 14px); min-height: 48px; margin: 1px auto 0; padding: 5px 9px; gap: 7px; }
        .brand { gap: 8px; }
        .brand-mark { width: 31px; height: 31px; flex-basis: 31px; border-radius: 10px; font-size: 16px; }
        .brand-name { font-size: 13px; }
        .brand-sub { margin-top: 2px; font-size: 7px; letter-spacing: .35px; }
        .icon-button { width: 32px; height: 32px; }
        .icon-button svg { width: 16px; height: 16px; }
        .page { width: calc(100% - 14px); }
        .schedule-page { padding-top: 5px; }
        .home-heading { margin: 5px 0 7px; }
        .home-heading h1 { font-size: 19px; letter-spacing: -.45px; }
        .home-heading p { margin-top: 3px; font-size: 9px; }
        .period-card { min-height: 38px; margin: 0 0 6px; padding: 6px 8px; gap: 7px; border-radius: 11px; font-size: 11px; }
        .period-icon { font-size: 15px; }
        .week-panel { padding: 5px; border-radius: 15px; }
        .legend {
          flex-wrap: nowrap; justify-content: flex-start; gap: 8px;
          overflow-x: auto; overflow-y: hidden; white-space: nowrap;
          padding: 1px 2px 5px; font-size: 7.5px; scrollbar-width: none;
        }
        .legend::-webkit-scrollbar { display: none; }
        .legend-item { flex: 0 0 auto; gap: 4px; }
        .legend-dot { width: 6px; height: 6px; }
        .legend-note { font-size: 8px; }
        .table-scroll { overflow: visible; width: 100%; border-radius: 8px; }
        .week-table {
          width: 100%; min-width: 0; table-layout: fixed;
          border-collapse: separate; border-spacing: 1.5px 2px;
        }
        .week-table th, .week-table td { border-radius: 5px; }
        .week-table thead th { height: 34px; padding: 2px 0; }
        .week-table .time-heading,
        .week-table tbody .time-cell { width: 39px; max-width: 39px; }
        .week-table .time-heading { font-size: 7px; letter-spacing: 0; }
        .day-heading .day-short { font-size: 6.5px; line-height: 1; letter-spacing: 0; }
        .day-heading .day-number { margin-top: 2px; font-size: 11px; line-height: 1; }
        .week-table tbody .time-cell {
          height: 33px; padding: 2px 0; font-size: 6.5px; line-height: 1.05;
        }
        .time-end { margin-top: 1px; font-size: .86em; }
        .week-table tbody td { height: 33px; min-height: 33px; padding: 1px 0; }
        .cell-label {
          min-height: 28px; padding: 1px 0; font-size: 7.4px;
          line-height: 1.02; letter-spacing: -.16px; font-weight: 900;
          overflow-wrap: anywhere; word-break: normal;
        }
        .swipe-hint { margin: 4px 0 0; font-size: 7.5px; }
        .week-bottom {
          position: sticky; bottom: max(4px, env(safe-area-inset-bottom)); z-index: 8;
          width: calc(100% - 14px); gap: 4px; margin: 6px auto 0;
          padding: 4px; border-radius: 12px;
        }
        .week-arrow { flex: 0 0 27px; width: 27px; height: 31px; border-radius: 8px; font-size: 18px; }
        .week-chips { gap: 4px; }
        .week-chip { min-width: 78px; max-width: 105px; padding: 6px 6px; border-radius: 9px; font-size: 8px; line-height: 1.15; }
        .week-chip small { margin-top: 2px; font-size: 7px; }
        .footer { display: none; }
      }
      @media (max-width: 360px) {
        .week-table .time-heading,
        .week-table tbody .time-cell { width: 35px; max-width: 35px; }
        .week-table thead th { height: 32px; }
        .day-heading .day-short { font-size: 6px; }
        .day-heading .day-number { font-size: 10px; }
        .week-table tbody .time-cell { font-size: 6px; }
        .cell-label { font-size: 6.8px; }
        .week-chip { min-width: 72px; }
      }
    `;
    document.head.appendChild(style);
  }

  function activeWeekIndex() {
    const active = document.querySelector('#weekChips .week-chip.active');
    const index = Number(active?.dataset.weekIndex);
    return Number.isInteger(index) && DATA.weeks[index] ? index : 0;
  }

  function isAllDayHoliday(day) {
    if (!day) return false;
    return Object.values(day.cells || {}).some((value) => /holiday|weekly off/i.test(clean(value)));
  }

  function compactLabels(table) {
    table.querySelectorAll('.cell-label').forEach((label) => {
      const original = clean(label.getAttribute('title') || label.textContent);
      if (!MOBILE_QUERY.matches) {
        label.textContent = original;
        return;
      }
      const value = original.toLowerCase();
      let short = original;
      if (/holiday|weekly off/.test(value)) short = 'HOLIDAY';
      else if (/mid\s*term.*exam|midterm.*exam/.test(value)) short = 'MID TERM';
      else if (/term end exam/.test(value)) short = 'END TERM';
      else if (/commencement of term vi/.test(value)) short = 'TERM VI';
      else if (/management conclave/.test(value)) short = 'CONCLAVE';
      else if (/skill workshop/.test(value)) short = 'WORKSHOP';
      else if (/^pt&t-bhajan sir$/i.test(original)) short = 'PT&T';
      else if (/^photography$/i.test(original)) short = 'PHOTO';
      label.textContent = short;
      if (original) label.setAttribute('aria-label', original);
    });
  }

  function applyCompactWeek() {
    const table = document.getElementById('timetableGrid');
    if (!table || !table.tBodies.length) return;
    const rows = Array.from(table.tBodies[0].rows);
    const weekIndex = activeWeekIndex();
    const week = DATA.weeks[weekIndex];
    if (!week) return;

    // On desktop, restore every original time row. On phones, hide only rows
    // with no entries anywhere in this particular week.
    if (!MOBILE_QUERY.matches) {
      rows.forEach((row) => { row.hidden = false; });
    } else {
      const allDayHoliday = week.days.some(isAllDayHoliday);
      rows.forEach((row, index) => {
        const slot = DATA.timeSlots[index];
        const hasScheduledEntry = week.days.some((day) => day && clean(day.cells?.[slot]));
        // The base renderer draws an all-day holiday as a rowspan beginning
        // in the first table row even when the source holiday was in another slot.
        row.hidden = !(hasScheduledEntry || (allDayHoliday && index === 0));
      });
    }
    const subline = document.getElementById('weekSubline');
    if (subline) {
      if (MOBILE_QUERY.matches) {
        subline.textContent = `Week ${weekIndex + 1} of ${DATA.weeks.length}`;
      } else {
        subline.textContent = `Week ${weekIndex + 1} of ${DATA.weeks.length} · ${week.days.filter(Boolean).length} of 7 days listed`;
      }
    }
    compactLabels(table);
  }

  function init() {
    addStyles();
    const table = document.getElementById('timetableGrid');
    const chips = document.getElementById('weekChips');
    if (!table) return;

    const refresh = () => window.requestAnimationFrame(applyCompactWeek);
    refresh();

    // The original app redraws the table whenever the selected week changes.
    // Reapply compact rows and short mobile labels after every redraw.
    new MutationObserver(refresh).observe(table, { childList: true, subtree: true });
    if (chips) new MutationObserver(refresh).observe(chips, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class']
    });
    window.addEventListener('resize', refresh, { passive: true });
    if (MOBILE_QUERY.addEventListener) MOBILE_QUERY.addEventListener('change', refresh);
    else if (MOBILE_QUERY.addListener) MOBILE_QUERY.addListener(refresh);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
