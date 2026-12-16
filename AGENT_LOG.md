# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-11-20: Built the college-town home sales homepage

- **Asked:** "Build a clean, modern homepage for my BDI 475 College-Town Home Sales project. Replace the under-construction placeholder, display median home sale prices for each city, exclude sales below $10,000, sort highest to lowest, show qualifying-sale counts, format whole-dollar prices, keep the original dataset files unchanged, work with GitHub Pages, and create a pull request."
- **Agent produced:** A responsive HTML/CSS/JavaScript homepage that loads the CSV, calculates city medians and qualifying-sale counts, and sorts the rankings highest to lowest.
- **Checked or changed:** Compared the browser calculation approach with an independent Python calculation of the CSV and verified the rendered desktop/mobile page in Playwright with no console errors. No original dataset files were changed. An initial README patch used outdated surrounding text and was rejected; I caught the mismatch by re-reading the file and reapplied an exact update.

## 2026-12-15: Added project analysis questions 1–6

- **Asked:** "ok cool, lets build off what we already have from part 1 instead of starting from scratch. i wanna do this project in multiple rounds so for now lets just focus on questions 1-6." "make sure each question has its own section labeled Q1-Q6, a written answer with the actual numbers, and a chart showing the results." "also make sure all the answers are calculated from the actual dataset and arent hardcoded. independently verify the answers using python or another method so we know the calculations are correct." "when ur done, send me the answers for all 6 questions, what you changed, what you tested, and anything that still needs fixing. dont start Q7-Q10 yet or merge into main."
- **Agent produced:** Expanded the existing page with six data-driven question sections, dynamic answers, charts, and supporting tables; kept the established colors and the root-published GitHub Pages workflow. Updated the README's project summary and data notes.
- **Checked or changed:** Independently calculated Q1–Q6 from the unchanged CSV with Python, including valid-price filtering for Q5. Ran the JavaScript with the CSV and a mock DOM to confirm all six answers, charts, and expected table row counts render. `node --check app.js`, the rendered-result checks, and the HTML section/id check passed. The first syntax check caught a missing template-literal delimiter in the Q3 table renderer; fixed it and reran the checks. No dataset file or Pages workflow was changed, and work stopped at Q6.

## 2026-12-15: Fixed CSV path resolution in previews

- **Asked:** "i opened the website preview and it says “The answers could not be calculated. Could not load data (404)”. none of the questions or charts are showing up. can you figure out why the csv isnt loading and fix it? make sure it works in both the preview and on github pages. dont change the original dataset or hardcode any answers. test that all 6 questions and charts actually render in the browser before moving on. dont start q7-q10 yet."
- **Agent produced:** Resolve the CSV relative to the loaded `app.js` first, then try the document-relative path as a fallback. If both requests fail, show the paths and HTTP/network errors. The existing Pages-relative folder layout remains supported.
- **Checked or changed:** Chromium/Playwright loaded the CSV with HTTP 200 and rendered all six answer sections and charts from the preview root and a GitHub Pages-style repository subpath. A mismatched document-base preview used the script-relative URL successfully; a second fixture confirmed the document-relative fallback works when the script-relative CSV path returns 404. Verified chart marks, table row counts, answer text, and zero browser console errors. `node --check app.js` and `git diff --check` passed. The first mismatched-base fixture used a cross-origin script route and timed out; I corrected it to a same-origin test fixture and reran it successfully. The original CSV and Pages workflow were unchanged.

## 2026-12-15: Added interactive Questions 7–10

- **Asked:** "ok the first 6 questions look good and the website is loading properly now. lets work on questions 7-10 next." "Q7: let the user select an exact number of bedrooms and find which city has the lowest median sale price. show the median sale price and number of qualifying sales for each city." "Q8: let the user enter a minimum and maximum sale price and find which city has the shortest median days on market. show the median days on market and number of sales used for each city. both price inputs should allow custom numbers, not just preset ranges." "Q9: let the user select a city and year and show the number of sales for each month from january to december. identify which month had the most sales. use all rows with a valid sale date for this question, regardless of sale price." "Q10: let the user select a campus area, enter a maximum budget, and select a minimum number of bedrooms. show the median distance to campus in miles and the number of homes meeting the conditions. the budget should allow custom numeric input." "test multiple different input combinations for each question and independently verify the calculations using python. also test the actual website in the browser." "update the agent log and stop after finishing Q7-Q10."
- **Agent produced:** Added interactive Q7–Q10 sections with data-derived bedroom, city/year, and campus options; custom price and budget inputs; live written answers, charts, and tables; tie reporting; and explicit validation/empty states. Updated the heading to ten questions and refreshed the README.
- **Checked or changed:** Chromium/Playwright verified unchanged Q1–Q6 answers, multiple choices and numeric ranges for Q7–Q10, tie cases, reversed/empty inputs, and no-match states. All ten charts had marks, monthly Q9 output contained all 12 months, the CSV returned HTTP 200, and there were no browser console or page errors. Repeated the load at a GitHub Pages-style repository subpath. Independently recalculated Q7–Q10 sample combinations in Python, including Q9 Gainesville 2024’s 1,802 valid-date sales despite two prices below $10,000. My first Python pass used descriptive field names that do not exist in this CSV; checking its header exposed the mistake, and I reran the calculations with the actual `beds` and `miles_to_campus` fields. `node --check app.js` and `git diff --check` passed. The original dataset and Pages workflow were unchanged.

## 2026-12-15: Added Part 2 Insights

- **Asked:** "Now implement Part 2: Insights, following the original assignment instructions exactly. Create a clearly labeled Insights section after Question 10 and before the About the Data section. Insight 1: Read the 'Five things that will bite you' section in docs/data_description_sheet.md. Select one documented data-quality problem. Write a 150–300 word explanation of the problem, how our website handles it, and how it affects the analytical results. Calculate actual before-and-after numbers directly from the CSV. Include at least one supporting chart or table. Independently verify all numerical claims. Insight 2: Write a 150–300 word reflection comparing the coding agent workflow with traditional pandas or SQL analysis in a Jupyter notebook. Use a natural undergraduate student writing style. Reference specific experiences from this project, including CSV path debugging, interactive controls, independent Python verification, and browser testing. Explain the advantages, disadvantages, and workflow preference. Do not invent experiences or personal opinions. Flag anything requiring my confirmation. Preserve the existing design, colors, typography, and all Q1–Q10 calculations and functionality. Update About the Data to explicitly mention that Question 9 uses all rows with valid sale dates regardless of sale price. Do not implement Part 3 yet. Before making changes, explain your implementation plan and wait for my approval."
- **Agent produced:** Added an Insights section after Q10 and before About the Data. Insight 1 compares valid-price State College sale medians with all rows retained versus a hypothetical one-row-per-address result, calculated dynamically from the CSV; Insight 2 recounts verified project events and flags the personal workflow preference for the author to confirm. Updated About the Data and README.
- **Checked or changed:** The independently verified Python result was 1,348 State College valid-price rows at a $430,000 median, versus 1,301 first-seen unique-address rows at $435,000, a $5,000 increase. Chromium loaded the preview, rendered all ten question charts and both Insights (204 and 205 words), showed the comparison table and correct section order, and reported no browser errors. The first Playwright launch used its missing bundled browser; rerunning against the installed `/usr/bin/chromium` succeeded. `node --check app.js` and `git diff --check` passed. No dataset or Pages workflow files were changed, and Part 3 was not started.

## 2026-12-16: Implemented Part 3 explorer features

- **Asked:** "Now move on to Part 3 of the assignment.

Implement all ten required features:

1. Global filters for campus area or city, year, bedrooms, and price range. Display dynamically updated median sale price and qualifying sales count.
2. Interactive geographic map where selecting a location filters the associated charts and metrics. Use actual geographic coordinates.
3. Range slider with synchronized minimum and maximum numeric inputs for distance from campus. This must be separate from the price range filter.
4. Property feature filter for garage, basement, or fireplace with Any, Yes, No, and Unknown options. Missing values must remain Unknown.
5. Shareable filter state encoded in the URL that restores the selected filters when reopened.
6. Side-by-side comparison of two selected campus areas or cities, including median sale price and sales count.
7. Sortable data tables with clickable column headers and correct numeric sorting.
8. Responsive desktop, tablet, and mobile layouts without page-level horizontal scrolling.
9. Light and dark mode toggle that consistently updates charts, maps, tables, controls, and text.
10. Complete Data and Methods section explaining calculation rules, missing-value handling, dataset citation, and chart types.

Important requirements:

- Preserve all existing Q1–Q10 calculations and Insights.
- Global filters must not affect Q1–Q6 or interfere with the independent controls for Q7–Q10.
- Maintain the existing visual identity, typography, and green/gold color palette.
- Handle empty results, missing values, and invalid inputs gracefully.
- Verify calculations independently against the original CSV.
- Test every feature in Chromium, including URL restoration, map interaction, sorting, synchronized inputs, dark mode, and responsive layouts.
- Do not modify the original dataset or GitHub Pages workflow.
- Do not begin the three formal design improvement rounds yet. Those will happen separately after the first fully working version.

Before implementing anything, provide a detailed plan covering all ten features and wait for my approval."
- **Agent produced:** Added a separate interactive explorer with campus/city, year, bedroom, price, distance, and property-feature filters; click/keyboard-selectable city coordinate map; live summaries, charts and tables; shareable URL controls; two-location comparisons; sortable table headers; responsive layouts; persistent dark mode; and expanded per-question Data and Methods notes. The explorer is separate from the existing Q1–Q10 calculations and controls. Updated the README and agent log.
- **Checked or changed:** Independently verified with Python the default 35,371/$410,000 summary, all 12 property-feature states, a Davis 2025/4-bedroom/garage example (107 sales, $989,000 median), two campus comparisons, a distance-range example, and the Davis coordinate centroid. Chromium verified all ten question charts, unchanged Q1–Q10 answers while explorer filters changed, both map selection modes, synchronized sliders and numeric fields, URL copying/reload/back/forward restoration, invalid URL and range handling, comparisons, ascending/descending numeric sorting, dark-mode rendering/persistence, and no page-level horizontal scroll at 320, 360, 390, 768, 1024, or 1280 pixels. There were no browser errors. My first map click test exposed an SVG hit-area issue; I adjusted the marker hit target and rechecked single-city and clustered-city selection. An initial test harness expected 940 valid-price Davis sales; checking the original CSV showed 941, and I corrected the expected value before rerunning. `node --check app.js` and `git diff --check` passed. The original dataset and GitHub Pages workflow were unchanged; the separate design rounds were not started.
- **Final map check:** During final review, I noticed the map exposed city locations while the location filter also supports campus areas. I added selectable campus-assigned mean property-coordinate markers alongside the 18 city markers, with clear city/campus choices when points overlap. The first focused test tried to click a campus choice hidden outside the selected cluster; selecting a campus within the clicked Purdue cluster then passed (4,612 matching sales), and the list also successfully selected Davis and UC Davis. Chromium rendered 12 charts (Q1–Q10 plus explorer visuals), page widths 320/390/768/1024 had no horizontal overflow, no page errors occurred, and syntax/diff checks passed.

## 2026-12-16: Finalized functional baseline before design rounds

- **Asked:** "Before beginning the formal design improvement rounds: finalize Insight 2 using a mixed workflow preference: coding agents for website development and Python/Jupyter for independent analytical verification; verify all Part 1, Part 2, and Part 3 requirements; check Git status and commit history; and create a separate baseline commit containing the complete functional website if these changes are not already committed. Do not begin design improvements. Confirm the baseline commit hash and report any outstanding rubric requirements."
- **Agent produced:** Replaced Insight 2's author-confirmation placeholder with the user's stated mixed workflow preference. Kept the reflection at 213 words and retained the specific CSV-path, interactive-controls, Python-verification, and Chromium-testing experiences.
- **Checked or changed:** Reviewed `AGENTS.md`, the rubric-related page sections, README, prior agent log, and Git history. The history contained only Part 1, so the complete functional site remains uncommitted and requires a new baseline commit. Chromium rendered all 12 charts (Q1–Q10 plus the two explorer charts), and the two Insights rendered at 209 and 213 words. Q1–Q10 section order, Insight 2 preference text, Q9's valid-date exception, and Insights-before-About ordering were checked. `node --check app.js` and `git diff --check` passed. No dataset, Pages workflow, or design-round changes were made.
