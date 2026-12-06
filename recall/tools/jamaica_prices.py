#!/usr/bin/env python3
"""Build recall/data/jamaica.json from Jamaica's weekly Farmgate price spreadsheets.

Drop each weekly report (.xlsx, sheet "Farmgate Report") into recall/data/jamaica-reports/
and run:  python3 recall/tools/jamaica_prices.py
Exact duplicate files are skipped, and a week reported twice keeps the newest file.
Needs openpyxl (pip install openpyxl). Prices are J$ per kg at the farm gate.
"""
import datetime as dt
import glob
import hashlib
import json
import os
import re
import sys

try:
    import openpyxl
except ImportError:
    sys.exit("openpyxl is needed: pip install openpyxl")

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), "data")
REPORTS = os.path.join(DATA, "jamaica-reports")
OUT = os.path.join(DATA, "jamaica.json")
SUPPLY = ["Scarce", "Fair", "Moderate", "Good", "Abundant"]      # low to high availability
GRADES = ["Fair", "Good", "Excellent"]
SUPPLY_ONLY = {"scarce", "moderate", "abundant", "plentiful"}
BLANK = {"", "-", "–", "—", "#REF!", "#VALUE!", "#N/A"}


def num(v):
    if isinstance(v, (int, float)):
        return round(float(v), 2)
    if isinstance(v, str) and re.fullmatch(r"\d+(\.\d+)?", v.strip().replace(",", "")):
        return round(float(v.strip().replace(",", "")), 2)
    return None


def txt(v):
    s = re.sub(r"\s+", " ", str(v)).strip() if v is not None else ""
    return "" if s in BLANK else s


def norm_parish(p):
    p = txt(p).replace("St.", "St. ").replace("  ", " ").strip()
    return re.sub(r"\s+", " ", p)


def parse(path):
    """Return (week_iso, rows, notes). Each row: parish, commodity, variety, low, high, most, supply, grade."""
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    if "Farmgate Report" not in wb.sheetnames:
        raise ValueError("no 'Farmgate Report' sheet")
    week, parishes, rows, swaps = None, None, [], 0
    for r in wb["Farmgate Report"].iter_rows(values_only=True):
        r = list(r)
        joined = " ".join(str(c) for c in r if c is not None)
        m = re.search(r"Week Ending\s+([A-Za-z]+ \d{1,2}, \d{4})", joined)
        if m:
            week = dt.datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat()
            continue
        if r and txt(r[0]) == "Commodity":
            parishes = [norm_parish(r[2]) if len(r) > 2 else "", norm_parish(r[7]) if len(r) > 7 else ""]
            continue
        if not parishes or len(r) < 7 or not txt(r[0]) or txt(r[0]) in {"Low", "Commodity"} or txt(r[0]).startswith(("Farmgate", "#")):
            continue
        com, var = re.sub(r"\s+\]", "]", txt(r[0])), txt(r[1]) or "Local"
        var = "Greenhouse" if "green house" in var.lower() else ("Dried" if "dried" in var.lower() else "Local")
        for i, parish in enumerate(parishes):
            b = 2 + 5 * i
            if not parish or len(r) < b + 5:
                continue
            low, high, most = num(r[b]), num(r[b + 1]), num(r[b + 2])
            sup, gra = txt(r[b + 3]), txt(r[b + 4])
            if gra.lower() in SUPPLY_ONLY and sup.lower() not in SUPPLY_ONLY:
                sup, gra = gra, sup  # some reports have these two columns swapped
                swaps += 1
            if most is None:
                most = low
            if most is None:
                continue
            rows.append({"parish": parish, "commodity": com, "variety": var, "low": low, "high": high, "most": most,
                         "supply": sup if sup in SUPPLY else "", "grade": gra if gra in GRADES else ""})
    if not week:
        raise ValueError("no 'Week Ending' date found")
    return week, rows, [f"fixed {swaps} swapped supply/grade rows"] if swaps else []


def main():
    files = sorted(glob.glob(os.path.join(REPORTS, "*.xlsx")))
    if not files:
        sys.exit(f"no .xlsx files in {REPORTS}")
    seen, weeks = {}, {}
    for f in files:
        try:
            with open(f, "rb") as fh:
                digest = hashlib.sha256(fh.read()).hexdigest()
        except OSError as e:
            print(f"skip {os.path.basename(f)}: {e}")
            continue
        if digest in seen:
            print(f"skip {os.path.basename(f)}: exact duplicate of {seen[digest]}")
            continue
        seen[digest] = os.path.basename(f)
        try:
            week, rows, notes = parse(f)
        except Exception as e:  # a bad file must not stop the others
            print(f"skip {os.path.basename(f)}: {e}")
            continue
        if week in weeks:
            print(f"week {week} appears twice; keeping {os.path.basename(f)}")
        weeks[week] = (rows, os.path.basename(f), notes)
        print(f"{os.path.basename(f)}: week {week}, {len(rows)} prices" + (f" ({'; '.join(notes)})" if notes else ""))
    if not weeks:
        sys.exit("no readable reports")

    order = sorted(weeks)
    parishes = sorted({r["parish"] for w in order for r in weeks[w][0]})
    crops = sorted({(r["commodity"], r["variety"]) for w in order for r in weeks[w][0]})
    pi = {p: i for i, p in enumerate(parishes)}
    ci = {c: i for i, c in enumerate(crops)}
    prices = []
    for wi, w in enumerate(order):
        for r in weeks[w][0]:
            prices.append([wi, pi[r["parish"]], ci[(r["commodity"], r["variety"])], r["low"], r["high"], r["most"],
                           SUPPLY.index(r["supply"]) + 1 if r["supply"] else 0,
                           GRADES.index(r["grade"]) + 1 if r["grade"] else 0])
    out = {
        "_about": "Jamaica weekly farmgate prices, J$ per kg. prices rows: [week, parish, crop, low, high, most_frequent, supply 1-5 (0 unknown), grade 1-3 (0 unknown)]. Built by recall/tools/jamaica_prices.py.",
        "built": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "weeks": order, "files": [weeks[w][1] for w in order],
        "parishes": parishes,
        "crops": [{"name": c[0], "variety": c[1]} for c in crops],
        "supply_scale": SUPPLY, "grade_scale": GRADES,
        "prices": prices,
    }
    tmp = OUT + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(out, fh, separators=(",", ":"), ensure_ascii=False)
        os.replace(tmp, OUT)
    except OSError as e:
        sys.exit(f"could not write {OUT}: {e}")
    print(f"wrote {OUT}: {len(order)} weeks, {len(parishes)} parishes, {len(crops)} crops, {len(prices)} prices")


if __name__ == "__main__":
    main()
