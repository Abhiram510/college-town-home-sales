# College-Town Home Sales

An interactive BDI 475 project exploring home sales around college towns. The site answers Questions 1–10, presents two data insights, and provides a separate filtered explorer with a coordinate map, comparisons, and shareable filter links.

## Live site

[College-Town Home Sales](https://abhiram510.github.io/college-town-home-sales/)

## Project files

| Path | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | Website, styles, and browser-side calculations and interactions |
| `assets/fonts/` | Open Sans and Noto Serif web fonts with their license notices |
| `data/college_town_home_sales.csv` | Source data read by the website |
| `docs/data_description_sheet.md` | Field definitions and documented data-quality issues |
| `AGENTS.md` | Project instructions for coding agents |
| `AGENT_LOG.md` | Work history and verification notes |
| `.github/workflows/pages.yml` | Publishes the repository root to GitHub Pages when `main` is updated |

## Data and calculations

The page reads `data/college_town_home_sales.csv` directly in the browser. Unless a question says otherwise, sale prices from $10,000 through $5,000,000 inclusive are valid. Q2 uses all rows; Q3 compares all rows with valid-price rows. Campus area is the `university` value, and city is `city` plus `state`. Q5 and Q8 calculate contract date minus list date only for valid-price sales with both dates. Q4 uses the year in `sale_date`; Q9 counts all rows with valid sale dates, regardless of price. Q7 groups valid-price sales by exact bedroom count; Q8 adds the visitor's custom price bounds; Q10 uses valid-price sales at or below the visitor's budget with at least the selected bedrooms and reports the median known campus distance. Q6 sums qualifying annual taxes and sale prices after requiring tax greater than zero and below 10% of sale price. Missing values are skipped where a calculation needs them, and repeated street addresses remain separate sales. Explorer filters combine by intersection; blank garage, basement, and fireplace values stay Unknown. Explorer filter state is encoded in the URL, and explorer controls do not filter Q1–Q10.

## Technology

Plain HTML, CSS, and JavaScript; calculations and interactions run in the visitor's browser. GitHub Pages publishes the repository root without a build step.

## AI-assisted development

The website was developed with OpenAI Codex, an AI coding agent powered by the GPT-6 model. Python was used separately to verify calculations against the source CSV.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
