export type ReportCompany = {
  name: string;
  address: string;
  email: string;
  mobileNumber: string;
  tin: string;
  logoUrl?: string;
};

export type PrintTable = {
  title?: string;
  columns: string[];
  rows: unknown[][];
  footer?: unknown[][];
};

export type PrintSummaryItem = {
  label: string;
  value: unknown;
};

export type PrintPage = {
  title: string;
  subtitle?: string;
  companies: ReportCompany[];
  meta?: PrintSummaryItem[];
  summaries?: {
    title: string;
    items: PrintSummaryItem[];
  }[];
  tables: PrintTable[];
};

export function printHtmlResponse(page: PrintPage, filename: string) {
  return new Response(renderPrintPage(page), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-disposition": `inline; filename="${sanitizeFilename(filename)}"`,
    },
  });
}

export function renderPrintPage(page: PrintPage) {
  const companies = normalizeCompanies(page.companies);

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(page.title)}</title>
  <style>
    :root {
      color-scheme: light;
      --text: #1f2933;
      --muted: #596678;
      --line: #cbd5e1;
      --soft: #f3f6fa;
      --lighter: #fafbfc;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #eef2f7;
      color: var(--text);
      font-family: Arial, Helvetica, sans-serif;
      font-size: 12px;
      line-height: 1.35;
    }
    main {
      width: min(1180px, calc(100% - 32px));
      margin: 24px auto;
      background: white;
      border: 1px solid var(--line);
      padding: 22px;
    }
    .company-header {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
      border-bottom: 2px solid #64748b;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .company {
      min-height: 68px;
      display: grid;
      align-content: center;
      text-align: center;
    }
    .company h2 {
      margin: 0 0 4px;
      font-size: 15px;
      letter-spacing: 0;
      text-transform: uppercase;
    }
    .company p {
      margin: 1px 0;
      color: var(--muted);
      font-size: 11px;
    }
    h1 {
      margin: 10px 0 2px;
      text-align: center;
      font-size: 18px;
      letter-spacing: 0;
      text-transform: uppercase;
    }
    .subtitle {
      text-align: center;
      color: var(--muted);
      margin: 0 0 16px;
      font-size: 12px;
    }
    .meta, .summaries {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 8px 14px;
      margin: 12px 0;
    }
    .summary {
      border: 1px solid var(--line);
      background: var(--lighter);
      padding: 10px;
    }
    .summary h3 {
      margin: 0 0 8px;
      font-size: 12px;
      text-transform: uppercase;
    }
    .kv {
      display: flex;
      gap: 8px;
      justify-content: space-between;
      border-bottom: 1px dotted #d7dee8;
      padding: 3px 0;
    }
    .kv span:first-child { color: var(--muted); }
    .kv span:last-child { font-weight: 600; text-align: right; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
      page-break-inside: auto;
    }
    caption {
      text-align: left;
      font-weight: 700;
      text-transform: uppercase;
      padding: 0 0 6px;
    }
    th, td {
      border: 1px solid var(--line);
      padding: 6px 7px;
      vertical-align: top;
      overflow-wrap: anywhere;
    }
    th {
      background: var(--soft);
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
    }
    tr:nth-child(even) td { background: var(--lighter); }
    tfoot td {
      background: var(--soft);
      font-weight: 700;
    }
    .right { text-align: right; }
    .muted { color: var(--muted); }
    .section-row td {
      background: #e8edf5 !important;
      font-weight: 700;
      text-transform: uppercase;
    }
    @media print {
      body { background: white; }
      main {
        width: auto;
        margin: 0;
        border: 0;
        padding: 0;
      }
      .no-print { display: none; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; page-break-after: auto; }
    }
  </style>
</head>
<body>
  <main>
    <div class="company-header">
      ${companies.map(renderCompany).join("")}
    </div>
    <h1>${escapeHtml(page.title)}</h1>
    ${page.subtitle ? `<p class="subtitle">${escapeHtml(page.subtitle)}</p>` : ""}
    ${page.meta?.length ? `<section class="meta">${renderSummaryItems(page.meta)}</section>` : ""}
    ${page.summaries?.length ? `<section class="summaries">${page.summaries.map(renderSummary).join("")}</section>` : ""}
    ${page.tables.map(renderTable).join("")}
  </main>
</body>
</html>`;
}

function renderCompany(company: ReportCompany) {
  return `<section class="company">
    <h2>${escapeHtml(company.name || "Company")}</h2>
    <p>${escapeHtml(company.address)}</p>
    <p>${escapeHtml([company.mobileNumber, company.email].filter(Boolean).join(" | "))}</p>
    <p>${escapeHtml(company.tin)}</p>
  </section>`;
}

function renderSummary(summary: { title: string; items: PrintSummaryItem[] }) {
  return `<section class="summary">
    <h3>${escapeHtml(summary.title)}</h3>
    ${renderSummaryItems(summary.items)}
  </section>`;
}

function renderSummaryItems(items: PrintSummaryItem[]) {
  return items
    .map(
      (item) =>
        `<div class="kv"><span>${escapeHtml(item.label)}</span><span>${formatValue(item.value)}</span></div>`,
    )
    .join("");
}

function renderTable(table: PrintTable) {
  const bodyRows =
    table.rows.length > 0
      ? table.rows.map((row) => renderRow(row, table.columns.length)).join("")
      : `<tr><td colspan="${table.columns.length}" class="muted">No records found.</td></tr>`;

  const footerRows = table.footer?.length
    ? `<tfoot>${table.footer.map((row) => renderRow(row, table.columns.length)).join("")}</tfoot>`
    : "";

  return `<table>
    ${table.title ? `<caption>${escapeHtml(table.title)}</caption>` : ""}
    <thead><tr>${table.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
    <tbody>${bodyRows}</tbody>
    ${footerRows}
  </table>`;
}

function renderRow(row: unknown[], columnCount: number) {
  const isSection = row.length > 0 && row[0] === "__section";
  if (isSection) {
    return `<tr class="section-row"><td colspan="${columnCount}">${formatValue(row[1])}</td></tr>`;
  }

  return `<tr>${row.map((value) => `<td class="${isNumericLike(value) ? "right" : ""}">${formatValue(value)}</td>`).join("")}</tr>`;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date) return escapeHtml(formatDate(value));
  if (typeof value === "number") return escapeHtml(formatNumber(value));
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object" && "toString" in value) {
    const numericValue = Number(value.toString());
    if (Number.isFinite(numericValue)) return escapeHtml(formatNumber(numericValue));
  }

  return escapeHtml(String(value));
}

function isNumericLike(value: unknown) {
  if (typeof value === "number") return true;
  if (typeof value === "object" && value !== null && "toString" in value) {
    return Number.isFinite(Number(value.toString()));
  }
  return false;
}

function normalizeCompanies(companies: ReportCompany[]) {
  const normalized = companies.slice(0, 2);
  while (normalized.length < 2) {
    normalized.push({
      name: "",
      address: "",
      email: "",
      mobileNumber: "",
      tin: "",
    });
  }
  return normalized;
}

function sanitizeFilename(filename: string) {
  return filename.replace(/["\r\n]/g, "");
}

function formatDate(value: Date) {
  return `${value.getMonth() + 1}/${value.getDate()}/${value.getFullYear()}`;
}

function formatNumber(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ─── Inspection-specific renderer ────────────────────────────────────────────

export type InspectionChecklistItem = {
  id: number;
  name: string;
  condition: string;
  remarks: string;
};

export type InspectionChecklistGroup = {
  group: string;
  sequence: number;
  detailsModelList: InspectionChecklistItem[];
};

export type InspectionRecommendation = {
  id: number;
  task: string;
  item: string;
  reason: string;
};

export type InspectionPrintData = {
  companies: ReportCompany[];
  referenceNo: string;
  status: string;
  isChangan: boolean;
  transactionDate: Date | null;
  transactionTime: string | null;
  customerName: string;
  customerMobile: string;
  vehicleMake: string;
  vehicleModel: string;
  plateNo: string;
  odometer: string;
  vin: string;
  concern: string;
  diagnosticResult: string;
  summaryRemarks: string;
  checklistGroups: InspectionChecklistGroup[];
  recommendations: InspectionRecommendation[];
  technicians: Array<{ name: string; mobileNumber: string }>;
};

export function renderInspectionHtml(data: InspectionPrintData): string {
  const companies = normalizeCompanies(data.companies);
  const co1 = companies[0];
  const co2 = companies[1];

  const condBadge = (cond: string): { text: string; cls: string } => {
    switch (cond.toUpperCase()) {
      case "C":  return { text: "✓&nbsp;OK",      cls: "cond-c"  };
      case "A":  return { text: "⚠&nbsp;Attn",    cls: "cond-a"  };
      case "R":  return { text: "✕&nbsp;Critical", cls: "cond-r"  };
      case "NA": return { text: "—&nbsp;N/A",     cls: "cond-na" };
      default:   return { text: "",               cls: ""        };
    }
  };

  const dateStr = data.transactionDate
    ? data.transactionDate.toLocaleDateString("en-US", {
        year: "numeric", month: "long", day: "numeric",
      })
    : "—";

  const statusCls = (() => {
    const s = (data.status || "").toUpperCase();
    if (s.includes("OPEN"))  return "st-open";
    if (s.includes("CLOS"))  return "st-closed";
    if (s.includes("PEND"))  return "st-pending";
    return "st-other";
  })();

  const checklistRows = data.checklistGroups
    .map((grp) => {
      const hdr = `<tr class="grp-hdr"><td colspan="4">${escapeHtml(grp.group)}</td></tr>`;
      const items = grp.detailsModelList
        .map((item, idx) => {
          const { text, cls } = condBadge(item.condition);
          return `<tr class="${idx % 2 === 1 ? "alt" : ""}">
            <td class="tc">${item.id}</td>
            <td>${escapeHtml(item.name)}</td>
            <td class="tc cond-cell ${cls}">${text}</td>
            <td>${escapeHtml(item.remarks)}</td>
          </tr>`;
        })
        .join("");
      return hdr + items;
    })
    .join("");

  const hasRecs = data.recommendations.some(
    (r) => r.task.trim() || r.item.trim() || r.reason.trim(),
  );
  const recRows = hasRecs
    ? data.recommendations
        .filter((r) => r.task.trim() || r.item.trim() || r.reason.trim())
        .map(
          (r, i) =>
            `<tr class="${i % 2 === 1 ? "alt" : ""}">
              <td class="tc">${i + 1}</td>
              <td>${escapeHtml(r.task)}</td>
              <td>${escapeHtml(r.item)}</td>
              <td>${escapeHtml(r.reason)}</td>
            </tr>`,
        )
        .join("")
    : `<tr><td colspan="4" class="muted tc">No recommendations recorded.</td></tr>`;

  const techSigs =
    data.technicians.length > 0
      ? data.technicians
          .map(
            (t) => `<div class="sig-block">
              <div class="sig-line"></div>
              <div class="sig-name">${escapeHtml(t.name)}</div>
              <div class="sig-role">Technician</div>
            </div>`,
          )
          .join("")
      : `<div class="sig-block"><div class="sig-line"></div><div class="sig-role">Technician</div></div>`;

  const printedAt = new Date().toLocaleString("en-US", {
    year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const coBlock = (co: ReportCompany, right: boolean) => `
    <div class="co-block${right ? " right" : ""}">
      ${co.logoUrl ? `<img src="${escapeHtml(co.logoUrl)}" alt="${escapeHtml(co.name)}" class="co-logo" onerror="this.style.display='none'" />` : ""}
      <div class="co-text">
        ${co.name ? `<div class="co-name">${escapeHtml(co.name)}</div>` : ""}
        ${co.address ? `<div>${escapeHtml(co.address)}</div>` : ""}
        ${[co.mobileNumber, co.email].filter(Boolean).map(escapeHtml).join(" &nbsp;|&nbsp; ")}
        ${co.tin ? `<div>TIN: ${escapeHtml(co.tin)}</div>` : ""}
      </div>
    </div>`;

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Vehicle Inspection Report — ${escapeHtml(data.referenceNo)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #eef2f7;
      color: #1e293b;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .page {
      width: min(1120px, calc(100% - 32px));
      margin: 24px auto;
      background: #fff;
      border: 1px solid #cbd5e1;
      padding: 26px 30px;
    }

    /* Header */
    .rpt-header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 16px;
      align-items: center;
      border-bottom: 2.5px solid #1e293b;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    .co-block { font-size: 10.5px; color: #475569; line-height: 1.55; display: flex; align-items: center; gap: 10px; }
    .co-block.right { flex-direction: row-reverse; text-align: right; }
    .co-logo { flex-shrink: 0; max-height: 52px; max-width: 120px; object-fit: contain; }
    .co-text { }
    .co-name { font-weight: 700; font-size: 12.5px; color: #0f172a; text-transform: uppercase; letter-spacing: .04em; margin-bottom: 2px; }
    .doc-center { text-align: center; }
    .doc-type { font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; color: #0f172a; }
    .doc-ref { font-size: 11.5px; color: #64748b; margin-top: 3px; }
    .doc-status {
      display: inline-block; margin-top: 7px;
      padding: 2px 11px; border-radius: 3px;
      font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em;
    }
    .st-open    { background: #dcfce7; color: #15803d; }
    .st-closed  { background: #e0e7ff; color: #3730a3; }
    .st-pending { background: #fef9c3; color: #854d0e; }
    .st-other   { background: #f1f5f9; color: #475569; }

    /* Info cards */
    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .info-card { border: 1px solid #e2e8f0; border-radius: 4px; overflow: hidden; }
    .info-card-hdr {
      background: #f1f5f9;
      border-bottom: 1px solid #e2e8f0;
      padding: 5px 10px;
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .06em;
      color: #475569;
    }
    .info-card-body { padding: 8px 10px; }
    .kv {
      display: flex;
      gap: 6px;
      justify-content: space-between;
      padding: 3px 0;
      border-bottom: 1px dotted #e2e8f0;
    }
    .kv:last-child { border-bottom: none; }
    .kv-lbl { color: #64748b; white-space: nowrap; flex-shrink: 0; }
    .kv-val { font-weight: 600; text-align: right; }

    /* Text sections */
    .txt-section { margin-bottom: 14px; }
    .s-title {
      font-size: 9.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: .06em; color: #475569;
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 4px; margin-bottom: 7px;
    }
    .txt-box {
      background: #f8fafc; border: 1px solid #e2e8f0;
      border-radius: 3px; padding: 9px 11px;
      min-height: 36px; white-space: pre-wrap;
    }

    /* Legend */
    .legend {
      display: flex; gap: 16px; align-items: center; flex-wrap: wrap;
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 3px;
      padding: 6px 11px; margin-bottom: 9px; font-size: 10px; color: #475569;
    }
    .legend-lbl { font-weight: 700; color: #334155; }

    /* Checklist table */
    .cl-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11px; }
    .cl-table caption {
      text-align: left; font-size: 9.5px; font-weight: 700;
      text-transform: uppercase; letter-spacing: .06em; color: #475569; padding-bottom: 5px;
    }
    .cl-table th {
      background: #f1f5f9; border: 1px solid #cbd5e1;
      padding: 5px 8px; text-align: left; font-size: 9.5px;
      text-transform: uppercase; letter-spacing: .04em; color: #475569;
    }
    .cl-table td { border: 1px solid #e2e8f0; padding: 4px 8px; vertical-align: top; }
    .cl-table tr.alt td { background: #f8fafc; }
    .grp-hdr td {
      background: #1e293b !important; color: #fff !important;
      font-weight: 700; font-size: 10.5px; text-transform: uppercase;
      letter-spacing: .04em; padding: 5px 8px;
    }
    .tc { text-align: center; }
    .cond-cell { font-weight: 700; font-size: 10.5px; white-space: nowrap; }
    .cond-c  { color: #15803d; }
    .cond-a  { color: #b45309; }
    .cond-r  { color: #dc2626; }
    .cond-na { color: #94a3b8; }
    .muted   { color: #94a3b8; }

    /* Recommendations */
    .rec-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11px; }
    .rec-table caption {
      text-align: left; font-size: 9.5px; font-weight: 700;
      text-transform: uppercase; letter-spacing: .06em; color: #475569; padding-bottom: 5px;
    }
    .rec-table th {
      background: #f1f5f9; border: 1px solid #cbd5e1;
      padding: 5px 8px; text-align: left; font-size: 9.5px;
      text-transform: uppercase; color: #475569;
    }
    .rec-table td { border: 1px solid #e2e8f0; padding: 5px 8px; vertical-align: top; }
    .rec-table tr.alt td { background: #f8fafc; }

    /* Signatures */
    .sig-section { margin-bottom: 16px; }
    .sig-grid { display: flex; gap: 24px; flex-wrap: wrap; margin-top: 12px; }
    .sig-block { flex: 1; min-width: 150px; text-align: center; }
    .sig-line { border-bottom: 1.5px solid #334155; height: 48px; margin-bottom: 5px; }
    .sig-name { font-weight: 600; font-size: 11px; }
    .sig-role { font-size: 9.5px; color: #64748b; }

    /* Footer */
    .rpt-footer {
      border-top: 1px solid #e2e8f0; margin-top: 20px; padding-top: 8px;
      display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px;
      font-size: 9px; color: #94a3b8;
    }

    @media print {
      body { background: white; }
      .page { width: auto; margin: 0; border: 0; padding: 10px; }
      .cl-table, .rec-table { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
      .grp-hdr { page-break-after: avoid; }
    }
  </style>
</head>
<body>
<div class="page">

  <header class="rpt-header">
    ${coBlock(co1, false)}
    <div class="doc-center">
      <div class="doc-type">Vehicle Inspection Report</div>
      <div class="doc-ref">${escapeHtml(data.referenceNo || "—")}</div>
      <div><span class="doc-status ${statusCls}">${escapeHtml(data.status || "Draft")}</span></div>
    </div>
    ${coBlock(co2, true)}
  </header>

  <div class="info-grid">
    <div class="info-card">
      <div class="info-card-hdr">Customer</div>
      <div class="info-card-body">
        <div class="kv"><span class="kv-lbl">Name</span><span class="kv-val">${escapeHtml(data.customerName || "—")}</span></div>
        <div class="kv"><span class="kv-lbl">Mobile</span><span class="kv-val">${escapeHtml(data.customerMobile || "—")}</span></div>
      </div>
    </div>
    <div class="info-card">
      <div class="info-card-hdr">Vehicle</div>
      <div class="info-card-body">
        <div class="kv"><span class="kv-lbl">Make</span><span class="kv-val">${escapeHtml(data.vehicleMake || "—")}</span></div>
        <div class="kv"><span class="kv-lbl">Model</span><span class="kv-val">${escapeHtml(data.vehicleModel || "—")}</span></div>
        <div class="kv"><span class="kv-lbl">Plate No.</span><span class="kv-val">${escapeHtml(data.plateNo || "—")}</span></div>
        <div class="kv"><span class="kv-lbl">VIN / Chassis No.</span><span class="kv-val">${escapeHtml(data.vin || "—")}</span></div>
        <div class="kv"><span class="kv-lbl">Odometer</span><span class="kv-val">${escapeHtml(data.odometer ? data.odometer + " km" : "—")}</span></div>
      </div>
    </div>
    <div class="info-card">
      <div class="info-card-hdr">Inspection Details</div>
      <div class="info-card-body">
        <div class="kv"><span class="kv-lbl">Date</span><span class="kv-val">${escapeHtml(dateStr)}</span></div>
        <div class="kv"><span class="kv-lbl">Time</span><span class="kv-val">${escapeHtml(data.transactionTime || "—")}</span></div>
        <div class="kv"><span class="kv-lbl">Client Type</span><span class="kv-val">${escapeHtml(data.isChangan ? "CHANGAN" : "BOSCH")}</span></div>
      </div>
    </div>
  </div>

  <div class="txt-section">
    <div class="s-title">Customer Concern / Vehicle Findings</div>
    <div class="txt-box">${escapeHtml(data.concern || "—")}</div>
  </div>

  <div class="legend">
    <span class="legend-lbl">Legend:</span>
    <span class="cond-c">✓ C &mdash; Checked / OK</span>
    <span class="cond-a">⚠ A &mdash; Needs Attention</span>
    <span class="cond-r">✕ R &mdash; Critical</span>
    <span class="cond-na">— NA &mdash; Not Applicable</span>
    <span style="color:#cbd5e1">|</span>
    <span style="color:#94a3b8">(blank) &mdash; Not Inspected</span>
  </div>

  <table class="cl-table">
    <caption>Inspection Checklist</caption>
    <thead>
      <tr>
        <th style="width:34px;">#</th>
        <th>Inspection Item</th>
        <th style="width:96px;">Status</th>
        <th style="width:27%;">Remarks</th>
      </tr>
    </thead>
    <tbody>${checklistRows}</tbody>
  </table>

  <div class="txt-section">
    <div class="s-title">Diagnostic Result</div>
    <div class="txt-box">${escapeHtml(data.diagnosticResult || "—")}</div>
  </div>

  <div class="txt-section">
    <div class="s-title">Summary / Remarks</div>
    <div class="txt-box">${escapeHtml(data.summaryRemarks || "—")}</div>
  </div>

  <table class="rec-table">
    <caption>Recommendations</caption>
    <thead>
      <tr>
        <th style="width:34px;">#</th>
        <th>Task</th>
        <th>Item / Part</th>
        <th>Reason</th>
      </tr>
    </thead>
    <tbody>${recRows}</tbody>
  </table>

  <div class="sig-section">
    <div class="s-title">Service Technicians &amp; Acknowledgment</div>
    <div class="sig-grid">
      ${techSigs}
      <div class="sig-block">
        <div class="sig-line"></div>
        <div class="sig-name">${escapeHtml(data.customerName || "Customer")}</div>
        <div class="sig-role">Customer / Authorized Representative</div>
      </div>
    </div>
  </div>

  <div class="rpt-footer">
    <span>Vehicle Inspection Report &nbsp;&bull;&nbsp; Reference: ${escapeHtml(data.referenceNo || "—")}</span>
    <span>Printed: ${escapeHtml(printedAt)}</span>
  </div>

</div>
</body>
</html>`;
}
