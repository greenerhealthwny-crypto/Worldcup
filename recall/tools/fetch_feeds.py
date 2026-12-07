#!/usr/bin/env python3
"""Pull food recalls, outbreak notices and FreshPlaza news into recall/data/.

Sources
  FDA      openFDA food enforcement reports (api.fda.gov) and the FDA food safety recalls RSS
  USDA     FSIS recall API (meat, poultry, egg products). FSIS blocks some servers;
           if it fails, the USDA recalls already saved are kept.
  CDC      US foodborne outbreak RSS
  News     FreshPlaza global and North America RSS, filtered for food safety,
           shortages and crop production problems

Each recall is tagged with a hazard (biology explainer) and a food group
(nutrient-matched substitute crops) using data/knowledge.json, the same rules
the web page uses.

Usage: python3 recall/tools/fetch_feeds.py [--days 120] [--offline]
Standard library only. Exit code 0 unless every recall source failed.
"""
import argparse
import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), "data")
UA = "Mozilla/5.0 (compatible; recall/1.0; +https://github.com/greenerhealthwny-crypto/Worldcup)"

OPENFDA = "https://api.fda.gov/food/enforcement.json"
FDA_RSS = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/food-safety-recalls/rss.xml"
FSIS_API = "https://www.fsis.usda.gov/fsis/api/recall/v/1"
CDC_RSS = "https://tools.cdc.gov/api/v2/resources/media/285676.rss"
FRESHPLAZA = [
    "https://www.freshplaza.com/north-america/rss.xml",
    "https://www.freshplaza.com/rss.xml",
]

# Topics are matched on the headline. The summary only counts for named pathogens,
# because summaries often mention agencies ("Directorate of Food Safety") in passing.
NEWS_TOPICS = {
    "food_safety": r"recall|outbreak|salmonella|listeria|e\. ?coli|cyclospora|hepatitis|contaminat|food safety|pathogen|residue|foodborne|fsma|traceability",
    "shortage": r"shortage|short supply|tight supply|limited (supply|volume)|scarc|supply (gap|concern)|deficit|prices? (soar|surge|spike|jump|climb)|record (high )?prices|empty shelves|undersuppl|impossible to find|hard to find",
    "crop_issue": r"frost|freeze|drought|heat ?wave|summer heat|hail|flood|hurricane|cyclone|storm|el ni[nñ]o|la ni[nñ]a|(crop|plant|fungal|bacterial) disease|blight|virus|\bpests?\b|fung|mildew|wilt|yields? (fall|drop|declin|down|reduc)|reduces? .*yields|crop (falls|loss|failure|damage|down)|(falls|drops|declines?|down) \d+ ?%|forecast to decline|cuts? .*forecast|smaller (crop|sizing|harvest)|didn'?t grow|wildfire|water restriction|threatens",
}
SUMMARY_SAFETY = r"salmonella|listeria|e\. ?coli|cyclospora|hepatitis a|norovirus|botulism|recall(ed)? "


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def clean(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    return re.sub(r"\s+", " ", text).strip()


def iso_from_yyyymmdd(s):
    try:
        return dt.datetime.strptime(s, "%Y%m%d").date().isoformat()
    except (TypeError, ValueError):
        return None


def iso_from_rfc822(s):
    try:
        return email.utils.parsedate_to_datetime(s).date().isoformat()
    except (TypeError, ValueError, IndexError):
        return None


def iso_any(s):
    """Best-effort date from the formats FSIS and RSS feeds use."""
    s = str(s or "").strip()
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return "-".join(m.groups())
    m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", s)
    if m:
        return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    return iso_from_rfc822(s) if s else None


def parse_rss(raw):
    text = raw.decode("utf-8-sig", errors="replace")
    if "<!DOCTYPE" in text or "<!ENTITY" in text:  # RSS never needs these; refuse entity tricks
        raise ValueError("feed contains a DOCTYPE/ENTITY declaration")
    root = ET.fromstring(text)
    for item in root.iter("item"):
        yield {
            "title": clean(item.findtext("title")),
            "link": (item.findtext("link") or "").strip(),
            "date": iso_from_rfc822(item.findtext("pubDate")),
            "summary": clean(item.findtext("description"))[:400],
        }


# ---------------------------------------------------------------- classification
class Classifier:
    def __init__(self, knowledge):
        self.hazards = [(h["key"], re.compile(h["match"], re.I)) for h in knowledge["hazards"]]
        self.foods = [(f["key"], re.compile(f["match"], re.I)) for f in knowledge["foods"]]

    def hazards_for(self, reason):
        keys = [k for k, rx in self.hazards if k != "other" and rx.search(reason or "")]
        return keys or ["other"]

    def food_for(self, product):
        for k, rx in self.foods:
            if rx.search(product or ""):
                return k
        return None

    def tag(self, rec):
        rec["hazards"] = self.hazards_for(rec.get("reason", ""))
        rec["hazard"] = rec["hazards"][0]
        rec["food"] = self.food_for(rec.get("product", "") + " " + rec.get("title", ""))
        return rec


# ---------------------------------------------------------------- sources
def from_openfda(days):
    since = (dt.date.today() - dt.timedelta(days=days)).strftime("%Y%m%d")
    until = dt.date.today().strftime("%Y%m%d")
    results = []
    for skip in range(0, 1000, 200):  # openFDA caps limit at 1000 and skip+limit at 26000
        q = urllib.parse.urlencode({
            "search": f"report_date:[{since} TO {until}]",
            "sort": "report_date:desc",
            "limit": "200",
            "skip": str(skip),
        })
        page = json.loads(fetch(f"{OPENFDA}?{q}")).get("results", [])
        results += page
        if len(page) < 200:
            break
    out = []
    for r in results:
        product = clean(r.get("product_description"))
        out.append({
            "id": "fda-" + r.get("recall_number", r.get("event_id", "")),
            "source": "FDA",
            "title": short_title(product),
            "product": product[:600],
            "reason": clean(r.get("reason_for_recall")),
            "firm": r.get("recalling_firm"),
            "classification": r.get("classification"),
            "status": r.get("status"),
            "distribution": clean(r.get("distribution_pattern"))[:300],
            "states": states_in(r.get("distribution_pattern", "") + " " + r.get("state", "")),
            "date": iso_from_yyyymmdd(r.get("recall_initiation_date")) or iso_from_yyyymmdd(r.get("report_date")),
            "reported": iso_from_yyyymmdd(r.get("report_date")),
            "url": "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
        })
    return out


def from_fda_rss():
    out = []
    for it in parse_rss(fetch(FDA_RSS)):
        text = it["title"] + " " + it["summary"]
        out.append({
            "id": "fdarss-" + re.sub(r"\W+", "-", it["link"].rstrip("/").split("/")[-1])[:80],
            "source": "FDA",
            "title": it["title"],
            "product": text,
            "reason": text,
            "firm": None,
            "classification": "Press release",
            "status": "Announced",
            "distribution": "",
            "states": states_in(text),
            "date": it["date"],
            "reported": it["date"],
            "url": it["link"],
        })
    return out


def from_fsis(days):
    data = json.loads(fetch(FSIS_API))
    cutoff = (dt.date.today() - dt.timedelta(days=days)).isoformat()
    out = []
    for r in data if isinstance(data, list) else data.get("data", []):
        g = lambda *ks: next((r.get(k) for k in ks if r.get(k)), "")  # noqa: E731
        date = iso_any(g("field_recall_date", "field_date", "recall_date"))
        if date and date < cutoff:
            continue
        title = clean(g("field_title", "title"))
        product = clean(g("field_product_items", "field_summary", "field_title"))
        reason = clean(g("field_recall_reason", "field_summary", "field_title"))
        out.append({
            "id": "fsis-" + str(g("field_recall_number", "field_archive_recall", "nid") or re.sub(r"\W+", "-", title)[:60]),
            "source": "USDA",
            "title": title or short_title(product),
            "product": (title + " " + product)[:600],
            "reason": reason + " " + clean(g("field_summary"))[:300],
            "firm": clean(g("field_establishment")),
            "classification": clean(g("field_recall_classification", "field_risk_level")),
            "status": clean(g("field_recall_type")) or "Active",
            "distribution": clean(g("field_states"))[:300],
            "states": states_in(g("field_states")),
            "date": date,
            "reported": date,
            "url": g("field_recall_url", "url") or "https://www.fsis.usda.gov/recalls",
        })
    return out


def from_cdc():
    out = []
    for it in parse_rss(fetch(CDC_RSS)):
        if not re.search(r"salmonella|listeria|e\. ?coli|botul|cyclospora|hepatitis|vibrio|norovirus|campylobacter|outbreak linked", it["title"], re.I):
            continue
        out.append({"id": "cdc-" + re.sub(r"\W+", "-", it["link"])[-60:], "source": "CDC",
                    "title": it["title"], "summary": it["summary"], "date": it["date"], "url": it["link"]})
    return out


def from_freshplaza():
    seen, out = set(), []
    rx = {k: re.compile(v, re.I) for k, v in NEWS_TOPICS.items()}
    srx = re.compile(SUMMARY_SAFETY, re.I)
    errors = []
    for url in FRESHPLAZA:
        try:
            items = list(parse_rss(fetch(url)))
        except Exception as e:  # keep the other feed
            errors.append(f"{url}: {e}")
            continue
        for it in items:
            m = re.search(r"/article/(\d+)/", it["link"])
            key = m.group(1) if m else it["link"]  # same article appears in both feeds
            if key in seen:
                continue
            seen.add(key)
            topics = [k for k, r in rx.items() if r.search(it["title"])]
            if "food_safety" not in topics and srx.search(it["summary"]):
                topics.append("food_safety")
            if topics:
                out.append({**it, "topics": topics, "source": "FreshPlaza"})
    if not out and errors:
        raise RuntimeError("; ".join(errors))
    return out


# ---------------------------------------------------------------- helpers
STATE_NAMES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas",
    "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts",
    "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana",
    "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico",
    "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
    "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
    "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington",
    "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}
_NAME_RX = re.compile(r"\b(" + "|".join(sorted(STATE_NAMES.values(), key=len, reverse=True)) + r")\b", re.I)
_CODE_RX = re.compile(r"\b(" + "|".join(STATE_NAMES) + r")\b")
_NATION_RX = re.compile(r"nationwide|nation-wide|all states|throughout the (u\.?s|united states)|across the (u\.?s|country)", re.I)


def states_in(text):
    text = text or ""
    if _NATION_RX.search(text):
        return ["ALL"]
    by_name = {v.lower(): k for k, v in STATE_NAMES.items()}
    found = {by_name[m.lower()] for m in _NAME_RX.findall(text)}
    found |= {c for c in _CODE_RX.findall(text) if c not in ("IN", "OR", "ME") or len(text) < 400}
    return sorted(found)


def short_title(product):
    first = re.split(r"[.;]|, (?:net|NET|Net) ", product or "", maxsplit=1)[0]
    return (first[:110] + "…") if len(first) > 110 else first


def load(path, default):
    """Read a JSON object; fall back to `default` if the file is missing, unreadable,
    not valid JSON (ValueError covers JSONDecodeError and UnicodeDecodeError) or not an object."""
    try:
        with open(path, encoding="utf-8") as f:
            obj = json.load(f)
    except (OSError, ValueError):
        return default
    return obj if isinstance(obj, dict) else default


def save(path, obj):
    """Write JSON atomically. On failure, remove the temp file and stop with a clear message."""
    tmp = path + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(obj, f, indent=1, ensure_ascii=False)
            f.write("\n")
        os.replace(tmp, path)
    except OSError as e:
        try:
            os.remove(tmp)
        except OSError:
            pass
        sys.exit(f"could not write {path}: {e}")


def run(name, fn, status, *args):
    try:
        items = fn(*args)
        status.append({"name": name, "ok": True, "count": len(items)})
        return items
    except Exception as e:  # report and keep going
        status.append({"name": name, "ok": False, "count": 0, "error": f"{type(e).__name__}: {e}"[:200]})
        print(f"[warn] {name}: {e}", file=sys.stderr)
        return None


def merge(new_items, old_items, failed_prefixes, cutoff):
    """New items win. Old items are kept only if the feed they came from failed this run.
    Feeds are told apart by id prefix (fda-, fdarss-, fsis-), so one FDA feed failing
    keeps its own items even when the other FDA feed works."""
    by_id = {}
    for it in old_items:
        if str(it.get("id", "")).startswith(tuple(failed_prefixes)):
            by_id[it["id"]] = it
    for it in new_items:
        by_id[it["id"]] = it
    when = lambda x: x.get("reported") or x.get("date") or ""  # noqa: E731
    keep = [it for it in by_id.values() if (when(it) or "9999") >= cutoff]
    return sorted(keep, key=when, reverse=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--days", type=int, default=120, help="keep items newer than this many days")
    ap.add_argument("--offline", action="store_true", help="re-tag saved data without fetching")
    a = ap.parse_args()

    knowledge = load(os.path.join(DATA, "knowledge.json"), None)
    if not knowledge:
        sys.exit("data/knowledge.json is missing or invalid")
    clf = Classifier(knowledge)
    rpath, npath = os.path.join(DATA, "recalls.json"), os.path.join(DATA, "news.json")
    old_r, old_n = load(rpath, {}), load(npath, {})
    cutoff = (dt.date.today() - dt.timedelta(days=a.days)).isoformat()
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()

    if a.offline:
        recs = [clf.tag(r) for r in old_r.get("recalls", [])]
        save(rpath, {**old_r, "recalls": recs})
        print(f"re-tagged {len(recs)} recalls")
        return

    status = []
    feeds = {  # id prefix -> items (None if the feed failed)
        "fda-": run("FDA enforcement reports (openFDA)", from_openfda, status, a.days),
        "fdarss-": run("FDA recall announcements (RSS)", from_fda_rss, status),
        "fsis-": run("USDA FSIS recalls", from_fsis, status, a.days),
    }
    failed_prefixes = {k for k, v in feeds.items() if v is None}
    new = [clf.tag(r) for v in feeds.values() if v for r in v]
    recalls = merge(new, old_r.get("recalls", []), failed_prefixes, cutoff)

    cdc = run("CDC outbreak notices", from_cdc, status)
    outbreaks = cdc if cdc is not None else old_r.get("outbreaks", [])

    save(rpath, {"updated": now, "sources": status, "recalls": recalls, "outbreaks": outbreaks})

    nstatus = []
    fp = run("FreshPlaza", from_freshplaza, nstatus)
    # Feeds only show the latest ~40 items, so keep earlier relevant articles until they age out.
    by_link = {x["link"]: x for x in old_n.get("articles", []) if (x.get("date") or "") >= cutoff}
    by_link.update({x["link"]: x for x in fp or []})
    articles = sorted(by_link.values(), key=lambda x: x.get("date") or "", reverse=True)[:300]
    save(npath, {"updated": now, "sources": nstatus, "articles": articles})

    print(f"recalls: {len(recalls)}  outbreaks: {len(outbreaks)}  news: {len(articles)}")
    for s in status + nstatus:
        print(("  ok  " if s["ok"] else "  FAIL") + f" {s['name']}: {s['count']}" + (f"  ({s.get('error')})" if not s["ok"] else ""))
    if failed_prefixes == set(feeds):
        sys.exit(1)


if __name__ == "__main__":
    main()
