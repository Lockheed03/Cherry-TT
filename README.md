# Weekwise Timetable

A mobile-first weekly timetable viewer. The timetable data, CSS and application JavaScript are embedded directly inside `index.html`, so the page can be opened locally without companion CSS or JS files failing to load.

## Open locally

1. Download and **Extract All** from the ZIP.
2. Open the extracted folder that contains `index.html`.
3. Double-click `index.html`.

The page will render correctly even when opened directly using `file://`. For best PWA/offline installation testing, use the published GitHub Pages website (service workers do not run on ordinary `file://` pages).

## Timetable contents

- The static source workbook is `Revised_Schedule_HRM_Term_V_18.11.26.xlsx`.
- The displayed schedule is based on its `Schedule` worksheet.
- **HRMSS** and **MA(B)** timetable entries are suppressed, including combined cells containing either excluded subject.
- Other classes, lunches, holidays, exams, events and dates are preserved.
- The two unused late-evening rows (6:10–7:10 and 7:20–8:20) are omitted from the display; they contained no entries.
- The class-entry and event/holiday count summary has been removed.
- The source workbook itself is included unchanged.

## GitHub Pages deployment

Upload all files in this folder to the root of your GitHub repository. Make sure `index.html` appears directly at the repository root, not inside an extra nested folder. Enable **Settings → Pages → Deploy from a branch → main → /(root)**.

## Updating the timetable later

Replace `Revised_Schedule_HRM_Term_V_18.11.26.xlsx` with the revised workbook (keeping the same filename and worksheet structure), then run:

```bash
py build_timetable_data.py
py build_static_page.py
```

The first command regenerates `timetable-data.js` from the workbook with HRMSS and MA(B) filtered out. The second embeds the CSS, timetable data and app code into `index.html`.

## Phone use

Open the GitHub Pages URL on your phone, then use Chrome's **Add to Home screen** / **Install app**. Week navigation supports the bottom week strip, arrows and horizontal swipe. Theme and selected-week preferences are remembered on that device.

## Privacy

The source workbook will be public if committed to a public GitHub repository. Confirm it contains no private details before publishing.
