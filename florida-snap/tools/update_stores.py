"""Download every SNAP retailer in Florida from USDA and write stores.json for the site."""
import datetime, json, os, subprocess, sys, tempfile

LAYER = "https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0"
FIELDS = "Store_Name,Store_Street_Address,Additonal_Address,City,Zip_Code,County,Store_Type,Latitude,Longitude"
PAGE = 1000
MIN_EXPECTED = 8000

def get_json(url, params):
    cmd = ["curl", "-fsSLG", "--retry", "3", "-m", "90", url]
    for key, value in params.items():
        cmd += ["--data-urlencode", f"{key}={value}"]
    try:
        reply = json.loads(subprocess.run(cmd, capture_output=True, text=True, timeout=400, check=True).stdout)
    except subprocess.CalledProcessError as e:
        raise RuntimeError(f"download failed: {e.stderr.strip()}") from e
    except (OSError, subprocess.TimeoutExpired, ValueError) as e:
        raise RuntimeError(f"bad or missing reply: {e}") from e
    if "error" in reply:
        raise RuntimeError(f"USDA service error: {reply['error']}")
    return reply

def fetch_stores():
    rows = []
    while True:
        page = get_json(LAYER + "/query", {"where": "State='FL'", "outFields": FIELDS, "returnGeometry": "false",
                                           "orderByFields": "ObjectId", "resultOffset": len(rows), "resultRecordCount": PAGE, "f": "json"})
        got = [f["attributes"] for f in page["features"]]
        rows += got
        if not got or not page.get("exceededTransferLimit"):
            return rows

def tidy(text):
    return " ".join(str(text or "").split())

def place_name(text):
    name = tidy(text).title()
    name = {"Miami Dade": "Miami-Dade", "Desoto": "DeSoto"}.get(name, name)
    return "Mc" + name[2:].capitalize() if name.startswith("Mc") and len(name) > 2 else name

def main():
    expected = get_json(LAYER + "/query", {"where": "State='FL'", "returnCountOnly": "true", "f": "json"})["count"]
    rows = fetch_stores()
    if len(rows) != expected or len(rows) < MIN_EXPECTED:
        raise RuntimeError(f"expected {expected} stores, got {len(rows)}; keeping the old file")
    edited = get_json(LAYER, {"f": "json"})["editingInfo"]["dataLastEditDate"] / 1000
    stores = [[tidy(r["Store_Name"]), tidy(f"{r['Store_Street_Address'] or ''} {r['Additonal_Address'] or ''}"), place_name(r["City"]), tidy(r["Zip_Code"]),
               place_name(r["County"]), tidy(r["Store_Type"]), round(r["Latitude"], 5), round(r["Longitude"], 5)]
              for r in rows if r["Latitude"] and r["Longitude"]]
    out = {"usda_updated": datetime.datetime.fromtimestamp(edited, datetime.timezone.utc).date().isoformat(),
           "columns": ["name", "address", "city", "zip", "county", "type", "lat", "lon"], "stores": stores}
    target = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "stores.json")
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=os.path.dirname(target), delete=False) as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    os.chmod(f.name, 0o644)
    os.replace(f.name, target)
    print(f"wrote {len(stores)} of {len(rows)} stores, USDA data dated {out['usda_updated']}")

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, KeyError, TypeError) as e:
        sys.exit(f"Update failed: {e}")
