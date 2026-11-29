"""Build Weekwise's static data from the original HRM Term V schedule.

The source workbook is kept intact. Only the website export suppresses HRMSS
and MA(B) timetable entries. Run with: py build_timetable_data.py
Uses Python's standard library only.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "Revised_Schedule_HRM_Term_V_18.11.26.xlsx"
OUTPUT = ROOT / "timetable-data.js"
NS = {
    "a": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "p": "http://schemas.openxmlformats.org/package/2006/relationships",
}
EXCEL_EPOCH = dt.datetime(1899, 12, 30)
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
SUPPRESSED_SUBJECT = re.compile(r"\bHRMSS\b|\bMA\s*\(\s*B\s*\)", re.I)


def col_number(cell_ref: str) -> int:
    letters = re.match(r"[A-Z]+", cell_ref).group(0)
    result = 0
    for char in letters:
        result = result * 26 + ord(char) - 64
    return result


def date_to_iso(value: object) -> str | None:
    if value is None or value == "":
        return None
    try:
        numeric = float(value)
        date = (EXCEL_EPOCH + dt.timedelta(days=numeric)).date()
        return date.isoformat()
    except (TypeError, ValueError, OverflowError):
        raw = str(value).strip()
        for pattern in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"):
            try:
                return dt.datetime.strptime(raw, pattern).date().isoformat()
            except ValueError:
                pass
    return None


def monday_of(iso_date: str) -> str:
    date = dt.date.fromisoformat(iso_date)
    return (date - dt.timedelta(days=date.weekday())).isoformat()


def add_days(iso_date: str, count: int) -> str:
    return (dt.date.fromisoformat(iso_date) + dt.timedelta(days=count)).isoformat()


def format_week_label(index: int, week_start: str) -> str:
    start = dt.date.fromisoformat(week_start)
    end = start + dt.timedelta(days=6)
    if start.year == end.year and start.month == end.month:
        span = f"{start.day:02d} {MONTHS[start.month - 1]}–{end.day:02d} {MONTHS[end.month - 1]} {end.year}"
    elif start.year == end.year:
        span = f"{start.day:02d} {MONTHS[start.month - 1]}–{end.day:02d} {MONTHS[end.month - 1]} {end.year}"
    else:
        span = f"{start.day:02d} {MONTHS[start.month - 1]} {start.year}–{end.day:02d} {MONTHS[end.month - 1]} {end.year}"
    return f"Week {index} | {span}"


def read_named_sheet_rows(archive: zipfile.ZipFile, wanted_name: str) -> list[list[object]]:
    workbook = ET.fromstring(archive.read("xl/workbook.xml"))
    rels = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
    rel_map = {rel.attrib["Id"]: rel.attrib["Target"] for rel in rels}

    shared_strings: list[str] = []
    if "xl/sharedStrings.xml" in archive.namelist():
        sst = ET.fromstring(archive.read("xl/sharedStrings.xml"))
        for item in sst.findall("a:si", NS):
            shared_strings.append("".join(node.text or "" for node in item.findall(".//a:t", NS)))

    target_path = None
    for sheet in workbook.findall("a:sheets/a:sheet", NS):
        if sheet.attrib.get("name") == wanted_name:
            target = rel_map[sheet.attrib[f"{{{NS['r']}}}id"]]
            target_path = target.lstrip("/") if target.startswith("/") else str(PurePosixPath("xl") / target)
            target_path = target_path.replace("xl/xl/", "xl/")
            break
    if not target_path or target_path not in archive.namelist():
        raise ValueError(f"Could not find worksheet {wanted_name!r} in {SOURCE.name}.")

    root = ET.fromstring(archive.read(target_path))
    rows: list[list[object]] = []
    for row in root.findall("a:sheetData/a:row", NS):
        cells: dict[int, object] = {}
        for cell in row.findall("a:c", NS):
            index = col_number(cell.attrib["r"])
            kind = cell.attrib.get("t", "")
            if kind == "inlineStr":
                value: object = "".join(node.text or "" for node in cell.findall(".//a:t", NS))
            else:
                node = cell.find("a:v", NS)
                raw = node.text if node is not None else ""
                if kind == "s" and raw:
                    value = shared_strings[int(raw)]
                else:
                    value = raw
            cells[index] = value
        if cells:
            rows.append([cells.get(i, "") for i in range(1, max(cells) + 1)])
    return rows


def visible_class(value: object) -> str:
    text = str(value or "").strip()
    # The original sheet can combine the two suppressed subjects in one cell
    # (for example, "HRMSS/ MA(B)"). Suppress that whole timetable cell.
    return "" if SUPPRESSED_SUBJECT.search(text) else text


def main() -> None:
    if not SOURCE.exists():
        raise FileNotFoundError(f"Missing source workbook: {SOURCE.name}")
    with zipfile.ZipFile(SOURCE) as archive:
        rows = read_named_sheet_rows(archive, "Schedule")

    header_idx = next((idx for idx, row in enumerate(rows)
                       if len(row) > 1 and str(row[0]).strip().lower() == "date"
                       and str(row[1]).strip().lower() == "day"), -1)
    if header_idx < 0 or header_idx + 1 >= len(rows):
        raise ValueError("Could not find the Date/Day headings and time-slot row in Schedule.")

    time_row = rows[header_idx + 1]
    time_slots = [str(value).strip() for value in time_row[2:13] if str(value or "").strip()]
    if len(time_slots) != 11:
        raise ValueError(f"Expected 11 time slots in Schedule; found {len(time_slots)}.")

    title = "MY TERM V TIMETABLE"
    room_text = str(rows[2][0]).strip() if len(rows) > 2 and rows[2] else ""
    room_match = re.search(r"classroom\s+([^|]+)", room_text, re.I)
    classroom = room_match.group(1).strip() if room_match else "T7"

    grouped: dict[str, dict] = {}
    source_dates = 0
    suppressed_count = 0
    for row in rows[header_idx + 2:]:
        date = date_to_iso(row[0] if row else None)
        if not date:
            continue
        source_dates += 1
        week_start = monday_of(date)
        if week_start not in grouped:
            grouped[week_start] = {"weekStart": week_start, "byDate": {}}

        day_name = str(row[1] or "").strip() if len(row) > 1 else ""
        if day_name not in DAY_NAMES:
            day_name = DAY_NAMES[dt.date.fromisoformat(date).weekday()]

        cells: dict[str, str] = {}
        for slot_index, slot in enumerate(time_slots, start=2):
            raw = row[slot_index] if slot_index < len(row) else ""
            clean = visible_class(raw)
            if str(raw or "").strip() and not clean:
                suppressed_count += 1
            cells[slot] = clean

        grouped[week_start]["byDate"][date] = {
            "date": date,
            "dayName": day_name,
            "cells": cells,
            "notes": "",
        }

    if not grouped:
        raise ValueError("No dated timetable rows were found in Schedule.")

    sorted_groups = sorted(grouped.values(), key=lambda item: item["weekStart"])
    weeks = []
    for index, group in enumerate(sorted_groups, start=1):
        start = group["weekStart"]
        weeks.append({
            "key": format_week_label(index, start),
            "label": format_week_label(index, start),
            "weekStart": start,
            "days": [group["byDate"].get(add_days(start, day_index)) for day_index in range(7)],
        })

    payload = {
        "title": title,
        "classroom": classroom,
        "timeSlots": time_slots,
        "weeks": weeks,
        "sourceFile": SOURCE.name,
        "sourceDateCount": source_dates,
        "suppressedEntries": suppressed_count,
    }
    js = "/* Generated from the original schedule. HRMSS and MA(B) are intentionally hidden from the website. */\n"
    js += "window.WEEKWISE_STATIC_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUTPUT.write_text(js, encoding="utf-8")
    print(f"Generated {OUTPUT.name}: {len(weeks)} weeks, {len(time_slots)} time slots, {source_dates} dated rows.")
    print(f"Suppressed {suppressed_count} HRMSS/MA(B) timetable entries.")
    for week in weeks:
        days = sum(day is not None for day in week["days"])
        print(f"  {week['label']}: {days}/7 days")


if __name__ == "__main__":
    main()
