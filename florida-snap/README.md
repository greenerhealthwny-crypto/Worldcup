# Florida SNAP Store Finder

Find stores, farms and markets in Florida that take SNAP (EBT), nearest first.

- `index.html`: the whole site. No tracking, no accounts. Location stays in the visitor's browser.
- `stores.json`: every SNAP-authorized retailer in Florida, from USDA's public SNAP retailer map service.
- `zips.json`: ZIP code center points from the US Census Bureau 2025 Gazetteer.
- `tools/update_stores.py`: run `python3 florida-snap/tools/update_stores.py` to refresh `stores.json`. It keeps the old file if the download is incomplete.

Not run by USDA or the State of Florida.
