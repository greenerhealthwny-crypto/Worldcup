#!/usr/bin/env python3
"""Pull official US trade statistics for Caribbean produce into recall/data/trade.json.

Source: the US Census Bureau International Trade API (api.census.gov), the same
official Census foreign-trade data behind ITA's TradeStats Express and the Census
Global Market Finder dashboards.

What it collects, for the last 13 months of published data:
  * US imports of each tracked produce item (HS6) from every country: value, quantity, US$/kg
  * Florida imports of the same items (value) and how much came from Jamaica
  * US and Florida exports of vegetables (HS 07) and fruit (HS 08) by destination market

Needs a free Census API key in the CENSUS_API_KEY environment variable
(sign up at https://api.census.gov/data/key_signup.html). Without one it changes nothing.
The key is sent only to api.census.gov and is never printed or saved.

Usage: python3 recall/tools/trade_stats.py [--months 13]
Standard library only.
"""
import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "data", "trade.json")
API = "https://api.census.gov/data/timeseries/intltrade/"
JAMAICA = "2410"  # Census country codes, from census.gov/foreign-trade/schedules/c/country.txt
CARIBBEAN = {"2360", "2390", "2410", "2430", "2440", "2450", "2470", "2481", "2482", "2483", "2484", "2485",
             "2486", "2487", "2488", "2489", "2720", "2740", "2774", "2777", "2779", "2831", "2839"}
UA = "recall-radar/1.0 (+https://github.com/greenerhealthwny-crypto/Worldcup)"

# HS6 code -> (short name, matching Jamaica farmgate crop in data/jamaica.json)
PRODUCTS = [
    ("071430", "Yams", "Yam [Yellow]"),
    ("071420", "Sweet potatoes", "Sweet Potato"),
    ("071440", "Taro (dasheen)", "Dasheen"),
    ("071450", "Yautia (coco)", "Coco"),
    ("080310", "Plantains", "Plantain [Green]"),
    ("080390", "Bananas", "Green Banana"),
    ("091011", "Ginger", "Ginger"),
    ("091030", "Turmeric", "Turmeric"),
    ("070960", "Peppers (capsicum)", "Sweet Pepper [Green]"),
    ("080430", "Pineapples", "Pineapple [Md 2]"),
    ("080720", "Papayas", "Papaya"),
    ("080711", "Watermelons", "Watermelon"),
    ("070200", "Tomatoes", "Tomato [Salad]"),
    ("070700", "Cucumbers", "Cucumber"),
    ("070993", "Pumpkins and squash", "Pumpkin"),
    ("070610", "Carrots and turnips", "Carrot"),
]


class CensusError(Exception):
    pass


def get(path, params, key, tries=3):
    """Call the Census API and return rows as dicts. Retries on 429/5xx."""
    q = dict(params, key=key)
    url = API + path + "?" + urllib.parse.urlencode(q, safe=",+:")
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                if r.geturl().endswith("missing_key.html") or "invalid_key" in r.geturl():
                    raise CensusError("the API key was rejected")
                body = r.read()
            if r.status == 204 or not body.strip():
                return []
            data = json.loads(body)
            head = data[0]
            return [dict(zip(head, row)) for row in data[1:]]
        except urllib.error.HTTPError as e:
            if e.code == 204:
                return []
            if e.code in (429, 500, 502, 503, 504) and attempt < tries - 1:
                time.sleep(5 * (attempt + 1))
                continue
            raise CensusError(f"{path}: HTTP {e.code}") from None
        except (urllib.error.URLError, OSError, ValueError) as e:
            if attempt < tries - 1:
                time.sleep(5 * (attempt + 1))
                continue
            raise CensusError(f"{path}: {type(e).__name__}") from None  # no URL: it holds the key
    return []


def months_back(n):
    """List of YYYY-MM strings for the n months ending two months ago (Census publishes ~5 weeks after month end)."""
    d = dt.date.today().replace(day=1)
    out = []
    for _ in range(n + 2):
        d = (d - dt.timedelta(days=1)).replace(day=1)
        out.append(d.strftime("%Y-%m"))
    return sorted(out)


def nice(name):
    """Census country names are upper case: 'TRINIDAD AND TOBAGO' -> 'Trinidad and Tobago'."""
    small = {"And", "Of", "The"}
    words = (name or "").strip().title().split()
    return " ".join(w.lower() if i and w in small else w for i, w in enumerate(words))


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def fetch_range(path, base, key, months):
    """Try one 'from' query; fall back to one call per month if the API refuses the range form."""
    try:
        rows = get(path, dict(base, time="from " + months[0]), key)
        if rows:
            return rows
    except CensusError as e:
        if "rejected" in str(e):
            raise
    rows = []
    for m in months:
        rows += get(path, dict(base, time=m), key)
    return rows


def build(key, n_months):
    months = months_back(n_months)
    products, notes = [], []
    for hs, name, crop in PRODUCTS:
        base = {"get": "CTY_CODE,CTY_NAME,I_COMMODITY_SDESC,GEN_VAL_MO,GEN_QY1_MO,UNIT_QY1", "COMM_LVL": "HS6", "I_COMMODITY": hs}
        rows = [r for r in fetch_range("imports/hs", base, key, months) if r.get("time", "") >= months[0]]
        rows = [r for r in rows if r.get("CTY_CODE", "").isdigit() and not r["CTY_CODE"].startswith(("0", "1"))]  # countries only, not totals/regions
        fl = fetch_range("imports/statehs", {"get": "CTY_CODE,CTY_NAME,GEN_VAL_MO", "COMM_LVL": "HS6", "I_COMMODITY": hs, "STATE": "FL"}, key, months)
        fl = [r for r in fl if r.get("CTY_CODE", "").isdigit() and not r["CTY_CODE"].startswith(("0", "1"))]
        if not rows:
            notes.append(f"{hs} {name}: no import rows returned")
            continue
        latest = max(r["time"] for r in rows)
        last12 = sorted({r["time"] for r in rows})[-12:]
        by, units_seen = {}, set()
        for r in rows:
            if r["time"] not in last12:
                continue
            c = by.setdefault(r["CTY_CODE"], {"code": r["CTY_CODE"], "country": nice(r["CTY_NAME"]), "value": 0.0, "kg": 0.0})
            c["value"] += num(r["GEN_VAL_MO"])
            # HS6 rows carry no quantity unit; kg comes from the 10-digit rows below
        # Census publishes quantities only for 10-digit codes. Pull them with a wildcard and use
        # rows measured in kg (value and kg from the same rows, so US$/kg is like for like).
        try:
            q = fetch_range("imports/hs", {"get": "CTY_CODE,I_COMMODITY,GEN_VAL_MO,GEN_QY1_MO,UNIT_QY1", "COMM_LVL": "HS10", "I_COMMODITY": hs + "*"}, key, months)
        except CensusError as e:
            if "rejected" in str(e):
                raise
            q, _ = [], notes.append(f"{hs} {name}: 10-digit quantities unavailable ({e})")
        for r in q:
            if r.get("time") not in last12 or r.get("CTY_CODE") not in by:
                continue
            unit = (r.get("UNIT_QY1") or "").strip().upper()
            units_seen.add(unit or "(blank)")
            factor = 1 if unit in ("KG", "KGM") else 1000 if unit in ("T", "MT", "TNE") else None
            if factor:
                c = by[r["CTY_CODE"]]
                c["kg"] += num(r["GEN_QY1_MO"]) * factor
                c["kg_value"] = c.get("kg_value", 0.0) + num(r["GEN_VAL_MO"])
        countries = sorted(by.values(), key=lambda c: -c["value"])
        total_v = sum(c["value"] for c in countries)
        total_kg = sum(c["kg"] for c in countries)
        total_kgv = sum(c.get("kg_value", 0.0) for c in countries)
        for c in countries:
            c["share"] = round(c["value"] / total_v * 100, 1) if total_v else 0
            c["usd_per_kg"] = round(c.pop("kg_value", 0.0) / c["kg"], 2) if c["kg"] else None
            c["value"] = round(c["value"])
            c["kg"] = round(c["kg"])
        jm = next((c for c in countries if c["code"] == JAMAICA), None)
        monthly = {}
        for r in rows:
            m = monthly.setdefault(r["time"], {"value": 0.0, "jm": 0.0})
            m["value"] += num(r["GEN_VAL_MO"])
            if r["CTY_CODE"] == JAMAICA:
                m["jm"] += num(r["GEN_VAL_MO"])
        fl12 = [r for r in fl if r.get("time") in last12]
        fl_total = sum(num(r["GEN_VAL_MO"]) for r in fl12)
        fl_jm = sum(num(r["GEN_VAL_MO"]) for r in fl12 if r["CTY_CODE"] == JAMAICA)
        fl_by = {}
        for r in fl12:
            fl_by[nice(r["CTY_NAME"])] = fl_by.get(nice(r["CTY_NAME"]), 0) + num(r["GEN_VAL_MO"])
        products.append({
            "hs": hs, "name": name, "quantity_units": sorted(units_seen), "census_desc": (rows[0].get("I_COMMODITY_SDESC") or "").strip(), "farmgate_crop": crop,
            "latest_month": latest, "months": last12,
            "us_imports_12m": {"value": round(total_v), "kg": round(total_kg), "usd_per_kg": round(total_kgv / total_kg, 2) if total_kg else None},
            "jamaica_12m": jm,
            "top_suppliers": countries[:8], "supplier_count": len(countries),
            "monthly": [{"month": k, "value": round(v["value"]), "jamaica": round(v["jm"])} for k, v in sorted(monthly.items())][-13:],
            "florida_imports_12m": {"value": round(fl_total), "from_jamaica": round(fl_jm),
                                    "top": [{"country": k, "value": round(v)} for k, v in sorted(fl_by.items(), key=lambda x: -x[1])[:5]]},
        })
        print(f"  {hs} {name}: {len(countries)} supplier countries, US 12-month imports ${total_v:,.0f}, latest {latest}")

    markets = {}
    for label, path, extra in (("us", "exports/hs", {}), ("florida", "exports/statehs", {"STATE": "FL"})):
        for hs2, what in (("07", "vegetables"), ("08", "fruit_and_nuts")):  # HS chapter 08 is edible fruit AND nuts
            rows = fetch_range(path, dict({"get": "CTY_CODE,CTY_NAME,ALL_VAL_MO", "COMM_LVL": "HS2", "E_COMMODITY": hs2}, **extra), key, months)
            rows = [r for r in rows if r.get("CTY_CODE", "").isdigit() and not r["CTY_CODE"].startswith(("0", "1"))]
            last12 = sorted({r["time"] for r in rows})[-12:]
            agg = {}
            for r in rows:
                c = agg.setdefault(nice(r["CTY_NAME"]), {"value": 0.0, "code": r["CTY_CODE"]})
                if r["time"] in last12:
                    c["value"] += num(r["ALL_VAL_MO"])
            top = sorted(agg.items(), key=lambda kv: -kv[1]["value"])[:12]
            markets[f"{label}_{what}"] = [{"country": k, "code": v["code"], "value": round(v["value"]),
                                           "is_caribbean": v["code"] in CARIBBEAN}
                                          for k, v in top]
            print(f"  exports {label} {what}: {len(agg)} markets")
    return {"months": months, "products": products, "export_markets": markets, "notes": notes}


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--months", type=int, default=13)
    a = ap.parse_args()
    key = os.environ.get("CENSUS_API_KEY", "").strip()
    if not key:
        print("CENSUS_API_KEY is not set: US trade data not refreshed (the page keeps its last data).")
        return
    try:
        data = build(key, a.months)
    except CensusError as e:
        print(f"Census API error, trade data not refreshed: {e}", file=sys.stderr)
        sys.exit(1)
    if not data["products"]:
        print("No products returned; keeping the existing trade.json.", file=sys.stderr)
        sys.exit(1)
    out = {
        "_about": "US trade in Caribbean produce from the US Census Bureau International Trade API. Values in US$ (general imports, total exports). Built by recall/tools/trade_stats.py.",
        "built": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "source": {"api": "https://api.census.gov/data/timeseries/intltrade/",
                   "tradestats_express": "https://www.trade.gov/tradestats-express-national-and-state-trade-data",
                   "global_market_finder": "https://www.census.gov/library/visualizations/interactive/export-markets.html"},
        **data,
    }
    tmp = OUT + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(out, fh, indent=1, ensure_ascii=False)
            fh.write("\n")
        os.replace(tmp, OUT)
    except OSError as e:
        sys.exit(f"could not write {OUT}: {e}")
    print(f"wrote {OUT}: {len(out['products'])} products, months {data['months'][0]}..{data['months'][-1]}")


if __name__ == "__main__":
    main()
