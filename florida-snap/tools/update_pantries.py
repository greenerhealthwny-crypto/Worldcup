"""Build pantries.json: Feed America's open Florida listings plus the locally checked list."""
import datetime, json, os, re, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
BULK = "https://feedam.org/api/resources/bulk"
GEOCODER = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
KINDS = {"food_pantry": "Food pantry", "food_bank": "Food bank", "soup_kitchen": "Hot meals", "mobile_pantry": "Mobile pantry"}
DAYS = {"sun": 0, "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6}
NOT_A_PANTRY = re.compile(r"\bWIC\b|Public Schools|Auto Sales|Red Cross|^Bread of the Mighty", re.I)  # Bread of the Mighty: its warehouse gives out no groceries
MIN_EXPECTED = 2000

def get_json(url, params):
    cmd = ["curl", "-fsSLG", "--retry", "2", "-m", "60", "-A", "florida-snap-store-finder", url]
    for key, value in params.items():
        cmd += ["--data-urlencode", f"{key}={value}"]
    try:
        return json.loads(subprocess.run(cmd, capture_output=True, text=True, timeout=200, check=True).stdout)
    except subprocess.CalledProcessError as e:
        raise RuntimeError(f"download failed: {e.stderr.strip()}") from e
    except (OSError, subprocess.TimeoutExpired, ValueError) as e:
        raise RuntimeError(f"bad or missing reply: {e}") from e

def fetch_listings():
    rows = []
    for kind in KINDS:
        page = 1
        while True:
            reply = get_json(BULK, {"page": page, "limit": 500, "format": "json", "state": "FL", "type": kind})
            rows += reply["resources"]
            if not reply["resources"] or len(reply["resources"]) < reply["limit"]:
                break
            page += 1
            time.sleep(0.5)
    return rows

def day_numbers(key):
    names = [DAYS[p] for p in re.findall(r"sun|mon|tue|wed|thu|fri|sat", key.lower())]
    if len(names) == 2 and re.search(r"-|to", key):
        return [(names[0] + i) % 7 for i in range((names[1] - names[0]) % 7 + 1)]
    return list(range(7)) if re.search(r"daily|every", key, re.I) else names

def clock(hour, minute):
    hour, minute = int(hour), int(minute)
    return f"{hour % 12 or 12}{':%02d' % minute if minute else ''} {'AM' if hour < 12 else 'PM'}"

def tidy_time(text):
    text = re.sub(r"\b(\d{2}):(\d{2})-(\d{2}):(\d{2})\b", lambda m: f"{clock(m[1], m[2])} to {clock(m[3], m[4])}", str(text).strip())
    text = re.sub(r"(\d)\s*([ap])\.?m\b\.?", lambda m: f"{m[1]} {m[2].upper()}M", text, flags=re.I)
    text = re.sub(r"([AP]M)\s*-\s*(\d)", r"\1 to \2", text)
    text = ", ".join(dict.fromkeys(p.strip() for p in text.split(",")))
    return "" if re.search(r"\b(10|11)(:\d\d)? PM\b|\b(12|1|2|3|4)(:\d\d)? AM\b", text) else text  # late-night times are data errors

def parse_schedule(raw):
    try:
        hours = json.loads(raw) if raw else {}
    except ValueError:
        return []
    if not isinstance(hours, dict):
        return []
    found = {}
    for key, value in hours.items():
        if value and not re.search(r"closed", str(value), re.I):
            for day in day_numbers(key):
                found[day] = tidy_time(value)
    return [[day, 0, found[day], ""] for day in sorted(found)]

def locate(entry, zips):
    if "near" in entry:  # the Census map has no match, so use a known spot close by
        return round(entry["near"][0], 5), round(entry["near"][1], 5), True
    try:
        hits = get_json(GEOCODER, {"address": f"{entry['address'].split(',')[0]}, {entry['city']}, FL {entry['zip']}", "benchmark": "Public_AR_Current", "format": "json"})["result"]["addressMatches"]
        if hits:
            return round(hits[0]["coordinates"]["y"], 5), round(hits[0]["coordinates"]["x"], 5), True
    except (RuntimeError, KeyError) as e:
        print(f"no street match for {entry['name']}: {e}", file=sys.stderr)
    return (*zips[entry["zip"]], False)

def simple(text):
    return re.sub(r"[^a-z0-9]", "", str(text or "").lower())

STREET = {"north": "n", "south": "s", "east": "e", "west": "w", "northeast": "ne", "northwest": "nw", "southeast": "se", "southwest": "sw", "saint": "st", "county": "co", "road": "rd", "street": "st", "avenue": "ave", "place": "pl"}

def street_key(address, city):
    """House number, direction and street, so '601 Northeast 19th Street' and '601 NE 19th St Suite 30' match."""
    words = [STREET.get(w, w) for w in re.findall(r"[a-z0-9]+", str(address or "").lower().replace(".", ""))]
    return (" ".join(words[:3]), simple(city)) if words and words[0].isdigit() and len(words) > 2 else None

OLD_AREA = {"newberry", "gainesville", "alachua", "high springs", "archer", "trenton"}  # Feed America mixes up these towns

def replacer(local):
    """Return a test for listings that a local entry stands in for: same street address, or a name in "replaces" in the same town."""
    streets = {street_key(e["address"], e["city"]) for e in local} - {None}
    names = [(part.lower(), OLD_AREA if e["city"].lower() in OLD_AREA else {e["city"].lower()}) for e in local for part in e.get("replaces", [])]
    def is_replaced(name, address, city):
        town = city.lower().strip(" ,")
        return street_key(address, city) in streets or any(part in name.lower() and town in towns for part, towns in names)
    return is_replaced

def local_row(e, lat, lon):
    return [e["name"], e["address"], e["city"], e["zip"], e["phone"], e.get("kind", "Food pantry"), lat, lon,
            [[s["day"], s.get("weeks", 0), s["time"], s.get("note", "")] for s in e.get("schedule", [])], e.get("note", ""), e["source"], e["checked"]]

def main():
    with open(os.path.join(HERE, "local_pantries.json"), encoding="utf-8") as f:
        local = json.load(f)
    with open(os.path.join(HERE, "..", "zips.json"), encoding="utf-8") as f:
        zips = json.load(f)
    raw = fetch_listings()
    if len(raw) < MIN_EXPECTED:
        raise RuntimeError(f"only {len(raw)} listings came back; keeping the old file")
    out, is_replaced = [], replacer(local)
    for e in local:
        lat, lon, exact = locate(e, zips)
        print("placed" if exact else "ZIP center only", "|", e["name"], lat, lon)
        out.append(local_row(e, lat, lon))
    best = {}
    for r in raw:
        name, city = " ".join((r["name"] or "").split()), " ".join((r["city"] or "").split()).title()
        if not name or r["lat"] is None or r["lng"] is None or NOT_A_PANTRY.search(name):
            continue
        if not (24 < r["lat"] < 31.5 and -88 < r["lng"] < -79.5):
            continue
        if is_replaced(name, r["address"], city):
            continue
        row = [name, " ".join((r["address"] or "").split()), city, r["zip"] or "", r["phone"] or "", KINDS[r["resource_type"]], round(r["lat"], 5), round(r["lng"], 5),
               parse_schedule(r["hours_json"]), "", "Feed America", r["last_verified_date"] or ""]
        key = (simple(row[1])[:14] or simple(name), simple(city))
        if key not in best or (bool(row[8]), row[11]) > (bool(best[key][8]), best[key][11]):
            if key in best and not row[4]: row[4] = best[key][4]
            best[key] = row
        elif not best[key][4]:
            best[key][4] = row[4]
    out += best.values()
    target = os.path.join(HERE, "..", "pantries.json")
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=os.path.dirname(target), delete=False) as f:
        json.dump({"built": datetime.date.today().isoformat(), "columns": ["name", "address", "city", "zip", "phone", "kind", "lat", "lon", "schedule [day, weeks of month, time, note]", "note", "source", "checked"], "pantries": out}, f, ensure_ascii=False, separators=(",", ":"))
    os.chmod(f.name, 0o644)
    os.replace(f.name, target)
    print(f"wrote {len(out)} places, {sum(bool(p[8]) for p in out)} with days listed")

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, KeyError, TypeError, ValueError) as e:
        sys.exit(f"Update failed: {e!r}")
