# Recall Radar

A static GitHub Pages site with three tabs:

- **Recalls** (`index.html`): FDA and USDA food recalls from the last 120 days, plus active CDC outbreak investigations. Each recall has:
  - **What it does to the body**: the biology of the hazard (how the germ, toxin, allergen or contaminant causes harm), symptoms, when they start, who's most at risk and what to do.
  - **Swap it for**: crops with the same key nutrients as the recalled food, marked when they're in season in your state right now.
  - Filters for search, agency, hazard type and "sold in my state". **Check FDA for newer recalls** queries openFDA live from the browser.
- **Crop News** (`news.html`): FreshPlaza articles about food safety, food shortages and crop production problems. All other FreshPlaza news is left out.
- **In Season** (`season.html`): crops being harvested in a chosen month in each of 16 states from Florida to Maine, with a 12-month harvest bar for each crop and a link to the state's farm guide.

Site address once Pages is on: `https://greenerhealthwny-crypto.github.io/Worldcup/recall/`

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

Recall Radar can count visits with [GoatCounter](https://www.goatcounter.com), which is free for small sites and doesn't use cookies or store personal data. It's off until you add a code:

1. Sign up at goatcounter.com and pick a code, for example `recall-radar` (your dashboard is then `https://recall-radar.goatcounter.com`).
2. In `recall/app.js`, set `var GOATCOUNTER_CODE = 'recall-radar';` and push.

It counts page views on each tab, plus these clicks: `tab-*`, `open-biology`, `open-swaps`, `official-notice-fda` / `-usda`, `fda-live-check`, `fda-recalls-page`, `usda-recalls-page`, `cdc-outbreak`, `freshplaza-article` and `state-guide-<state>`. To count another link or button, give it `data-track="some-name"`. Visits from localhost aren't counted.
