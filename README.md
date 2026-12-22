\# Used Car Listing Analyzer (`car-repair-calc`)



A web application for estimating hidden investments, repair costs, and the feasibility of buying a used car based on photos, the seller's listing text, and the buyer's comment.



\*\*Demo:\*\* \[https://mng2207.github.io/car-repair-calc/](https://mng2207.github.io/car-repair-calc/)



\## Key Features



* **Photo upload and analysis** — paste, drag or select up to six images. The GitHub Pages demo runs YOLO11m and YOLO11n in the browser. The first analysis downloads about 42 MB. See [model sources and usage terms](VISION.md).

\* \*\*Text Parsing \& Source Prioritization\*\* — morphological and phrase-based analysis accounting for negations, already purchased parts, paired components, and source priority: photo analysis results and the buyer's comment take precedence over the seller's description.

\* \*\*Car, Parts \& Regional Databases\*\* — local databases for makes, models, and generations (`car\_specs\_db.js`), fault and service categories (`parts\_db.js`), Russian cities and regions with slugs for searching on Avito, Drom, and Yandex Market/Services (`regions\_db.js`), and parser dictionaries (`parser\_dicts.js`).

\* \*\*Bodywork \& Annual Ownership\*\* — separate calculations for local or full repainting and welding jobs by price tier, plus annual ownership cost estimation (fuel/kWh, insurance, and transport tax based on horsepower and selected region).

\* \*\*Purchase "Sense-o-Meter"\*\* — a visual gauge showing the ratio of average repair costs and annual ownership to the car's price.

\* \*\*Manual Adjustment \& Persistence\*\* — edit item amounts, delete entries, add custom items, and auto-save state to `localStorage`.



\## Project Structure



* `index.html` and `styles.css` — markup and responsive styling for the three steps.
* `app.js` — UI, photo uploads, estimate editing and persistence.
* `repair-estimate.js` — text parsing, merging photo findings and repair pricing.
* `ownership.js` — annual costs and regional vehicle tax.
* `server.py` — local server with optional photo API support. GitHub Pages runs the models in the browser.
* `tests/parts-db.test.cjs` — check the catalog and sample estimates with `node tests/parts-db.test.cjs`.

\* `car\_specs\_db.js` — database of makes, models, generations, and specs (fuel consumption, horsepower).

\* `parts\_db.js` — database of faults, parts, services, and search queries.

\* `regions\_db.js` — list of Russian locations and mapping to marketplace slugs.

\* `parser\_dicts.js` — dictionaries for normalization, defects, negations, and regular expressions.



\## Running \& Deployment



This project is a static web application with no backend build step. To run it locally, open `index.html` via any local web server (e.g., Live Server in VS Code or `python -m http.server`) so that external `.js` modules load properly. Deployment is configured via GitHub Pages.



\## Roadmap



\* Expanding local databases of models, specs, and regional tax rates.

\* Improving defect recognition accuracy from photos and handling complex listing scenarios.

\* Adding extra pre-purchase checks and report export functionality.

