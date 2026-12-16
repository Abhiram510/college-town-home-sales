const csvPath = "./data/college_town_home_sales.csv";
const scriptUrl = document.currentScript?.src;
const csvUrls = [...new Set([
  scriptUrl ? new URL(csvPath, new URL(".", scriptUrl)).href : null,
  new URL(csvPath, document.baseURI).href
].filter(Boolean))];
const minimumSalePrice = 10000;
const maximumSalePrice = 5000000;
let chartColors = {
  forest: "#153f33",
  forestLight: "#1f5a48",
  sage: "#dce9df",
  gold: "#f2b84b",
  muted: "#66736d",
  line: "#dfe5df",
  paper: "#fffefa",
  rust: "#9b3c32"
};
let analysisRows = [];
let analysisResults = null;
let explorerOptions = [];
let distanceBounds = { min: 0, max: 15.1 };
let explorerUpdateTimer = null;
let restoringExplorerState = false;
let hideActiveChartTooltip = () => {};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const headers = rows.shift().map((header) => header.trim());
  return rows.map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))
  );
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function validPrice(row) {
  const price = Number(row.sale_price);
  return Number.isFinite(price) && price >= minimumSalePrice && price <= maximumSalePrice;
}

function cityKey(row) {
  return `${row.city}, ${row.state}`;
}

function groupRows(rows, keyFor, valueFor) {
  const groups = new Map();
  for (const row of rows) {
    const value = valueFor(row);
    if (value === null || !Number.isFinite(value)) continue;
    const key = keyFor(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(value);
  }
  return groups;
}

function competitionRanks(items) {
  const sorted = [...items].sort((a, b) => b.mean - a.mean || a.city.localeCompare(b.city));
  let previousMean = null;
  let currentRank = 0;
  sorted.forEach((item, index) => {
    if (item.mean !== previousMean) currentRank = index + 1;
    item.rank = currentRank;
    previousMean = item.mean;
  });
  return sorted;
}

function cityStatistics(rows, include) {
  const prices = groupRows(rows.filter(include), cityKey, (row) => Number(row.sale_price));
  return [...prices].map(([city, values]) => ({
    city,
    values,
    count: values.length,
    mean: mean(values),
    median: median(values)
  }));
}

function calculateResults(rows) {
  // These analyses intentionally start from the complete CSV on every load.
  const validRows = rows.filter(validPrice);
  const q1 = cityStatistics(rows, validPrice).sort((a, b) => b.median - a.median || a.city.localeCompare(b.city));

  const q2 = cityStatistics(rows, () => true).map((item) => ({
    ...item,
    gap: (item.mean - item.median) / item.median * 100,
    overFiveMillion: item.values.filter((price) => price > maximumSalePrice).length,
    maximumPrice: Math.max(...item.values)
  })).sort((a, b) => b.gap - a.gap || a.city.localeCompare(b.city));

  const allRanked = competitionRanks(cityStatistics(rows, () => true));
  const validRanked = competitionRanks(cityStatistics(rows, validPrice));
  const validRankMap = new Map(validRanked.map((item) => [item.city, item]));
  const q3 = allRanked.map((item) => {
    const valid = validRankMap.get(item.city);
    return {
      city: item.city,
      allMean: item.mean,
      validMean: valid.mean,
      allRank: item.rank,
      validRank: valid.rank,
      movement: item.rank - valid.rank
    };
  });

  const byCampusYear = new Map();
  for (const row of validRows) {
    const year = row.sale_date.slice(0, 4);
    if (year !== "2024" && year !== "2025") continue;
    const key = row.university;
    if (!byCampusYear.has(key)) byCampusYear.set(key, { "2024": [], "2025": [] });
    byCampusYear.get(key)[year].push(Number(row.sale_price));
  }
  const q4 = [...byCampusYear].filter(([, years]) => years["2024"].length && years["2025"].length)
    .map(([campus, years]) => {
      const median2024 = median(years["2024"]);
      const median2025 = median(years["2025"]);
      return {
        campus,
        median2024,
        median2025,
        count2024: years["2024"].length,
        count2025: years["2025"].length,
        change: (median2025 - median2024) / median2024 * 100
      };
    }).sort((a, b) => b.change - a.change || a.campus.localeCompare(b.campus));

  const q5Groups = new Map();
  for (const row of validRows) {
    if (!row.list_date || !row.contract_date) continue;
    const listDate = Date.parse(`${row.list_date}T00:00:00Z`);
    const contractDate = Date.parse(`${row.contract_date}T00:00:00Z`);
    if (!Number.isFinite(listDate) || !Number.isFinite(contractDate)) continue;
    const days = (contractDate - listDate) / 86400000;
    if (!q5Groups.has(row.university)) q5Groups.set(row.university, []);
    q5Groups.get(row.university).push(days);
  }
  const q5 = [...q5Groups].map(([campus, days]) => ({
    campus,
    days: days.length,
    median: median(days)
  })).sort((a, b) => a.median - b.median || a.campus.localeCompare(b.campus));

  const q6Groups = new Map();
  for (const row of validRows) {
    const tax = Number(row.tax_annual_amount);
    const price = Number(row.sale_price);
    if (!Number.isFinite(tax) || tax <= 0 || tax >= price * 0.1) continue;
    if (!q6Groups.has(row.university)) q6Groups.set(row.university, { tax: 0, price: 0, count: 0 });
    const totals = q6Groups.get(row.university);
    totals.tax += tax;
    totals.price += price;
    totals.count += 1;
  }
  const q6 = [...q6Groups].map(([campus, totals]) => ({
    campus,
    ...totals,
    burden: totals.tax / totals.price * 100
  })).sort((a, b) => b.burden - a.burden || a.campus.localeCompare(b.campus));

  return { rowCount: rows.length, validRowCount: validRows.length, q1, q2, q3, q4, q5, q6 };
}

const currencyFormat = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0
});
const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimalFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatCurrency = (value) => currencyFormat.format(value);
const formatNumber = (value) => numberFormat.format(value);
const formatOne = (value) => oneDecimalFormat.format(value);
const formatPercent = (value, signed = false) => `${signed && value > 0 ? "+" : ""}${formatOne(value)}%`;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function setAnswer(id, text) {
  document.querySelector(`#${id}`).textContent = text;
}

function setTable(id, headers, rows) {
  const table = document.querySelector(`#${id}`);
  table.innerHTML = `<thead><tr>${headers.map((header, index) => `<th scope="col"><button class="table-sort" type="button" data-sort-index="${index}">${escapeHtml(header)}<svg class="sort-icon" viewBox="0 0 12 16" aria-hidden="true"><path class="sort-up" d="M6 1 11 6H1z"/><path class="sort-down" d="m6 15-5-5h10z"/></svg></button></th>`).join("")}</tr></thead>` +
    `<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  table.dataset.sortColumn = "";
  table.dataset.sortDirection = "";
  table.querySelectorAll(".table-sort").forEach((button) => {
    button.addEventListener("click", () => sortTableByColumn(table, Number(button.dataset.sortIndex)));
  });
}

function numericCellValue(text) {
  const cleaned = text.trim().replace(/[$,%]/g, "").replace(/,/g, "").replace(/\s*(miles?|days?)$/i, "");
  if (!cleaned || cleaned === "—" || cleaned === "-") return null;
  return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(cleaned) ? Number(cleaned) : null;
}

function sortTableByColumn(table, columnIndex) {
  const body = table.tBodies[0];
  const rows = [...body.rows];
  const columnValues = rows.map((row) => row.cells[columnIndex]?.textContent.trim() ?? "");
  const numericValues = columnValues.map(numericCellValue);
  const isNumeric = columnValues.some((value) => value !== "" && value !== "—") &&
    columnValues.every((value, index) => value === "" || value === "—" || numericValues[index] !== null);
  const direction = table.dataset.sortColumn === String(columnIndex) && table.dataset.sortDirection === "ascending"
    ? "descending" : "ascending";
  rows.sort((a, b) => {
    const leftText = a.cells[columnIndex]?.textContent.trim() ?? "";
    const rightText = b.cells[columnIndex]?.textContent.trim() ?? "";
    const leftMissing = leftText === "" || leftText === "—";
    const rightMissing = rightText === "" || rightText === "—";
    if (leftMissing || rightMissing) return leftMissing === rightMissing ? 0 : leftMissing ? 1 : -1;
    const comparison = isNumeric
      ? numericCellValue(leftText) - numericCellValue(rightText)
      : leftText.localeCompare(rightText, undefined, { numeric: true, sensitivity: "base" });
    return (direction === "ascending" ? 1 : -1) * comparison;
  });
  rows.forEach((row) => body.append(row));
  table.dataset.sortColumn = String(columnIndex);
  table.dataset.sortDirection = direction;
  table.querySelectorAll("thead th").forEach((header, index) => {
    header.setAttribute("aria-sort", index === columnIndex ? direction : "none");
    const button = header.querySelector(".table-sort");
    button?.classList.toggle("is-ascending", index === columnIndex && direction === "ascending");
    button?.classList.toggle("is-descending", index === columnIndex && direction === "descending");
  });
}

function setChart(id, width, height, contents, description) {
  hideActiveChartTooltip();
  const chart = document.querySelector(`#${id}`);
  chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  chart.setAttribute("aria-label", description);
  chart.innerHTML = contents;
  chart.querySelectorAll("title").forEach((title) => {
    const target = title.parentElement;
    if (!target || target === chart) return;
    target.dataset.chartTooltip = title.textContent.trim();
    if (!target.hasAttribute("aria-label")) target.setAttribute("aria-label", title.textContent.trim());
    title.remove();
  });
}

function initializeChartTooltips() {
  const tooltip = document.createElement("div");
  tooltip.id = "chart-tooltip";
  tooltip.className = "chart-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  document.body.append(tooltip);
  let activeTarget = null;

  const positionTooltip = (x, y) => {
    tooltip.hidden = false;
    const bounds = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(x + 14, window.innerWidth - bounds.width - 8));
    const top = y + bounds.height + 18 > window.innerHeight
      ? Math.max(8, y - bounds.height - 14)
      : Math.max(8, y + 14);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  };
  const showTooltip = (target, x, y) => {
    const text = target?.dataset.chartTooltip;
    if (!text) return;
    activeTarget?.removeAttribute("aria-describedby");
    activeTarget = target;
    tooltip.textContent = text;
    target.setAttribute("aria-describedby", tooltip.id);
    positionTooltip(x, y);
  };
  const hideTooltip = () => {
    activeTarget?.removeAttribute("aria-describedby");
    activeTarget = null;
    tooltip.hidden = true;
  };
  hideActiveChartTooltip = hideTooltip;

  const chartArea = document.querySelector("#analysis");
  chartArea.addEventListener("pointerover", (event) => {
    const target = event.target.closest?.("[data-chart-tooltip]");
    if (target) showTooltip(target, event.clientX, event.clientY);
  });
  chartArea.addEventListener("pointermove", (event) => {
    if (activeTarget && event.pointerType !== "touch") positionTooltip(event.clientX, event.clientY);
  });
  chartArea.addEventListener("pointerout", (event) => {
    if (activeTarget && !activeTarget.contains(event.relatedTarget)) hideTooltip();
  });
  chartArea.addEventListener("focusin", (event) => {
    const target = event.target.closest?.("[data-chart-tooltip]");
    if (!target) return;
    const bounds = target.getBoundingClientRect();
    showTooltip(target, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
  });
  chartArea.addEventListener("focusout", (event) => {
    if (activeTarget && !activeTarget.contains(event.relatedTarget)) hideTooltip();
  });
}

function tiesAt(items, valueFor, direction = 1) {
  const target = valueFor(items[0]);
  return items.filter((item) => valueFor(item) === target);
}

function joinLabels(items, labelFor) {
  return items.map(labelFor).join(", ");
}

function axisLabel(value) {
  if (value === 0) return "$0";
  return `$${formatOne(value / 1000000)}M`;
}

function renderQ1(data) {
  const top = tiesAt(data.q1, (item) => item.median);
  const topLabel = joinLabels(top, (item) => item.city);
  setAnswer("q1-answer", `${topLabel} ${top.length > 1 ? "tie for the" : "has the"} highest median sale price at ${formatCurrency(top[0].median)}${top.length === 1 ? `, based on ${formatNumber(top[0].count)} valid sales.` : `, with ${top.map((item) => `${item.city}: ${formatNumber(item.count)} sales`).join("; ")}.`}`);

  const width = 1050;
  const rowHeight = 34;
  const height = 96 + data.q1.length * rowHeight;
  const left = 210;
  const right = 115;
  const topY = 48;
  const plotWidth = width - left - right;
  const maxValue = Math.max(...data.q1.map((item) => item.median)) * 1.12;
  let svg = `<text x="${left}" y="22" class="svg-axis-title">Median sale price (USD)</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxValue * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${topY - 8}" x2="${x}" y2="${topY + data.q1.length * rowHeight - 5}" class="svg-grid"/>`;
    svg += `<text x="${x}" y="${height - 15}" text-anchor="middle" class="svg-tick">${axisLabel(value)}</text>`;
  }
  data.q1.forEach((item, index) => {
    const y = topY + index * rowHeight;
    const barWidth = plotWidth * item.median / maxValue;
    const isTop = item.median === top[0].median;
    svg += `<text x="${left - 12}" y="${y + 17}" text-anchor="end" class="svg-label">${escapeHtml(item.city)}</text>`;
    svg += `<rect x="${left}" y="${y + 3}" width="${barWidth}" height="20" rx="4" fill="${isTop ? chartColors.gold : chartColors.forestLight}" tabindex="0"><title>${escapeHtml(item.city)}: median ${formatCurrency(item.median)} from ${formatNumber(item.count)} valid sales</title></rect>`;
    svg += `<text x="${Math.min(left + barWidth + 8, width - right + 2)}" y="${y + 18}" class="svg-value">${formatCurrency(item.median)}</text>`;
  });
  setChart("q1-chart", width, height, svg, "Median sale price for all 18 cities, sorted highest to lowest");
  setTable("q1-table", ["City, state", "Median sale price", "Valid sales"], data.q1.map((item) => [item.city, formatCurrency(item.median), formatNumber(item.count)]));
}

function renderQ2(data) {
  const leader = data.q2[0];
  const leaders = tiesAt(data.q2, (item) => item.gap);
  setAnswer("q2-answer", `${joinLabels(leaders, (item) => item.city)} ${leaders.length > 1 ? "share" : "has"} the largest gap at ${formatOne(leader.gap)}%${leaders.length === 1 ? `: mean ${formatCurrency(leader.mean)} and median ${formatCurrency(leader.median)}` : ""}. ${formatNumber(leader.overFiveMillion)} sale${leader.overFiveMillion === 1 ? "" : "s"} in ${leader.city} exceeded $5,000,000; the highest was ${formatCurrency(leader.maximumPrice)}, pulling the mean upward much more than the median.`);

  const width = 1050;
  const rowHeight = 34;
  const height = 106 + data.q2.length * rowHeight;
  const left = 210;
  const right = 44;
  const topY = 54;
  const plotWidth = width - left - right;
  const maxValue = Math.max(...data.q2.map((item) => item.mean)) * 1.08;
  let svg = `<text x="${left}" y="22" class="svg-axis-title">Mean and median sale price (USD)</text>`;
  svg += `<circle cx="${left}" cy="39" r="5" fill="${chartColors.forestLight}"/><text x="${left + 10}" y="43" class="svg-legend">Mean</text><circle cx="${left + 86}" cy="39" r="5" fill="${chartColors.sage}" stroke="${chartColors.forest}"/><text x="${left + 96}" y="43" class="svg-legend">Median</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxValue * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${topY - 8}" x2="${x}" y2="${topY + data.q2.length * rowHeight - 5}" class="svg-grid"/><text x="${x}" y="${height - 15}" text-anchor="middle" class="svg-tick">${axisLabel(value)}</text>`;
  }
  data.q2.forEach((item, index) => {
    const y = topY + index * rowHeight + 10;
    const meanX = left + plotWidth * item.mean / maxValue;
    const medianX = left + plotWidth * item.median / maxValue;
    const isTop = item.gap === leader.gap;
    const color = isTop ? chartColors.gold : chartColors.forestLight;
    svg += `<text x="${left - 12}" y="${y + 4}" text-anchor="end" class="svg-label">${escapeHtml(item.city)}</text>`;
    svg += `<line x1="${Math.min(meanX, medianX)}" y1="${y}" x2="${Math.max(meanX, medianX)}" y2="${y}" stroke="${isTop ? chartColors.gold : chartColors.line}" stroke-width="4"/>`;
    svg += `<circle cx="${meanX}" cy="${y}" r="6" fill="${color}" tabindex="0"><title>${escapeHtml(item.city)} mean: ${formatCurrency(item.mean)}; median: ${formatCurrency(item.median)}; gap: ${formatOne(item.gap)}%</title></circle>`;
    svg += `<circle cx="${medianX}" cy="${y}" r="5" fill="${isTop ? chartColors.paper : chartColors.sage}" stroke="${isTop ? chartColors.gold : chartColors.forest}" stroke-width="2" tabindex="0"><title>${escapeHtml(item.city)} median: ${formatCurrency(item.median)}; mean: ${formatCurrency(item.mean)}</title></circle>`;
  });
  setChart("q2-chart", width, height, svg, "Mean and median sale prices for each city using all sale rows; points are on a shared dollar scale");
  setTable("q2-table", ["City, state", "Sales", "Mean sale price", "Median sale price", "Mean above median"], data.q2.map((item) => [item.city, formatNumber(item.count), formatCurrency(item.mean), formatCurrency(item.median), formatPercent(item.gap)]));
}

function renderQ3(data) {
  const moved = data.q3.filter((item) => item.movement !== 0);
  if (!moved.length) {
    setAnswer("q3-answer", "No city changed mean-price rank when restricted to valid-price sales.");
  } else {
    setAnswer("q3-answer", moved.map((item) => `${item.city} ${item.movement > 0 ? `rose ${item.movement} ${item.movement === 1 ? "place" : "places"}` : `fell ${Math.abs(item.movement)} ${Math.abs(item.movement) === 1 ? "place" : "places"}`} (rank ${item.allRank} to ${item.validRank})`).join("; ") + ".");
  }

  const ordered = [...data.q3].sort((a, b) => a.allRank - b.allRank || a.city.localeCompare(b.city));
  const width = 1120;
  const height = 112 + ordered.length * 34;
  const top = 70;
  const gap = 34;
  const leftX = 365;
  const rightX = 745;
  let svg = `<text x="${leftX}" y="24" text-anchor="middle" class="svg-axis-title">All rows</text><text x="${rightX}" y="24" text-anchor="middle" class="svg-axis-title">Valid-price rows</text>`;
  svg += `<text x="${leftX}" y="45" text-anchor="middle" class="svg-tick">Mean-price rank</text><text x="${rightX}" y="45" text-anchor="middle" class="svg-tick">Mean-price rank</text>`;
  for (let rank = 1; rank <= ordered.length; rank += 1) {
    const y = top + (rank - 1) * gap;
    svg += `<line x1="${leftX - 16}" y1="${y}" x2="${rightX + 16}" y2="${y}" class="svg-grid"/>`;
  }
  ordered.forEach((item) => {
    const y1 = top + (item.allRank - 1) * gap;
    const y2 = top + (item.validRank - 1) * gap;
    const changed = item.movement !== 0;
    const color = changed ? chartColors.gold : chartColors.forestLight;
    const city = escapeHtml(item.city);
    const tip = `${city}: all rows rank ${item.allRank}, mean ${formatCurrency(item.allMean)}; valid-price rank ${item.validRank}, mean ${formatCurrency(item.validMean)}`;
    svg += `<text x="8" y="${y1 + 4}" class="svg-label">${city}</text>`;
    svg += `<text x="${leftX - 28}" y="${y1 + 4}" text-anchor="end" class="svg-value">${item.allRank}</text>`;
    svg += `<line x1="${leftX}" y1="${y1}" x2="${rightX}" y2="${y2}" stroke="${color}" stroke-width="${changed ? 3 : 1.5}" opacity="${changed ? 1 : 0.55}" tabindex="0"><title>${tip}</title></line>`;
    svg += `<circle cx="${leftX}" cy="${y1}" r="${changed ? 6 : 4}" fill="${color}" tabindex="0"><title>${tip}</title></circle>`;
    svg += `<circle cx="${rightX}" cy="${y2}" r="${changed ? 6 : 4}" fill="${color}" tabindex="0"><title>${tip}</title></circle>`;
    svg += `<text x="${rightX + 28}" y="${y2 + 4}" class="svg-value">${item.validRank}</text>`;
    svg += `<text x="${rightX + 52}" y="${y2 + 4}" class="svg-label">${city}</text>`;
  });
  setChart("q3-chart", width, height, svg, "Slope chart comparing every city mean-price rank using all rows with its rank using valid-price rows; changed ranks are highlighted");
  setTable("q3-table", ["City, state", "All rows rank", "Valid-price rank", "Rank change"], moved.sort((a, b) => Math.abs(b.movement) - Math.abs(a.movement) || a.city.localeCompare(b.city)).map((item) => [item.city, String(item.allRank), String(item.validRank), `${item.movement > 0 ? "Up" : "Down"} ${Math.abs(item.movement)} ${Math.abs(item.movement) === 1 ? "place" : "places"}`]));
}

function renderQ4(data) {
  const biggest = tiesAt(data.q4, (item) => item.change);
  const declines = data.q4.filter((item) => item.change < 0);
  const biggestText = joinLabels(biggest, (item) => item.campus);
  const declinesText = declines.length
    ? declines.map((item) => `${item.campus} (${formatPercent(item.change, true)})`).join("; ")
    : "None";
  setAnswer("q4-answer", `${biggestText} ${biggest.length > 1 ? "had the largest increase" : "had the largest increase"} at ${formatPercent(biggest[0].change, true)}. Campus areas that decreased: ${declinesText}.`);

  const width = 1100;
  const rowHeight = 37;
  const height = 104 + data.q4.length * rowHeight;
  const left = 365;
  const right = 100;
  const top = 58;
  const plotWidth = width - left - right;
  const minValue = Math.min(0, ...data.q4.map((item) => item.change));
  const maxValue = Math.max(0, ...data.q4.map((item) => item.change));
  const domainMin = minValue - Math.max(1, (maxValue - minValue) * 0.08);
  const domainMax = maxValue + Math.max(1, (maxValue - minValue) * 0.08);
  const xFor = (value) => left + plotWidth * (value - domainMin) / (domainMax - domainMin);
  const zeroX = xFor(0);
  let svg = `<text x="${left}" y="23" class="svg-axis-title">Median sale-price change (%)</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = domainMin + (domainMax - domainMin) * tick / 4;
    const x = xFor(value);
    svg += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + data.q4.length * rowHeight - 5}" class="${Math.abs(value) < 0.0001 ? "svg-zero" : "svg-grid"}"/><text x="${x}" y="${height - 15}" text-anchor="middle" class="svg-tick">${formatPercent(value, true)}</text>`;
  }
  data.q4.forEach((item, index) => {
    const y = top + index * rowHeight;
    const endX = xFor(item.change);
    const isLeader = item.change === biggest[0].change;
    const fill = item.change < 0 ? chartColors.rust : isLeader ? chartColors.gold : chartColors.forestLight;
    svg += `<text x="${left - 12}" y="${y + 18}" text-anchor="end" class="svg-label">${escapeHtml(item.campus)}</text>`;
    svg += `<rect x="${Math.min(zeroX, endX)}" y="${y + 4}" width="${Math.max(2, Math.abs(endX - zeroX))}" height="20" rx="4" fill="${fill}" tabindex="0"><title>${escapeHtml(item.campus)}: 2024 median ${formatCurrency(item.median2024)} (${formatNumber(item.count2024)} sales); 2025 median ${formatCurrency(item.median2025)} (${formatNumber(item.count2025)} sales); change ${formatPercent(item.change, true)}</title></rect>`;
    const valueX = item.change >= 0 ? Math.min(endX + 7, width - right + 3) : Math.max(endX - 7, left + 3);
    svg += `<text x="${valueX}" y="${y + 18}" text-anchor="${item.change >= 0 ? "start" : "end"}" class="svg-value">${formatPercent(item.change, true)}</text>`;
  });
  setChart("q4-chart", width, height, svg, "Diverging bar chart of 2024 to 2025 valid-sale median price percent change by campus area");
  setTable("q4-table", ["Campus area", "2024 median", "2024 sales", "2025 median", "2025 sales", "Change"], data.q4.map((item) => [item.campus, formatCurrency(item.median2024), formatNumber(item.count2024), formatCurrency(item.median2025), formatNumber(item.count2025), formatPercent(item.change, true)]));
}

function renderQ5(data) {
  const fastest = data.q5.filter((item) => item.median === data.q5[0].median);
  const slowestMedian = Math.max(...data.q5.map((item) => item.median));
  const slowest = data.q5.filter((item) => item.median === slowestMedian);
  setAnswer("q5-answer", `${joinLabels(fastest, (item) => item.campus)} ${fastest.length > 1 ? "tie for the fastest" : "is the fastest"} median at ${formatOne(fastest[0].median)} days. ${joinLabels(slowest, (item) => item.campus)} ${slowest.length > 1 ? "tie for the slowest" : "has the slowest"} median at ${formatOne(slowestMedian)} days.`);

  const width = 1100;
  const rowHeight = 38;
  const height = 104 + data.q5.length * rowHeight;
  const left = 375;
  const right = 100;
  const top = 55;
  const plotWidth = width - left - right;
  const maxValue = Math.max(...data.q5.map((item) => item.median)) * 1.2;
  let svg = `<text x="${left}" y="22" class="svg-axis-title">Median days from listing to contract</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxValue * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + data.q5.length * rowHeight - 5}" class="svg-grid"/><text x="${x}" y="${height - 15}" text-anchor="middle" class="svg-tick">${formatOne(value)} days</text>`;
  }
  data.q5.forEach((item, index) => {
    const y = top + index * rowHeight + 10;
    const x = left + plotWidth * item.median / maxValue;
    const isFastest = item.median === fastest[0].median;
    const isSlowest = item.median === slowestMedian;
    const fill = isFastest ? chartColors.gold : chartColors.forestLight;
    svg += `<text x="${left - 12}" y="${y + 4}" text-anchor="end" class="svg-label">${escapeHtml(item.campus)}</text>`;
    svg += `<line x1="${left}" y1="${y}" x2="${x}" y2="${y}" stroke="${chartColors.line}" stroke-width="2"/>`;
    svg += `<circle cx="${x}" cy="${y}" r="${isFastest || isSlowest ? 7 : 5}" fill="${fill}" stroke="${isSlowest ? chartColors.gold : "none"}" stroke-width="2" tabindex="0"><title>${escapeHtml(item.campus)}: median ${formatOne(item.median)} days, from ${formatNumber(item.days)} valid-price sales with both dates</title></circle>`;
    svg += `<text x="${x + 12}" y="${y + 4}" class="svg-value">${formatOne(item.median)} days</text>`;
  });
  setChart("q5-chart", width, height, svg, "Median days on market by campus area; fastest campus areas are highlighted");
  setTable("q5-table", ["Campus area", "Median days on market", "Valid-price sales with both dates"], data.q5.map((item) => [item.campus, `${formatOne(item.median)} days`, formatNumber(item.days)]));
}

function renderQ6(data) {
  const highest = data.q6.filter((item) => item.burden === data.q6[0].burden);
  const lowestBurden = Math.min(...data.q6.map((item) => item.burden));
  const lowest = data.q6.filter((item) => item.burden === lowestBurden);
  setAnswer("q6-answer", `${joinLabels(highest, (item) => item.campus)} ${highest.length > 1 ? "have the highest" : "has the highest"} tax burden at ${formatPercent(highest[0].burden)}. ${joinLabels(lowest, (item) => item.campus)} ${lowest.length > 1 ? "have the lowest" : "has the lowest"} at ${formatPercent(lowestBurden)}.`);

  const width = 1100;
  const rowHeight = 38;
  const height = 104 + data.q6.length * rowHeight;
  const left = 375;
  const right = 120;
  const top = 55;
  const plotWidth = width - left - right;
  const maxValue = Math.max(...data.q6.map((item) => item.burden)) * 1.18;
  let svg = `<text x="${left}" y="22" class="svg-axis-title">Total annual property tax / total sale price (%)</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxValue * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + data.q6.length * rowHeight - 5}" class="svg-grid"/><text x="${x}" y="${height - 15}" text-anchor="middle" class="svg-tick">${formatOne(value)}%</text>`;
  }
  data.q6.forEach((item, index) => {
    const y = top + index * rowHeight;
    const barWidth = plotWidth * item.burden / maxValue;
    const isHighest = item.burden === highest[0].burden;
    const isLowest = item.burden === lowestBurden;
    const fill = isHighest ? chartColors.gold : chartColors.forestLight;
    svg += `<text x="${left - 12}" y="${y + 18}" text-anchor="end" class="svg-label">${escapeHtml(item.campus)}</text>`;
    svg += `<rect x="${left}" y="${y + 4}" width="${barWidth}" height="20" rx="4" fill="${fill}" stroke="${isLowest ? chartColors.gold : "none"}" stroke-width="${isLowest ? 2 : 0}" tabindex="0"><title>${escapeHtml(item.campus)}: tax burden ${formatPercent(item.burden)}; qualifying sales ${formatNumber(item.count)}; total tax ${formatCurrency(item.tax)}; total sale price ${formatCurrency(item.price)}</title></rect>`;
    svg += `<text x="${left + barWidth + 8}" y="${y + 18}" class="svg-value">${formatPercent(item.burden)}</text>`;
  });
  setChart("q6-chart", width, height, svg, "Tax burden by campus area, calculated as total annual property taxes divided by total sale price for qualifying rows");
  setTable("q6-table", ["Campus area", "Qualifying sales", "Total annual tax", "Total sale price", "Tax burden"], data.q6.map((item) => [item.campus, formatNumber(item.count), formatCurrency(item.tax), formatCurrency(item.price), formatPercent(item.burden)]));
}

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function finiteNumber(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}

function cityLabels(rows) {
  return [...new Set(rows.map(cityKey))].sort((a, b) => a.localeCompare(b));
}

function selectOptions(selectId, options, selectedValue) {
  const select = document.querySelector(`#${selectId}`);
  select.innerHTML = options.map((item) => {
    const value = typeof item === "object" ? item.value : item;
    const label = typeof item === "object" ? item.label : item;
    return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  }).join("");
  if (selectedValue !== undefined && selectedValue !== null) select.value = String(selectedValue);
}

function syncLongSelectValues(selectors) {
  for (const selector of selectors) {
    const control = document.querySelector(selector);
    const selectedText = control.selectedOptions[0]?.textContent ?? "";
    control.classList.toggle("has-long-value", selectedText.length > 30);
  }
}

function wrapLongSelectValues(selectors) {
  syncLongSelectValues(selectors);
  for (const selector of selectors) {
    document.querySelector(selector).addEventListener("change", () => syncLongSelectValues(selectors));
  }
}

function bedroomOptions(rows) {
  return [...new Set(rows.map((row) => finiteNumber(row.beds)).filter((value) => value !== null))]
    .sort((a, b) => a - b).map(String);
}

function compareCityStats(a, b) {
  if (a.median === null) return b.median === null ? a.city.localeCompare(b.city) : 1;
  if (b.median === null) return -1;
  return a.median - b.median || a.city.localeCompare(b.city);
}

function shortCurrency(value) {
  if (Math.abs(value) >= 1000000) return `$${formatOne(value / 1000000)}M`;
  if (Math.abs(value) >= 1000) return `$${formatNumber(value / 1000)}k`;
  return formatCurrency(value);
}

function renderQ7Chart(items, bedroomCount) {
  const width = 1050;
  const rowHeight = 32;
  const height = 100 + items.length * rowHeight;
  const left = 210;
  const right = 125;
  const top = 52;
  const plotWidth = width - left - right;
  const matched = items.filter((item) => item.median !== null);
  const winners = matched.length ? matched.filter((item) => item.median === matched[0].median) : [];
  const maxValue = Math.max(1, ...matched.map((item) => item.median)) * 1.12;
  let svg = `<text x="${left}" y="23" class="svg-axis-title">Median sale price (USD)</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxValue * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${top - 9}" x2="${x}" y2="${top + items.length * rowHeight - 5}" class="svg-grid"/><text x="${x}" y="${height - 14}" text-anchor="middle" class="svg-tick">${shortCurrency(value)}</text>`;
  }
  items.forEach((item, index) => {
    const y = top + index * rowHeight;
    svg += `<text x="${left - 12}" y="${y + 16}" text-anchor="end" class="svg-label">${escapeHtml(item.city)}</text>`;
    if (item.median === null) {
      svg += `<text x="${left + 5}" y="${y + 16}" class="svg-tick">No matching sales</text>`;
      return;
    }
    const barWidth = plotWidth * item.median / maxValue;
    const isWinner = winners.some((winner) => winner.city === item.city);
    svg += `<rect x="${left}" y="${y + 2}" width="${barWidth}" height="19" rx="4" fill="${isWinner ? chartColors.gold : chartColors.forestLight}" tabindex="0"><title>${escapeHtml(item.city)}: ${formatCurrency(item.median)} median from ${formatNumber(item.count)} qualifying sales with ${bedroomCount} bedrooms</title></rect>`;
    svg += `<text x="${Math.min(left + barWidth + 7, width - right + 2)}" y="${y + 17}" class="svg-value">${formatCurrency(item.median)} · ${formatNumber(item.count)} sales</text>`;
  });
  if (!matched.length) svg += `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="svg-axis-title">No sales match this bedroom count.</text>`;
  setChart("q7-chart", width, height, svg, `Median valid sale price by city for homes with exactly ${bedroomCount} bedrooms`);
}

function renderQ7(rows) {
  const bedCount = finiteNumber(document.querySelector("#q7-bedrooms").value);
  const cityList = cityLabels(rows);
  const prices = new Map(cityList.map((city) => [city, []]));
  for (const row of rows) {
    if (!validPrice(row) || finiteNumber(row.beds) !== bedCount) continue;
    prices.get(cityKey(row)).push(Number(row.sale_price));
  }
  const items = [...prices].map(([city, values]) => ({
    city,
    median: values.length ? median(values) : null,
    count: values.length
  })).sort(compareCityStats);
  const winners = items.filter((item) => item.median !== null && item.median === items.find((candidate) => candidate.median !== null)?.median);
  if (!winners.length) {
    setAnswer("q7-answer", `No qualifying sales were found for exactly ${formatNumber(bedCount)} bedrooms. The table lists all cities with zero sales.`);
  } else {
    setAnswer("q7-answer", `${joinLabels(winners, (item) => item.city)} ${winners.length === 1 ? "has" : "tie for"} the lowest median sale price for ${formatNumber(bedCount)}-bedroom homes at ${formatCurrency(winners[0].median)}${winners.length === 1 ? `, from ${formatNumber(winners[0].count)} qualifying sales.` : `; ${winners.map((item) => `${item.city}: ${formatNumber(item.count)} qualifying sales`).join("; ")}.`}`);
  }
  renderQ7Chart(items, bedCount);
  setTable("q7-table", ["City, state", "Median sale price", "Qualifying sales"], items.map((item) => [item.city, item.median === null ? "—" : formatCurrency(item.median), formatNumber(item.count)]));
}

function renderQ8Chart(items, minPrice, maxPrice, errorMessage = "") {
  const width = 1050;
  const rowHeight = 32;
  const height = 108 + items.length * rowHeight;
  const left = 210;
  const right = 95;
  const top = 58;
  const plotWidth = width - left - right;
  const matched = items.filter((item) => item.median !== null);
  const fastest = matched.length ? matched.filter((item) => item.median === matched[0].median) : [];
  const maxValue = Math.max(1, ...matched.map((item) => item.median)) * 1.15;
  let svg = `<text x="${left}" y="22" class="svg-axis-title">Median days from listing to contract</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxValue * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + items.length * rowHeight - 5}" class="svg-grid"/><text x="${x}" y="${height - 14}" text-anchor="middle" class="svg-tick">${formatOne(value)} days</text>`;
  }
  items.forEach((item, index) => {
    const y = top + index * rowHeight + 10;
    svg += `<text x="${left - 12}" y="${y + 4}" text-anchor="end" class="svg-label">${escapeHtml(item.city)}</text>`;
    if (item.median === null) return;
    const x = left + plotWidth * item.median / maxValue;
    const isFastest = fastest.some((winner) => winner.city === item.city);
    svg += `<line x1="${left}" y1="${y}" x2="${x}" y2="${y}" stroke="${chartColors.line}" stroke-width="2"/>`;
    svg += `<circle cx="${x}" cy="${y}" r="${isFastest ? 7 : 5}" fill="${isFastest ? chartColors.gold : chartColors.forestLight}" tabindex="0"><title>${escapeHtml(item.city)}: ${formatOne(item.median)} days median, ${formatNumber(item.count)} sales used; price range ${formatCurrency(minPrice)} to ${formatCurrency(maxPrice)}</title></circle>`;
    svg += `<text x="${x + 12}" y="${y + 4}" class="svg-value">${formatOne(item.median)} days · ${formatNumber(item.count)} sales</text>`;
  });
  if (errorMessage || !matched.length) svg += `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="svg-axis-title">${escapeHtml(errorMessage || "No sales match this price range and date requirement.")}</text>`;
  setChart("q8-chart", width, height, svg, errorMessage || (matched.length ? `Median days on market by city, sale prices ${formatCurrency(minPrice)} to ${formatCurrency(maxPrice)}` : "No matching sales for the selected price range"));
}

function renderQ8(rows) {
  const minPrice = finiteNumber(document.querySelector("#q8-min-price").value);
  const maxPrice = finiteNumber(document.querySelector("#q8-max-price").value);
  const cityList = cityLabels(rows);
  const daysByCity = new Map(cityList.map((city) => [city, []]));
  const validationError = minPrice === null || maxPrice === null
    ? "Enter both price limits to calculate results."
    : minPrice > maxPrice ? "Minimum price must not exceed maximum price." : "";
  if (!validationError) {
    for (const row of rows) {
      const price = finiteNumber(row.sale_price);
      if (!validPrice(row) || price < minPrice || price > maxPrice) continue;
      const listed = validIsoDate(row.list_date);
      const contracted = validIsoDate(row.contract_date);
      if (listed === null || contracted === null) continue;
      daysByCity.get(cityKey(row)).push((contracted - listed) / 86400000);
    }
  }
  const items = [...daysByCity].map(([city, values]) => ({
    city,
    median: values.length ? median(values) : null,
    count: values.length
  })).sort(compareCityStats);
  const matched = items.filter((item) => item.median !== null);
  const fastest = matched.length ? matched.filter((item) => item.median === matched[0].median) : [];
  if (validationError) {
    setAnswer("q8-answer", validationError);
  } else if (!fastest.length) {
    setAnswer("q8-answer", `No sales between ${formatCurrency(minPrice)} and ${formatCurrency(maxPrice)} have both listing and contract dates. Try a wider price range.`);
  } else {
    setAnswer("q8-answer", `${joinLabels(fastest, (item) => item.city)} ${fastest.length === 1 ? "has" : "tie for"} the shortest median time to contract at ${formatOne(fastest[0].median)} days${fastest.length === 1 ? `, using ${formatNumber(fastest[0].count)} sales.` : `; ${fastest.map((item) => `${item.city}: ${formatNumber(item.count)} sales`).join("; ")}.`}`);
  }
  renderQ8Chart(items, minPrice ?? 0, maxPrice ?? 0, validationError);
  setTable("q8-table", ["City, state", "Median days on market", "Sales used"], items.map((item) => [item.city, item.median === null ? "—" : `${formatOne(item.median)} days`, formatNumber(item.count)]));
}

function renderQ9Chart(monthCounts, city, year) {
  const width = 980;
  const height = 390;
  const left = 68;
  const right = 24;
  const top = 76;
  const bottom = 52;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxCount = Math.max(1, ...monthCounts);
  const peak = Math.max(...monthCounts);
  let svg = `<text x="${width / 2}" y="24" text-anchor="middle" class="svg-axis-title">Monthly completed sales · ${escapeHtml(city)} · ${year}</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxCount * tick / 4;
    const y = top + plotHeight * (1 - tick / 4);
    svg += `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="svg-grid"/><text x="${left - 10}" y="${y + 4}" text-anchor="end" class="svg-tick">${formatNumber(value)}</text>`;
  }
  const band = plotWidth / 12;
  monthCounts.forEach((count, index) => {
    const barWidth = band * 0.64;
    const barHeight = plotHeight * count / maxCount;
    const x = left + band * index + (band - barWidth) / 2;
    const y = top + plotHeight - barHeight;
    const isPeak = count === peak && count > 0;
    svg += `<rect x="${x}" y="${y}" width="${barWidth}" height="${Math.max(1, barHeight)}" rx="4" fill="${isPeak ? chartColors.gold : chartColors.forestLight}" tabindex="0"><title>${monthNames[index]} ${year}: ${formatNumber(count)} sales in ${escapeHtml(city)}</title></rect>`;
    svg += `<text x="${x + barWidth / 2}" y="${height - 24}" text-anchor="middle" class="svg-tick">${monthNames[index]}</text>`;
    svg += `<text x="${x + barWidth / 2}" y="${Math.max(top + 14, y - 7)}" text-anchor="middle" class="svg-value">${formatNumber(count)}</text>`;
  });
  setChart("q9-chart", width, height, svg, `Monthly sales counts for ${city} in ${year}; all valid sale dates are included`);
}

function renderQ9(rows) {
  const city = document.querySelector("#q9-city").value;
  const year = document.querySelector("#q9-year").value;
  const counts = Array(12).fill(0);
  for (const row of rows) {
    if (cityKey(row) !== city) continue;
    const time = validIsoDate(row.sale_date);
    if (time === null) continue;
    const date = new Date(time);
    if (date.getUTCFullYear() !== Number(year)) continue;
    counts[date.getUTCMonth()] += 1;
  }
  const total = counts.reduce((sum, value) => sum + value, 0);
  const peak = total ? Math.max(...counts) : 0;
  const topMonths = total ? counts.map((count, index) => ({ count, index })).filter((item) => item.count === peak) : [];
  if (!total) {
    setAnswer("q9-answer", `No rows with a valid sale date were found for ${city} in ${year}. Monthly counts are zero for this selection.`);
  } else {
    setAnswer("q9-answer", `${joinLabels(topMonths, (item) => monthNames[item.index])} ${topMonths.length === 1 ? "had" : "tied for"} the most sales in ${city} in ${year}, with ${formatNumber(peak)}${topMonths.length === 1 ? " sales" : " sales each"}. There were ${formatNumber(total)} dated sales in all.`);
  }
  renderQ9Chart(counts, city, year);
  setTable("q9-table", ["Month", "Sales"], monthNames.map((month, index) => [month, formatNumber(counts[index])]));
}

function renderQ10Chart(campus, budget, minimumBedrooms, medianDistance, matchedCount, distanceCount, maxDistance) {
  const width = 1000;
  const height = 190;
  const left = 260;
  const right = 96;
  const plotWidth = width - left - right;
  const chartMaxDistance = maxDistance > 0 ? maxDistance : Math.max(1, medianDistance || 0);
  const barY = 80;
  let svg = `<text x="${left}" y="30" class="svg-axis-title">Median distance to campus (miles)</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = chartMaxDistance * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${barY - 18}" x2="${x}" y2="${barY + 35}" class="svg-grid"/><text x="${x}" y="${barY + 57}" text-anchor="middle" class="svg-tick">${formatOne(value)} mi</text>`;
  }
  svg += `<text x="${left - 12}" y="${barY + 5}" text-anchor="end" class="svg-label">${escapeHtml(campus)}</text>`;
  if (budget === null) {
    svg += `<text x="${left}" y="${barY + 7}" class="svg-axis-title">Enter a maximum budget to show matching homes.</text>`;
  } else if (medianDistance !== null) {
    const barWidth = plotWidth * medianDistance / chartMaxDistance;
    svg += `<rect x="${left}" y="${barY - 8}" width="${barWidth}" height="22" rx="5" fill="${chartColors.gold}" tabindex="0"><title>${escapeHtml(campus)}: ${formatOne(medianDistance)} mile median distance from ${formatNumber(distanceCount)} homes with known distance; ${formatNumber(matchedCount)} homes match all filters</title></rect>`;
    svg += `<text x="${Math.min(left + barWidth + 8, width - right + 2)}" y="${barY + 7}" class="svg-value">${formatOne(medianDistance)} miles · ${formatNumber(matchedCount)} homes</text>`;
  } else {
    svg += `<text x="${left}" y="${barY + 7}" class="svg-axis-title">${matchedCount ? "No matching homes have a reported distance." : "No homes match these conditions."}</text>`;
  }
  svg += `<text x="${left}" y="${height - 16}" class="svg-tick">Maximum budget ${budget === null ? "not entered" : formatCurrency(budget)} · at least ${formatNumber(minimumBedrooms)} bedrooms</text>`;
  setChart("q10-chart", width, height, svg, medianDistance === null ? "No median distance available for these filters" : `Median distance to ${campus} for matching homes`);
}

function renderQ10(rows, maxDistance) {
  const campus = document.querySelector("#q10-campus").value;
  const budget = finiteNumber(document.querySelector("#q10-budget").value);
  const minimumBedrooms = finiteNumber(document.querySelector("#q10-bedrooms").value);
  const matched = [];
  for (const row of rows) {
    const price = finiteNumber(row.sale_price);
    const beds = finiteNumber(row.beds);
    if (!validPrice(row) || price > budget || beds === null || beds < minimumBedrooms || row.university !== campus) continue;
    matched.push(row);
  }
  const distances = matched.map((row) => finiteNumber(row.miles_to_campus)).filter((value) => value !== null && value >= 0);
  const medianDistance = distances.length ? median(distances) : null;
  if (budget === null) {
    setAnswer("q10-answer", "Enter a maximum budget to find matching homes.");
  } else if (!matched.length) {
    setAnswer("q10-answer", `No homes match ${campus}, a budget up to ${formatCurrency(budget)}, and at least ${formatNumber(minimumBedrooms)} bedrooms.`);
  } else if (medianDistance === null) {
    setAnswer("q10-answer", `${formatNumber(matched.length)} homes match the selected conditions, but none have a reported campus distance, so the median distance cannot be calculated.`);
  } else {
    setAnswer("q10-answer", `${formatOne(medianDistance)} miles is the median distance to ${campus} for ${formatNumber(matched.length)} matching homes${distances.length !== matched.length ? `; ${formatNumber(distances.length)} have a reported distance` : ""}.`);
  }
  renderQ10Chart(campus, budget, minimumBedrooms, medianDistance, matched.length, distances.length, maxDistance);
  setTable("q10-table", ["Campus area", "Maximum budget", "Minimum bedrooms", "Matching homes", "Homes with distance", "Median distance"], [[campus, budget === null ? "—" : formatCurrency(budget), formatNumber(minimumBedrooms), formatNumber(matched.length), formatNumber(distances.length), medianDistance === null ? "—" : `${formatOne(medianDistance)} miles`]]);
}

function renderInsights(rows) {
  const stateCollegeSales = rows.filter((row) => row.city === "State College" && row.state === "PA" && validPrice(row));
  const firstSalePerAddress = [];
  const seenAddresses = new Set();
  for (const row of stateCollegeSales) {
    const addressKey = JSON.stringify([row.address_street, row.city, row.state, row.zipcode]);
    if (seenAddresses.has(addressKey)) continue;
    seenAddresses.add(addressKey);
    firstSalePerAddress.push(row);
  }
  const retainedMedian = median(stateCollegeSales.map((row) => Number(row.sale_price)));
  const addressMedian = median(firstSalePerAddress.map((row) => Number(row.sale_price)));
  const countDifference = firstSalePerAddress.length - stateCollegeSales.length;
  const medianDifference = addressMedian - retainedMedian;
  const medianEffect = medianDifference > 0
    ? `${formatCurrency(medianDifference)} higher`
    : medianDifference < 0 ? `${formatCurrency(Math.abs(medianDifference))} lower` : "unchanged";
  document.querySelector("#insight1-copy").textContent = `The data description sheet warns that a street address is not a unique home identifier. It documents that repeated addresses can refer to separate condo or apartment units, and that some pairs may be repeat sales of one home or two different homes; the source cannot always tell which. The sheet identifies listing_id as the sales-record key and parcel_number as a field that can distinguish units. Our website follows the assignment rule to keep rows with the same address, treating each qualifying sale as an observation instead of deduplicating it. The table focuses on State College and compares its valid-price median with a hypothetical address-level collapse that keeps the first CSV row per address, city, state, and ZIP. Retaining every row gives ${formatNumber(stateCollegeSales.length)} sales and a median of ${formatCurrency(retainedMedian)}. Collapsing to one row per address leaves ${formatNumber(firstSalePerAddress.length)} records and a median of ${formatCurrency(addressMedian)}, ${medianEffect}. This changes the sample as well as its median: removing records for separate apartments drops legitimate transactions, while keeping one first-seen value can arbitrarily stand in for a whole address. That is why an address-level deduplication can misrepresent prices, and why sale counts would be too low. This comparison is illustrative only; the website keeps every qualifying sale row.`;
  setTable("insight1-table", ["Sales scenario", "Qualifying sales", "Median sale price"], [
    ["All qualifying sales retained", formatNumber(stateCollegeSales.length), formatCurrency(retainedMedian)],
    ["One first-seen sale per address", formatNumber(firstSalePerAddress.length), formatCurrency(addressMedian)],
    ["Change after address-level collapse", formatNumber(countDifference), `${medianDifference > 0 ? "+" : ""}${formatCurrency(medianDifference)}`]
  ]);
}

function explorerLocationOptions(rows) {
  const locations = [];
  const campuses = [...new Set(rows.map((row) => row.university).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const cities = [...new Map(rows.map((row) => [cityKey(row), { city: row.city, state: row.state }])).values()]
    .sort((a, b) => `${a.city}, ${a.state}`.localeCompare(`${b.city}, ${b.state}`));
  campuses.forEach((campus) => locations.push({ kind: "campus", value: `campus::${encodeURIComponent(campus)}`, label: campus }));
  cities.forEach(({ city, state }) => locations.push({ kind: "city", value: `city::${encodeURIComponent(city)}::${encodeURIComponent(state)}`, label: `${city}, ${state}`, city, state }));
  return locations;
}

function explorerLocationMatches(row, locationValue) {
  if (!locationValue || locationValue === "all") return true;
  const location = explorerOptions.find((item) => item.value === locationValue);
  if (!location) return false;
  return location.kind === "campus"
    ? row.university === decodeURIComponent(location.value.slice("campus::".length))
    : row.city === location.city && row.state === location.state;
}

function readExplorerState() {
  return {
    location: document.querySelector("#explorer-location").value,
    year: document.querySelector("#explorer-year").value,
    bedrooms: document.querySelector("#explorer-bedrooms").value,
    priceMin: finiteNumber(document.querySelector("#explorer-price-min").value),
    priceMax: finiteNumber(document.querySelector("#explorer-price-max").value),
    distanceMin: finiteNumber(document.querySelector("#distance-min-number").value),
    distanceMax: finiteNumber(document.querySelector("#distance-max-number").value),
    garage: document.querySelector("#feature-garage").value,
    basement: document.querySelector("#feature-basement").value,
    fireplace: document.querySelector("#feature-fireplace").value,
    breakdown: document.querySelector("#explorer-breakdown").value
  };
}

function explorerStateError(state) {
  if (state.priceMin === null || state.priceMax === null) return "Enter numeric minimum and maximum sale prices.";
  if (state.priceMin > state.priceMax) return "The minimum sale price must not exceed the maximum.";
  if (state.distanceMin === null || state.distanceMax === null) return "Enter numeric minimum and maximum distances.";
  if (state.distanceMin < distanceBounds.min || state.distanceMin > distanceBounds.max || state.distanceMax < distanceBounds.min || state.distanceMax > distanceBounds.max) {
    return `Distance bounds must be between ${formatOne(distanceBounds.min)} and ${formatOne(distanceBounds.max)} miles.`;
  }
  if (state.distanceMin > state.distanceMax) return "The minimum distance must not exceed the maximum.";
  return "";
}

function explorerRowMatches(row, state, ignoreLocation = false) {
  const price = finiteNumber(row.sale_price);
  if (!validPrice(row) || price < Math.max(minimumSalePrice, state.priceMin) || price > Math.min(maximumSalePrice, state.priceMax)) return false;
  if (!ignoreLocation && !explorerLocationMatches(row, state.location)) return false;
  if (state.year !== "all") {
    const saleDate = validIsoDate(row.sale_date);
    if (saleDate === null || String(new Date(saleDate).getUTCFullYear()) !== state.year) return false;
  }
  if (state.bedrooms === "unknown" && finiteNumber(row.beds) !== null) return false;
  if (state.bedrooms.startsWith("exact:") && finiteNumber(row.beds) !== Number(state.bedrooms.slice(6))) return false;
  const distance = finiteNumber(row.miles_to_campus);
  if (distance === null || distance < state.distanceMin || distance > state.distanceMax) return false;
  for (const [field, selected] of [["has_garage", state.garage], ["has_basement", state.basement], ["has_fireplace", state.fireplace]]) {
    if (selected === "any") continue;
    const value = row[field].trim();
    if (selected === "unknown" ? value !== "" : value !== selected) return false;
  }
  return true;
}

function explorerGroups(rows, state) {
  const groups = new Map();
  for (const row of rows) {
    const label = state.breakdown === "city" ? cityKey(row) : row.university;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(Number(row.sale_price));
  }
  return [...groups].map(([label, prices]) => ({ label, count: prices.length, median: median(prices) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function renderExplorerChart(groups, state) {
  const width = 1250;
  const rowHeight = 29;
  const height = Math.max(250, 100 + groups.length * rowHeight);
  const left = 430;
  const right = 180;
  const top = 52;
  const plotWidth = width - left - right;
  const maxCount = Math.max(1, ...groups.map((item) => item.count));
  let svg = `<text x="${left}" y="24" class="svg-axis-title">Qualifying sales</text>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = maxCount * tick / 4;
    const x = left + plotWidth * tick / 4;
    svg += `<line x1="${x}" y1="${top - 10}" x2="${x}" y2="${top + groups.length * rowHeight}" class="svg-grid"/><text x="${x}" y="${height - 12}" text-anchor="middle" class="svg-tick">${formatNumber(value)}</text>`;
  }
  groups.forEach((item, index) => {
    const y = top + index * rowHeight;
    const barWidth = plotWidth * item.count / maxCount;
    const selected = state.location !== "all" && item.label === (state.breakdown === "city"
      ? explorerOptions.find((location) => location.value === state.location)?.label
      : decodeURIComponent(state.location.slice("campus::".length)));
    svg += `<text x="${left - 10}" y="${y + 17}" text-anchor="end" class="svg-label">${escapeHtml(item.label)}</text>`;
    svg += `<rect x="${left}" y="${y + 2}" width="${barWidth}" height="19" rx="4" fill="${selected ? chartColors.gold : chartColors.forestLight}" tabindex="0"><title>${escapeHtml(item.label)}: ${formatNumber(item.count)} qualifying sales; median ${formatCurrency(item.median)}</title></rect>`;
    svg += `<text x="${Math.min(left + barWidth + 7, width - right + 4)}" y="${y + 17}" class="svg-value">${formatNumber(item.count)} · ${formatCurrency(item.median)}</text>`;
  });
  if (!groups.length) svg += `<text x="${left}" y="${top + 22}" class="svg-axis-title">No sales match the current explorer filters.</text>`;
  setChart("explorer-chart", width, height, svg, `Qualifying sale count and median by ${state.breakdown === "city" ? "city and state" : "campus area"}`);
}

function mapLocationCentroids(rows) {
  const groups = new Map();
  for (const row of rows) {
    const latitude = finiteNumber(row.latitude);
    const longitude = finiteNumber(row.longitude);
    if (latitude === null || longitude === null) continue;
    const locations = [
      { kind: "city", label: `${row.city}, ${row.state}`, value: `city::${encodeURIComponent(row.city)}::${encodeURIComponent(row.state)}` },
      { kind: "campus", label: row.university, value: `campus::${encodeURIComponent(row.university)}` }
    ];
    for (const location of locations) {
      if (!location.label) continue;
      if (!groups.has(location.value)) groups.set(location.value, { ...location, latitude: 0, longitude: 0, count: 0 });
      const group = groups.get(location.value);
      group.latitude += latitude;
      group.longitude += longitude;
      group.count += 1;
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    latitude: group.latitude / group.count,
    longitude: group.longitude / group.count
  })).sort((a, b) => a.label.localeCompare(b.label) || a.kind.localeCompare(b.kind));
}

function renderMapLocationList(locations) {
  const list = document.querySelector("#map-location-list");
  list.innerHTML = locations.map((item) => `<button type="button" class="map-city-choice" data-location="${escapeHtml(item.value)}">${item.kind === "campus" ? "Campus" : "City"} · ${escapeHtml(item.label)}</button>`).join("");
  list.querySelectorAll(".map-city-choice").forEach((button) => button.addEventListener("click", () => {
    document.querySelector("#explorer-location").value = button.dataset.location;
    updateExplorer(true);
  }));
}

function renderExplorerMap(rows, state) {
  const locations = mapLocationCentroids(rows);
  renderMapLocationList(locations);
  const width = 1000;
  const height = 430;
  const margin = { left: 70, right: 160, top: 30, bottom: 48 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const longitudeScale = Math.cos(36 * Math.PI / 180);
  const xValues = locations.map((item) => item.longitude * longitudeScale);
  const minX = Math.min(...xValues) - 0.4;
  const maxX = Math.max(...xValues) + 0.4;
  const minLat = Math.min(...locations.map((item) => item.latitude)) - 0.35;
  const maxLat = Math.max(...locations.map((item) => item.latitude)) + 0.35;
  const position = (item) => ({
    x: margin.left + ((item.longitude * longitudeScale - minX) / (maxX - minX)) * plotWidth,
    y: margin.top + ((maxLat - item.latitude) / (maxLat - minLat)) * plotHeight
  });
  let svg = `<rect x="${margin.left}" y="${margin.top}" width="${plotWidth}" height="${plotHeight}" rx="8" class="map-plot"/>`;
  for (let tick = 0; tick <= 4; tick += 1) {
    const latitude = minLat + (maxLat - minLat) * tick / 4;
    const y = margin.top + plotHeight * (4 - tick) / 4;
    const longitude = (minX + (maxX - minX) * tick / 4) / longitudeScale;
    const x = margin.left + plotWidth * tick / 4;
    svg += `<line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" class="svg-grid"/><text x="${margin.left - 8}" y="${y + 4}" text-anchor="end" class="svg-tick">${formatOne(latitude)}°</text>`;
    svg += `<line x1="${x}" y1="${margin.top}" x2="${x}" y2="${height - margin.bottom}" class="svg-grid"/><text x="${x}" y="${height - 18}" text-anchor="middle" class="svg-tick">${formatOne(Math.abs(longitude))}° W</text>`;
  }
  const placed = locations.map((item) => ({ item, ...position(item) }));
  const clusters = [];
  for (const point of placed) {
    let cluster = clusters.find((candidate) => Math.hypot(candidate.x - point.x, candidate.y - point.y) < 17);
    if (!cluster) {
      cluster = { x: point.x, y: point.y, points: [] };
      clusters.push(cluster);
    }
    cluster.points.push(point);
    cluster.x = cluster.points.reduce((sum, item) => sum + item.x, 0) / cluster.points.length;
    cluster.y = cluster.points.reduce((sum, item) => sum + item.y, 0) / cluster.points.length;
  }
  clusters.forEach((cluster, index) => {
    const selected = cluster.points.some((point) => point.item.value === state.location);
    const labels = cluster.points.map((point) => `${point.item.kind === "campus" ? "Campus" : "City"} · ${point.item.label}`);
    const label = cluster.points.length === 1 ? labels[0] : "";
    const radius = cluster.points.length > 1 ? 9 : 7;
    const singleLocation = cluster.points.length === 1 ? cluster.points[0].item : null;
    const tip = singleLocation
      ? `${labels[0]} · mean property location ${formatOne(singleLocation.latitude)}° N, ${formatOne(Math.abs(singleLocation.longitude))}° W · ${formatNumber(singleLocation.count)} recorded sales`
      : `${labels.join("; ")} · select, then choose a location below`;
    svg += `<g class="map-point" tabindex="0" role="button" aria-pressed="${selected}" aria-label="${escapeHtml(tip)}" data-cluster="${index}"><title>${escapeHtml(tip)}</title><circle cx="${cluster.x}" cy="${cluster.y}" r="${radius}" fill="${selected ? chartColors.gold : chartColors.forestLight}" stroke="${chartColors.paper}" stroke-width="2"/></g>${cluster.points.length > 1 ? `<text x="${cluster.x}" y="${cluster.y + 3}" text-anchor="middle" class="svg-value map-cluster-count">+</text>` : `<text x="${cluster.x + 12}" y="${cluster.y - 9}" class="svg-label map-label">${escapeHtml(label)}</text>`}`;
  });
  svg += `<text x="${width / 2}" y="${height - 9}" text-anchor="middle" class="svg-tick">Longitude (west)</text>`;
  setChart("explorer-map", width, height, svg, "Interactive geographic map of campus and city sale coordinate centroids");
  document.querySelectorAll("#explorer-map .map-point").forEach((marker) => {
    const activate = () => {
      const cluster = clusters[Number(marker.dataset.cluster)];
      if (cluster.points.length === 1) {
        document.querySelector("#explorer-location").value = cluster.points[0].item.value;
        updateExplorer(true);
      } else {
        const matching = cluster.points.map((point) => point.item.value);
        document.querySelectorAll("#map-location-list .map-city-choice").forEach((button) => {
          button.hidden = !matching.includes(button.dataset.location);
        });
        document.querySelector("#map-location-list").classList.add("is-expanded");
      }
    };
    marker.addEventListener("click", activate);
    marker.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); activate(); }
    });
  });
}

function renderExplorerComparison(rows, state) {
  const sharedRows = rows.filter((row) => explorerRowMatches(row, state, true));
  for (const [selector, resultId] of [["#compare-location-a", "compare-result-a"], ["#compare-location-b", "compare-result-b"]]) {
    const locationValue = document.querySelector(selector).value;
    const location = explorerOptions.find((item) => item.value === locationValue);
    const matches = location ? sharedRows.filter((row) => explorerLocationMatches(row, locationValue)) : [];
    const result = matches.length
      ? `${location.label}: median ${formatCurrency(median(matches.map((row) => Number(row.sale_price))))} across ${formatNumber(matches.length)} qualifying sales.`
      : `${location?.label || "Selected location"}: no qualifying sales match the shared filters.`;
    document.querySelector(`#${resultId}`).textContent = result;
  }
}

function renderExplorer(rows, state, errorMessage = "") {
  const error = document.querySelector("#explorer-error");
  error.textContent = errorMessage;
  const matches = errorMessage ? [] : rows.filter((row) => explorerRowMatches(row, state));
  const prices = matches.map((row) => Number(row.sale_price));
  document.querySelector("#explorer-count").textContent = formatNumber(matches.length);
  document.querySelector("#explorer-median").textContent = prices.length ? formatCurrency(median(prices)) : "—";
  document.querySelector("#explorer-answer").textContent = errorMessage
    ? "Fix the highlighted filter values to calculate the explorer results."
    : prices.length
      ? `${formatNumber(matches.length)} qualifying sales match the selected explorer filters.`
      : "No qualifying sales match these filters. Try widening a range or clearing a feature filter.";
  const groups = errorMessage ? [] : explorerGroups(matches, state);
  renderExplorerChart(groups, state);
  const groupName = state.breakdown === "city" ? "City, state" : "Campus area";
  setTable("explorer-table", [groupName, "Qualifying sales", "Median sale price"], groups.length
    ? groups.map((item) => [item.label, formatNumber(item.count), formatCurrency(item.median)])
    : [["No matching locations", "0", "—"]]);
  renderExplorerMap(rows, state);
  renderExplorerComparison(rows, state);
}

function explorerUrlParams(state) {
  const params = new URLSearchParams(location.search);
  ["area", "year", "beds", "pmin", "pmax", "dmin", "dmax", "garage", "basement", "fireplace", "group", "a", "b"].forEach((key) => params.delete(key));
  if (state.location !== "all") params.set("area", state.location);
  if (state.year !== "all") params.set("year", state.year);
  if (state.bedrooms !== "all") params.set("beds", state.bedrooms);
  if (state.priceMin !== null && state.priceMin !== minimumSalePrice) params.set("pmin", String(state.priceMin));
  if (state.priceMax !== null && state.priceMax !== maximumSalePrice) params.set("pmax", String(state.priceMax));
  if (state.distanceMin !== null && state.distanceMin !== distanceBounds.min) params.set("dmin", String(state.distanceMin));
  if (state.distanceMax !== null && state.distanceMax !== distanceBounds.max) params.set("dmax", String(state.distanceMax));
  if (state.garage !== "any") params.set("garage", state.garage);
  if (state.basement !== "any") params.set("basement", state.basement);
  if (state.fireplace !== "any") params.set("fireplace", state.fireplace);
  if (state.breakdown !== "campus") params.set("group", state.breakdown);
  const compareA = document.querySelector("#compare-location-a").value;
  const compareB = document.querySelector("#compare-location-b").value;
  if (compareA !== explorerOptions.filter((item) => item.kind === "campus")[0]?.value) params.set("a", compareA);
  if (compareB !== explorerOptions.filter((item) => item.kind === "campus")[1]?.value) params.set("b", compareB);
  return params;
}

function writeExplorerUrl(state, immediate = false) {
  if (restoringExplorerState) return;
  clearTimeout(explorerUpdateTimer);
  const commit = () => {
    const url = new URL(location.href);
    url.search = explorerUrlParams(state).toString();
    if (url.href !== location.href) history.pushState({ explorer: true }, "", url);
  };
  if (immediate) commit();
  else explorerUpdateTimer = setTimeout(commit, 450);
}

function restoreExplorerUrl() {
  const params = new URLSearchParams(location.search);
  const setIfValid = (selector, key, allowed) => {
    const value = params.get(key);
    if (value !== null && allowed.includes(value)) document.querySelector(selector).value = value;
  };
  restoringExplorerState = true;
  setIfValid("#explorer-location", "area", ["all", ...explorerOptions.map((item) => item.value)]);
  setIfValid("#explorer-year", "year", ["all", ...[...document.querySelector("#explorer-year").options].map((option) => option.value).filter((value) => value !== "all")]);
  setIfValid("#explorer-bedrooms", "beds", ["all", "unknown", ...[...document.querySelector("#explorer-bedrooms").options].map((option) => option.value).filter((value) => value.startsWith("exact:"))]);
  for (const [key, selector] of [["garage", "#feature-garage"], ["basement", "#feature-basement"], ["fireplace", "#feature-fireplace"]]) {
    setIfValid(selector, key, ["any", "1", "0", "unknown"]);
  }
  setIfValid("#explorer-breakdown", "group", ["campus", "city"]);
  setIfValid("#compare-location-a", "a", explorerOptions.map((item) => item.value));
  setIfValid("#compare-location-b", "b", explorerOptions.map((item) => item.value));
  for (const [key, selector] of [["pmin", "#explorer-price-min"], ["pmax", "#explorer-price-max"], ["dmin", "#distance-min-number"], ["dmax", "#distance-max-number"]]) {
    const value = params.get(key);
    if (value !== null && value.trim() !== "" && Number.isFinite(Number(value))) document.querySelector(selector).value = value;
  }
  syncDistanceSliders();
  restoringExplorerState = false;
}

function syncDistanceSliders() {
  const minValue = finiteNumber(document.querySelector("#distance-min-number").value);
  const maxValue = finiteNumber(document.querySelector("#distance-max-number").value);
  if (minValue !== null) document.querySelector("#distance-min-range").value = String(Math.min(distanceBounds.max, Math.max(distanceBounds.min, minValue)));
  if (maxValue !== null) document.querySelector("#distance-max-range").value = String(Math.min(distanceBounds.max, Math.max(distanceBounds.min, maxValue)));
}

function updateExplorer(writeUrl = true, immediateUrl = false) {
  const state = readExplorerState();
  const errorMessage = explorerStateError(state);
  renderExplorer(analysisRows, state, errorMessage);
  if (writeUrl && !errorMessage) writeExplorerUrl(state, immediateUrl);
}

function setLocationOptions() {
  const choices = [{ value: "all", label: "All locations" }, ...explorerOptions.map((item) => ({ value: item.value, label: `${item.kind === "campus" ? "Campus · " : "City · "}${item.label}` }))];
  selectOptions("explorer-location", choices, "all");
  const comparisons = explorerOptions.map((item) => ({ value: item.value, label: `${item.kind === "campus" ? "Campus · " : "City · "}${item.label}` }));
  const campuses = explorerOptions.filter((item) => item.kind === "campus");
  selectOptions("compare-location-a", comparisons, campuses[0]?.value);
  selectOptions("compare-location-b", comparisons, campuses[1]?.value || campuses[0]?.value);
}

function initializeExplorer(rows) {
  explorerOptions = explorerLocationOptions(rows);
  setLocationOptions();
  const longValueSelects = ["#explorer-location", "#compare-location-a", "#compare-location-b"];
  wrapLongSelectValues(longValueSelects);
  const years = [...new Set(rows.map((row) => validIsoDate(row.sale_date) === null ? null : row.sale_date.slice(0, 4)).filter(Boolean))].sort();
  selectOptions("explorer-year", ["all", ...years].map((year) => ({ value: year, label: year === "all" ? "All years" : year })), "all");
  const bedrooms = [...new Set(rows.map((row) => finiteNumber(row.beds)).filter((value) => value !== null))].sort((a, b) => a - b);
  selectOptions("explorer-bedrooms", [
    { value: "all", label: "Any bedrooms" },
    ...bedrooms.map((beds) => ({ value: `exact:${beds}`, label: `${formatNumber(beds)} bedrooms` })),
    { value: "unknown", label: "Unknown" }
  ], "all");

  const distances = rows.map((row) => finiteNumber(row.miles_to_campus)).filter((value) => value !== null && value >= 0);
  distanceBounds = { min: Math.floor(Math.min(...distances) * 10) / 10, max: Math.ceil(Math.max(...distances) * 10) / 10 };
  for (const id of ["distance-min-range", "distance-max-range", "distance-min-number", "distance-max-number"]) {
    const control = document.querySelector(`#${id}`);
    control.min = String(distanceBounds.min);
    control.max = String(distanceBounds.max);
  }
  document.querySelector("#distance-min-range").value = String(distanceBounds.min);
  document.querySelector("#distance-min-number").value = String(distanceBounds.min);
  document.querySelector("#distance-max-range").value = String(distanceBounds.max);
  document.querySelector("#distance-max-number").value = String(distanceBounds.max);
  restoreExplorerUrl();
  syncLongSelectValues(longValueSelects);

  const updateSelectors = ["#explorer-location", "#explorer-year", "#explorer-bedrooms", "#explorer-price-min", "#explorer-price-max", "#feature-garage", "#feature-basement", "#feature-fireplace", "#explorer-breakdown", "#compare-location-a", "#compare-location-b"];
  updateSelectors.forEach((selector) => document.querySelector(selector).addEventListener("change", () => updateExplorer(true)));
  ["#explorer-price-min", "#explorer-price-max"].forEach((selector) => document.querySelector(selector).addEventListener("input", () => updateExplorer(true)));

  document.querySelector("#distance-min-range").addEventListener("input", (event) => {
    const next = Number(event.currentTarget.value);
    const max = finiteNumber(document.querySelector("#distance-max-number").value);
    document.querySelector("#distance-min-number").value = String(max === null ? next : Math.min(next, max));
    syncDistanceSliders();
    updateExplorer(true);
  });
  document.querySelector("#distance-max-range").addEventListener("input", (event) => {
    const next = Number(event.currentTarget.value);
    const min = finiteNumber(document.querySelector("#distance-min-number").value);
    document.querySelector("#distance-max-number").value = String(min === null ? next : Math.max(next, min));
    syncDistanceSliders();
    updateExplorer(true);
  });
  ["#distance-min-number", "#distance-max-number"].forEach((selector) => document.querySelector(selector).addEventListener("input", () => {
    syncDistanceSliders();
    updateExplorer(true);
  }));

  document.querySelector("#explorer-reset").addEventListener("click", () => {
    document.querySelector("#explorer-location").value = "all";
    document.querySelector("#explorer-year").value = "all";
    document.querySelector("#explorer-bedrooms").value = "all";
    document.querySelector("#explorer-price-min").value = String(minimumSalePrice);
    document.querySelector("#explorer-price-max").value = String(maximumSalePrice);
    document.querySelector("#distance-min-number").value = String(distanceBounds.min);
    document.querySelector("#distance-max-number").value = String(distanceBounds.max);
    ["garage", "basement", "fireplace"].forEach((feature) => { document.querySelector(`#feature-${feature}`).value = "any"; });
    document.querySelector("#explorer-breakdown").value = "campus";
    document.querySelector("#compare-location-a").value = explorerOptions.find((item) => item.kind === "campus")?.value;
    document.querySelector("#compare-location-b").value = explorerOptions.filter((item) => item.kind === "campus")[1]?.value;
    syncDistanceSliders();
    updateExplorer(true, true);
  });
  document.querySelector("#explorer-share").addEventListener("click", async () => {
    const status = document.querySelector("#explorer-share-status");
    const state = readExplorerState();
    if (explorerStateError(state)) {
      status.textContent = "Fix filter errors before copying a link.";
      return;
    }
    writeExplorerUrl(state, true);
    try {
      await navigator.clipboard.writeText(location.href);
      status.textContent = "Filter link copied.";
    } catch {
      status.textContent = "Copy the current address from your browser to share these filters.";
    }
  });
  window.addEventListener("popstate", () => {
    clearTimeout(explorerUpdateTimer);
    restoringExplorerState = true;
    restoreExplorerUrl();
    restoringExplorerState = false;
    updateExplorer(false);
  });
  updateExplorer(false);
}

function updateChartPalette() {
  const styles = getComputedStyle(document.documentElement);
  chartColors = {
    forest: styles.getPropertyValue("--forest").trim(),
    forestLight: styles.getPropertyValue("--forest-light").trim(),
    sage: styles.getPropertyValue("--sage").trim(),
    gold: styles.getPropertyValue("--gold").trim(),
    muted: styles.getPropertyValue("--muted").trim(),
    line: styles.getPropertyValue("--line").trim(),
    paper: styles.getPropertyValue("--paper").trim(),
    rust: styles.getPropertyValue("--rust").trim()
  };
}

function initializeTheme() {
  let savedTheme = "light";
  try { savedTheme = localStorage.getItem("home-sales-theme") || "light"; } catch { /* Storage can be unavailable in private browsing. */ }
  if (savedTheme !== "dark" && savedTheme !== "light") savedTheme = "light";
  document.documentElement.dataset.theme = savedTheme;
  const button = document.querySelector("#theme-toggle");
  const syncButton = () => {
    const isDark = document.documentElement.dataset.theme === "dark";
    button.textContent = isDark ? "Light mode" : "Dark mode";
    button.setAttribute("aria-pressed", String(isDark));
  };
  updateChartPalette();
  syncButton();
  button.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    try { localStorage.setItem("home-sales-theme", nextTheme); } catch { /* Theme still works for this page view. */ }
    updateChartPalette();
    syncButton();
    if (!analysisResults) return;
    renderQ1(analysisResults);
    renderQ2(analysisResults);
    renderQ3(analysisResults);
    renderQ4(analysisResults);
    renderQ5(analysisResults);
    renderQ6(analysisResults);
    renderQ7(analysisRows);
    renderQ8(analysisRows);
    renderQ9(analysisRows);
    renderQ10(analysisRows, Math.max(...analysisRows.map((row) => finiteNumber(row.miles_to_campus) ?? 0)));
    renderInsights(analysisRows);
    updateExplorer(false);
  });
}

function initializeInteractiveQuestions(rows) {
  const cities = cityLabels(rows);
  const bedrooms = bedroomOptions(rows);
  const cityYearCount = new Map();
  const campusCount = new Map();
  const years = new Set();
  for (const row of rows) {
    campusCount.set(row.university, (campusCount.get(row.university) || 0) + 1);
    const dateTime = validIsoDate(row.sale_date);
    if (dateTime === null) continue;
    const date = new Date(dateTime);
    const year = String(date.getUTCFullYear());
    years.add(year);
    const key = `${cityKey(row)}\u0000${year}`;
    cityYearCount.set(key, (cityYearCount.get(key) || 0) + 1);
  }
  const defaultBedroom = bedrooms.includes("3") ? "3" : bedrooms[0];
  selectOptions("q7-bedrooms", bedrooms, defaultBedroom);
  selectOptions("q10-bedrooms", bedrooms, defaultBedroom);
  const validSalePrices = rows.filter(validPrice).map((row) => Number(row.sale_price));
  document.querySelector("#q10-budget").value = String(median(validSalePrices));
  const knownDistances = rows.map((row) => finiteNumber(row.miles_to_campus)).filter((value) => value !== null && value >= 0);
  const maxDistance = knownDistances.length ? Math.max(...knownDistances) : 0;

  const commonCityYear = [...cityYearCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
  const separator = commonCityYear.lastIndexOf("\u0000");
  const defaultCity = separator >= 0 ? commonCityYear.slice(0, separator) : cities[0];
  const defaultYear = separator >= 0 ? commonCityYear.slice(separator + 1) : [...years].sort()[0];
  selectOptions("q9-city", cities, defaultCity);
  selectOptions("q9-year", [...years].sort(), defaultYear);

  const campuses = [...campusCount.keys()].sort((a, b) => a.localeCompare(b));
  const largestCampus = [...campusCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  selectOptions("q10-campus", campuses, largestCampus);
  wrapLongSelectValues(["#q10-campus"]);

  const updates = [
    ["#q7-bedrooms", () => renderQ7(rows)],
    ["#q8-min-price", () => renderQ8(rows)],
    ["#q8-max-price", () => renderQ8(rows)],
    ["#q9-city", () => renderQ9(rows)],
    ["#q9-year", () => renderQ9(rows)],
    ["#q10-campus", () => renderQ10(rows, maxDistance)],
    ["#q10-budget", () => renderQ10(rows, maxDistance)],
    ["#q10-bedrooms", () => renderQ10(rows, maxDistance)]
  ];
  updates.forEach(([selector, update]) => {
    const control = document.querySelector(selector);
    control.addEventListener("input", update);
    control.addEventListener("change", update);
  });
  renderQ7(rows);
  renderQ8(rows);
  renderQ9(rows);
  renderQ10(rows, maxDistance);
}

function renderAnalysis(data, rows) {
  analysisRows = rows;
  analysisResults = data;
  renderQ1(data);
  renderQ2(data);
  renderQ3(data);
  renderQ4(data);
  renderQ5(data);
  renderQ6(data);
  initializeInteractiveQuestions(rows);
  renderInsights(rows);
  initializeExplorer(rows);
  document.querySelector("#analysis").hidden = false;
  document.querySelector("#status").hidden = true;
}

async function loadCsv() {
  const failures = [];
  for (const url of csvUrls) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.text();
      failures.push(`${url} (${response.status})`);
    } catch (error) {
      failures.push(`${url} (${error.message})`);
    }
  }
  throw new Error(`Could not load the CSV from ${failures.join(" or ")}`);
}

async function loadAnalysis() {
  const status = document.querySelector("#status");
  try {
    const rows = parseCsv(await loadCsv());
    if (!rows.length) throw new Error("The dataset contains no sale rows");
    renderAnalysis(calculateResults(rows), rows);
  } catch (error) {
    status.classList.add("error");
    status.textContent = `The answers could not be calculated. ${error.message}`;
  }
}

initializeTheme();
initializeChartTooltips();
loadAnalysis();
