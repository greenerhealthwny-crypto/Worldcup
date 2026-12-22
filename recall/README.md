# Recall Radar

A static GitHub Pages site with three tabs:

- **Recalls** (`index.html`): FDA and USDA food recalls from the last 120 days, plus active CDC outbreak investigations. Each recall has:
  - **What it does to the body**: the biology of the hazard (how the germ, toxin, allergen or contaminant causes harm), symptoms, when they start, who's most at risk and what to do.
  - **Swap it for**: crops with the same key nutrients as the recalled food, marked when they're in season in your state right now.
  - Filters for search, agency, hazard type and "sold in my state". **Check FDA for newer recalls** queries openFDA live from the browser.
- **Crop News** (`news.html`): FreshPlaza articles about food safety, food shortages and crop production problems. All other FreshPlaza news is left out.
- **In Season** (`season.html`): crops being harvested in a chosen month in each of 16 states from Florida to Maine, with a 12-month harvest bar for each crop and a link to the state's farm guide.

Site address once Pages is on: `https://greenerhealthwny-crypto.github.io/Worldcup/recall/`

The **Crop Log** tab opens the crop log at `https://greenerhealthwny-crypto.github.io/recall-watch.html/crop-log/`. It lives in the `recall-watch.html` repo, so change it there. Entries stay in the visitor's browser.

## Data

| File | What it holds | Updated by |
|---|---|---|
| `data/recalls.json` | Recalls and CDC outbreaks, already tagged by hazard and food group | `tools/fetch_feeds.py` (GitHub Action every 12 hours) |
| `data/news.json` | Filtered FreshPlaza articles | same |
| `data/knowledge.json` | Hazard biology explainers, the food groups' nutrients and substitute crops, and the matching rules | by hand |
| `data/seasons.json` | Harvest months by growing region, the 16 states and their farm-guide links | by hand |

**Sources:** openFDA food enforcement reports, the FDA food safety recalls RSS, the USDA FSIS recall API, CDC's US outbreak RSS, and FreshPlaza's global and North America RSS.

**USDA note:** FSIS blocks some automated servers. If a scheduled run can't reach it, the page says so in the status line and keeps the USDA recalls it already has. The USDA recalls page is linked on the Recalls tab.

## Changing things

- **Add or edit a hazard explainer** in `knowledge.json` → `hazards`. Order matters: the first matching rule becomes the main tag, so specific germs come before general ones, and `other` stays last.
- **Add a food group or substitute** in `knowledge.json` → `foods`. Proteins come before produce so "chicken salad" counts as poultry.
- **Fix a harvest window** in `seasons.json` → `crops[].months` (region → month numbers 1–12). Use `only` to limit a crop to certain states, as with cranberries (NJ, MA).
- After editing, run `python3 recall/tools/fetch_feeds.py --offline` to re-tag saved recalls, then `python3 tests/validate_recall.py`.
- To refresh the data by hand: `python3 recall/tools/fetch_feeds.py`, or run the "Recall Radar refresh (every 12 hours)" workflow from the Actions tab.

## Caveats

- Harvest windows are typical for each region. Weather, variety, elevation and greenhouses shift them, so the state guides have the final word.
- The health text is general education based on food microbiology and FSMA preventive-controls references. It's not medical advice.
- Hazard and food tags come from keyword rules, so an odd recall can be mis-tagged. The official notice link is always on the card.

## Visit counter

Visits and clicks on every Worldcup site (Recall Radar, Magic 8 Ball and Daily Strategy Drill) are counted by the shared `counter.js` at the repo root, using [GoatCounter](https://www.goatcounter.com): free for small sites, no cookies, no personal data. It's off until you set `GOATCOUNTER_CODE` in `counter.js`.

Recall Radar's tracked clicks: `tab-*`, `open-biology`, `open-swaps`, `official-notice-fda` / `-usda`, `fda-live-check`, `fda-recalls-page`, `usda-recalls-page`, `cdc-outbreak`, `freshplaza-article` and `state-guide-<state>`. The link page (github.com/greenerhealthwny-crypto/Greenerhealthlinktree) tracks `link-<site>`. To count another link or button, give it `data-track="some-name"`.

## Jamaica Prices, Seller Edge and US Trade tabs

- **Jamaica Prices** (`jamaica.html`): weekly farmgate prices (J$/kg) for 47 crops in 13 parishes, with change between any two weeks and every parish's price per crop.
- **Seller Edge** (`seller.html`): pick where you grow or buy and where you sell (a parish, the best-paying parish, or Florida). Each crop gets an edge score out of 100 from margin after transport, how cheaply you buy versus the national median, how scarce it is in your market, and price momentum. It lists supply gaps in your market, and in the Florida view shows your cost in US$/lb beside what US importers pay.
- **US Trade** (`trade.html`): official US Census Bureau trade figures for the produce Jamaica grows: US imports by supplier country, Jamaica's share, US import price per kg against Jamaican farmgate cost, Florida's imports, and the top US and Florida export markets for fruit and vegetables. This is the data behind ITA's [TradeStats Express](https://www.trade.gov/tradestats-express-national-and-state-trade-data) and the Census [Global Market Finder](https://www.census.gov/library/visualizations/interactive/export-markets.html), both linked on the tab.
- **Container calculator** (`import-calculator.html`): Caribbean to Florida landed cost per container and per lb.

### Adding a new Farmgate report

1. Save the weekly `.xlsx` into `recall/data/jamaica-reports/` (any file name).
2. Run `pip install openpyxl` once, then `python3 recall/tools/jamaica_prices.py`. Exact duplicate files are skipped, and a week reported twice keeps one copy.
3. Commit `recall/data/jamaica.json` and the new report.

### Turning on the US trade data

`recall/tools/trade_stats.py` reads the Census International Trade API, which needs a free key:

1. Request one at https://api.census.gov/data/key_signup.html (it arrives by email).
2. On GitHub: Worldcup → Settings → Secrets and variables → Actions → New repository secret. Name `CENSUS_API_KEY`, value the key.
3. The 12-hourly refresh then rebuilds `recall/data/trade.json`. Census publishes each month's trade data about five weeks after the month ends, so new figures arrive monthly. If Census is down, the recall refresh still runs and the tab keeps its last data.

Tracked items (HS6): yams, sweet potatoes, taro (dasheen), yautia (coco), plantains, bananas, ginger, turmeric, peppers, pineapples, papayas, watermelons, tomatoes, cucumbers, pumpkins and carrots. Edit `PRODUCTS` in `trade_stats.py` to change them.
