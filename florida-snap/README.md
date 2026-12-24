# Florida Food Finder

Find Florida stores that take SNAP (EBT), and food pantries with the days they give out food, nearest first.

- `index.html`: the whole site. No tracking, no accounts. Location stays in the visitor's browser.
- `stores.json`: every SNAP-authorized retailer in Florida, from USDA's public SNAP retailer map service.
- `pantries.json`: food pantries. Data from Feed America, feedam.org, EIN 92-1761881 (CC BY 4.0), changed: duplicates removed, times reformatted, local entries added.
- `tools/local_pantries.json`: places near Newberry and Gainesville taken from the food bank or the pantry itself. Edit this file to fix days or times, then run `tools/update_pantries.py`.
- `zips.json`: ZIP code center points from the US Census Bureau 2025 Gazetteer.
- `tools/update_stores.py`: run `python3 florida-snap/tools/update_stores.py` to refresh `stores.json`. It keeps the old file if the download is incomplete.

Not run by USDA or the State of Florida.
