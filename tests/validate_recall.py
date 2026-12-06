#!/usr/bin/env python3
"""Check Recall Radar data files: valid JSON, required fields, regexes that compile,
and season months in range. Exit 1 on any problem."""
import json
import os
import re
import sys

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "recall", "data")
problems = []


def load(name):
    try:
        with open(os.path.join(DATA, name), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError) as e:
        problems.append(f"{name}: {e}")
        return None


k = load("knowledge.json")
if k:
    hkeys = set()
    for h in k["hazards"]:
        for field in ("key", "match", "name", "type", "severity", "biology", "symptoms", "onset", "at_risk", "action"):
            if not h.get(field):
                problems.append(f"hazard {h.get('key')}: missing {field}")
        if h.get("severity") not in ("critical", "high", "medium", "low"):
            problems.append(f"hazard {h.get('key')}: bad severity")
        try:
            re.compile(h["match"], re.I)
        except re.error as e:
            problems.append(f"hazard {h['key']}: bad regex {e}")
        hkeys.add(h["key"])
    if k["hazards"][-1]["key"] != "other":
        problems.append("the 'other' hazard must be last")
    fkeys = set()
    for f in k["foods"]:
        if not (f.get("key") and f.get("label") and f.get("nutrients") and f.get("substitutes")):
            problems.append(f"food {f.get('key')}: missing fields")
        try:
            re.compile(f["match"], re.I)
        except re.error as e:
            problems.append(f"food {f['key']}: bad regex {e}")
        for s in f.get("substitutes", []):
            if not (s.get("crop") and s.get("why")):
                problems.append(f"food {f['key']}: substitute missing crop/why")
        fkeys.add(f["key"])

s = load("seasons.json")
if s:
    regions = set(s["regions"])
    codes = {st["code"] for st in s["states"]}
    for st in s["states"]:
        if st["region"] not in regions or not st["guide"].startswith("https://"):
            problems.append(f"state {st['code']}: bad region or guide link")
    for c in s["crops"]:
        for reg, months in c["months"].items():
            if reg not in regions:
                problems.append(f"crop {c['crop']}: unknown region {reg}")
            if not months or any(not (1 <= m <= 12) for m in months) or len(set(months)) != len(months):
                problems.append(f"crop {c['crop']}: bad months for {reg}")
        for code in c.get("only", []):
            if code not in codes:
                problems.append(f"crop {c['crop']}: unknown state {code}")

r = load("recalls.json")
if r and k:
    for x in r.get("recalls", []):
        for field in ("id", "source", "title", "reason", "hazard", "url"):
            if field not in x:
                problems.append(f"recall {x.get('id')}: missing {field}")
        if x.get("hazard") not in hkeys:
            problems.append(f"recall {x.get('id')}: unknown hazard {x.get('hazard')}")
        if x.get("food") is not None and x["food"] not in fkeys:
            problems.append(f"recall {x.get('id')}: unknown food {x['food']}")
    ids = [x["id"] for x in r.get("recalls", [])]
    if len(ids) != len(set(ids)):
        problems.append("recalls.json has duplicate ids")

n = load("news.json")
if n:
    for a in n.get("articles", []):
        if not (a.get("title") and a.get("link", "").startswith("https://") and a.get("topics")):
            problems.append(f"article missing title/link/topics: {a.get('title')}")

if problems:
    print("\n".join("FAIL " + p for p in problems))
    sys.exit(1)
print(f"Recall Radar data OK: {len(k['hazards'])} hazards, {len(k['foods'])} food groups, "
      f"{len(s['crops'])} crops x {len(s['states'])} states, {len(r['recalls'])} recalls, {len(n['articles'])} articles")


# ---- Jamaica farmgate prices and US Census trade data (optional files) ----
more = []
jm_path = os.path.join(DATA, "jamaica.json")
if os.path.exists(jm_path):
    jm = load("jamaica.json")
    if jm:
        W, P, C = len(jm.get("weeks", [])), len(jm.get("parishes", [])), len(jm.get("crops", []))
        if not (W and P and C):
            more.append("jamaica.json: missing weeks, parishes or crops")
        for row in jm.get("prices", []):
            if len(row) != 8 or not (0 <= row[0] < W and 0 <= row[1] < P and 0 <= row[2] < C) or not (row[5] and row[5] > 0):
                more.append(f"jamaica.json: bad price row {row}")
                break
        if jm.get("weeks") != sorted(jm.get("weeks", [])):
            more.append("jamaica.json: weeks out of order")
tr_path = os.path.join(DATA, "trade.json")
if os.path.exists(tr_path):
    tr = load("trade.json")
    if tr:
        for p in tr.get("products", []):
            if not (p.get("hs") and p.get("name") and isinstance(p.get("us_imports_12m", {}).get("value"), (int, float))):
                more.append(f"trade.json: incomplete product {p.get('hs')}")
if more:
    print("\n".join("FAIL " + x for x in more))
    sys.exit(1)
print("Jamaica and trade data OK" + ("" if os.path.exists(tr_path) else " (trade.json not built yet: needs CENSUS_API_KEY)"))
