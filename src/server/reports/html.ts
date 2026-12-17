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

// ─── Availment-specific renderer ─────────────────────────────────────────────

export type AvailmentServiceEntry = {
  isPackage: boolean;
  packageId?: number | null;
  serviceName: string;
  rate: number | null;
  hours: number | null;
  amount: number | null;
};

export type AvailmentPackageEntry = {
  id: number;
  name: string;
};

export type AvailmentPrintData = {
  companies: ReportCompany[];
  referenceNo: string;
  status: string;
  isChangan: boolean;
  transactionDate: Date | null;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  customerAddress: string;
  vehicleMake: string;
  vehicleModel: string;
  plateNo: string;
  odometer: string;
  vin: string;
  marketerName: string;
  summary: string;
  packages: AvailmentPackageEntry[];
  services: AvailmentServiceEntry[];
  detailers: Array<{ name: string }>;
  subTotal: number;
  vat12: number;
  laborDiscount: number;
  additionalDiscount: number;
  totalAmount: number;
};

export function renderAvailmentHtml(data: AvailmentPrintData): string {
  const companies = normalizeCompanies(data.companies);
  const co1 = companies[0];

  const dateStr = data.transactionDate
    ? data.transactionDate.toLocaleDateString("en-US", {
        year: "numeric", month: "long", day: "numeric",
      })
    : "";

  const printedAt = new Date().toLocaleString("en-US", {
    year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const fv = (s: string) => escapeHtml(s || "");
  const fmt = (n: number) => escapeHtml(formatNumber(n));
  const P = "&#x20B1;";

  // Split services into package-bound and standalone
  const pkgServicesMap = new Map<number, AvailmentServiceEntry[]>();
  const standaloneServices: AvailmentServiceEntry[] = [];

  for (const svc of data.services) {
    if (svc.isPackage && svc.packageId != null) {
      const list = pkgServicesMap.get(svc.packageId) ?? [];
      list.push(svc);
      pkgServicesMap.set(svc.packageId, list);
    } else {
      standaloneServices.push(svc);
    }
  }

  const hasStandalone = standaloneServices.length > 0;
  const hasPackages   = data.packages.length > 0;

  // Service summary for tear-off slips
  const serviceSummary = [
    ...data.packages.map(p => p.name),
    ...standaloneServices.map(s => s.serviceName),
  ].filter(Boolean).join(", ") || "—";

  const logoHtml = co1.logoUrl
    ? `<img src="${escapeHtml(co1.logoUrl)}" alt="${fv(co1.name)}" class="co-logo" onerror="this.style.display='none'" />`
    : "";

  // SINGLES rows (standalone services only)
  const singlesRows = standaloneServices.map((svc, i) =>
    `<tr class="${i % 2 === 1 ? "alt" : ""}">
      <td class="svc-nm">${fv(svc.serviceName)}</td>
      <td class="amt-col">${P}${fmt(svc.amount ?? 0)}</td>
    </tr>`,
  ).join("");

  // SIGNATURES rows (packages)
  const pkgRows = data.packages.map((pkg, i) => {
    const svcs      = pkgServicesMap.get(pkg.id) ?? [];
    const svcNames  = svcs.map(s => s.serviceName).filter(Boolean).join(" + ") || "—";
    const pkgTotal  = svcs.reduce((s, r) => s + (r.amount ?? 0), 0);
    return `<tr class="${i % 2 === 1 ? "alt" : ""}">
      <td class="pkg-nm">${fv(pkg.name)}</td>
      <td>${fv(svcNames)}</td>
      <td class="amt-col">${P}${fmt(pkgTotal)}</td>
    </tr>`;
  }).join("");

  // Discount lines
  const discountLines = [
    data.laborDiscount     !== 0 ? `<div class="al"><span>Service Discount:</span><span>-${P}${fmt(data.laborDiscount)}</span></div>`     : "",
    data.additionalDiscount !== 0 ? `<div class="al"><span>Additional Discount:</span><span>-${P}${fmt(data.additionalDiscount)}</span></div>` : "",
  ].join("");

  const detailerNames = data.detailers.map(d => d.name).filter(Boolean).join(", ");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Availment Form &#x2014; ${fv(data.referenceNo)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #e8e8e8; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; line-height: 1.4; }

    /* Page */
    .fp { width: min(870px, calc(100% - 24px)); margin: 20px auto; background: #fff; border: 1px solid #999; padding: 16px 20px; }

    /* Header */
    .form-hdr { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 10px; }
    .hdr-co { display: flex; align-items: center; gap: 8px; }
    .co-logo { max-height: 64px; max-width: 140px; object-fit: contain; }
    .co-txt { font-size: 9.5px; color: #333; }
    .co-nm  { font-weight: 700; font-size: 11px; text-transform: uppercase; color: #000; }
    .form-title { text-align: center; font-size: 32px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
    .hdr-ref { text-align: right; font-size: 11px; }
    .hdr-ref > div { margin-bottom: 5px; font-weight: 700; }
    .rl { display: inline-block; min-width: 120px; border-bottom: 1px solid #000; padding-left: 4px; font-weight: 400; }

    /* Info columns */
    .info-row { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #000; margin-bottom: 8px; }
    .info-col { padding: 7px 10px; }
    .info-col:first-child { border-right: 1px solid #000; }
    .sec-hdr { font-style: italic; font-weight: 700; font-size: 12.5px; border-bottom: 1px solid #000; padding-bottom: 3px; margin-bottom: 6px; }
    .fl { display: flex; align-items: flex-end; margin-bottom: 5px; }
    .fl-lbl { font-weight: 700; white-space: nowrap; margin-right: 4px; min-width: 118px; }
    .fl-val { flex: 1; border-bottom: 1px solid #666; min-height: 14px; padding-left: 3px; }

    /* Section label row */
    .sec-row { margin: 7px 0 3px; }
    .sec-em    { font-style: italic; font-weight: 700; font-size: 13px; }
    .sec-plain { font-size: 11px; }

    /* Tables */
    .ftbl { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 11px; }
    .ftbl th { background: #c8c8c8; border: 1px solid #000; padding: 4px 6px; font-size: 10px; text-transform: uppercase; font-weight: 700; }
    .ftbl td { border: 1px solid #000; padding: 4px 7px; vertical-align: middle; }
    .ftbl tr.alt td { background: #f4f4f4; }
    .svc-nm { font-style: italic; font-weight: 700; }
    .pkg-nm { font-style: italic; font-weight: 700; }
    .amt-col { text-align: right; white-space: nowrap; font-weight: 600; }

    /* Bottom */
    .bot { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 10px; border-top: 1px solid #000; padding-top: 8px; }
    .al { display: flex; justify-content: space-between; padding: 2px 0; border-bottom: 1px dotted #bbb; font-size: 11px; }
    .al span:last-child { font-weight: 600; }
    .al-total { font-weight: 700; font-size: 13px; border-top: 2px solid #000 !important; border-bottom: 2px solid #000 !important; padding: 4px 0 !important; margin-top: 3px; }
    .al-blank { margin-top: 7px; padding: 2px 0; display: flex; align-items: flex-end; gap: 4px; font-size: 11px; }
    .al-blank-line { flex: 1; border-bottom: 1px solid #000; min-height: 14px; }
    .notes-lbl { font-weight: 700; margin-bottom: 4px; font-size: 11px; }
    .notes-val { min-height: 38px; border-bottom: 1px solid #666; padding: 2px 4px; font-size: 11px; white-space: pre-wrap; }
    .cust-sig { margin-top: 20px; display: flex; align-items: flex-end; gap: 6px; }
    .cust-sig-lbl { font-weight: 700; white-space: nowrap; }
    .cust-sig-line { flex: 1; border-bottom: 1px solid #000; min-height: 16px; }

    /* Tear-off */
    .tear-sep { border: none; border-top: 2px dashed #000; margin: 14px 0 10px; }
    .tear-grid { display: grid; grid-template-columns: 1fr 1fr; }
    .tear-col { padding: 8px 10px; font-size: 10.5px; }
    .tear-col:first-child { border-right: 1.5px dashed #000; }
    .slip-hdr { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; border-bottom: 1px solid #000; padding-bottom: 4px; }
    .slip-logo { max-height: 26px; max-width: 54px; object-fit: contain; }
    .slip-title { font-weight: 900; font-size: 13px; text-transform: uppercase; letter-spacing: .4px; flex: 1; }
    .slip-ctrl { font-size: 10px; font-weight: 700; }
    .slip-ctrl span { display: inline-block; min-width: 72px; border-bottom: 1px solid #000; font-weight: 400; padding-left: 2px; }
    .sf { display: flex; align-items: flex-end; margin-bottom: 4px; }
    .sf-lbl { font-weight: 700; white-space: nowrap; margin-right: 3px; }
    .sf-val { flex: 1; border-bottom: 1px solid #666; min-height: 13px; padding-left: 2px; }
    .sf-row { display: flex; gap: 8px; margin-bottom: 4px; }
    .sf-row .sf { flex: 1; }
    .gate-note { margin-top: 10px; font-size: 9px; font-weight: 700; text-align: center; border: 1.5px solid #000; padding: 4px 6px; }

    /* Print footer */
    .pftr { margin-top: 6px; font-size: 8px; color: #888; text-align: right; }

    @media print {
      body { background: white; }
      .fp { width: auto; margin: 0; border: 0; padding: 10px 14px; }
      .ftbl { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
<div class="fp">

  <!-- HEADER -->
  <div class="form-hdr">
    <div class="hdr-co">
      ${logoHtml}
      <div class="co-txt">
        <div class="co-nm">${fv(co1.name)}</div>
        ${co1.address ? `<div>${fv(co1.address)}</div>` : ""}
        ${co1.mobileNumber ? `<div>${fv(co1.mobileNumber)}</div>` : ""}
        ${co1.email ? `<div>${fv(co1.email)}</div>` : ""}
      </div>
    </div>
    <div class="form-title">Availment Form</div>
    <div class="hdr-ref">
      <div>Date: <span class="rl">${fv(dateStr)}</span></div>
      <div>Control No.: <span class="rl">${fv(data.referenceNo)}</span></div>
      ${data.status ? `<div style="font-size:9.5px;font-weight:400;">Status: <strong>${fv(data.status)}</strong></div>` : ""}
    </div>
  </div>

  <!-- CUSTOMER + VEHICLE INFO -->
  <div class="info-row">
    <div class="info-col">
      <div class="sec-hdr">CUSTOMER INFORMATION</div>
      <div class="fl"><span class="fl-lbl">Name:</span><span class="fl-val">${fv(data.customerName)}</span></div>
      <div class="fl"><span class="fl-lbl">Contact No.:</span><span class="fl-val">${fv(data.customerMobile)}</span></div>
      <div class="fl"><span class="fl-lbl">Email (Optional):</span><span class="fl-val">${fv(data.customerEmail)}</span></div>
      <div class="fl"><span class="fl-lbl">Address:</span><span class="fl-val">${fv(data.customerAddress)}</span></div>
    </div>
    <div class="info-col">
      <div class="sec-hdr">VEHICLE INFORMATION</div>
      <div class="fl"><span class="fl-lbl">Make/Model:</span><span class="fl-val">${fv([data.vehicleMake, data.vehicleModel].filter(Boolean).join(" "))}</span></div>
      <div class="fl"><span class="fl-lbl">Plate No.:</span><span class="fl-val">${fv(data.plateNo)}</span></div>
      <div class="fl"><span class="fl-lbl">Odometer (KM):</span><span class="fl-val">${fv(data.odometer)}</span></div>
      <div class="fl"><span class="fl-lbl">VIN (Optional):</span><span class="fl-val">${fv(data.vin)}</span></div>
    </div>
  </div>

  <!-- SINGLES: individual services -->
  ${hasStandalone ? `
  <div class="sec-row"><span class="sec-em">SINGLES</span> <span class="sec-plain">&nbsp;&nbsp;Selected Services</span></div>
  <table class="ftbl">
    <thead><tr><th style="text-align:left">SERVICE</th><th style="width:130px">AMOUNT</th></tr></thead>
    <tbody>${singlesRows}</tbody>
  </table>` : ""}

  <!-- SIGNATURES: packages -->
  ${hasPackages ? `
  <div class="sec-row"><span class="sec-em">SIGNATURES</span> <span class="sec-plain">&nbsp;&nbsp;Selected Package(s)</span></div>
  <table class="ftbl">
    <thead>
      <tr>
        <th style="text-align:left; width:28%">PACKAGE</th>
        <th style="text-align:left">SERVICES INCLUDED</th>
        <th style="width:130px">AMOUNT</th>
      </tr>
    </thead>
    <tbody>${pkgRows}</tbody>
  </table>` : ""}

  ${!hasStandalone && !hasPackages ? `
  <div style="border:1px solid #ccc;padding:10px;text-align:center;color:#999;font-size:11px;margin:8px 0;">No services or packages recorded.</div>` : ""}

  <!-- BOTTOM: AMOUNTS + NOTES/SIGNATURE -->
  <div class="bot">
    <div>
      <div class="al"><span>Sub Total:</span><span>${P}${fmt(data.subTotal)}</span></div>
      <div class="al"><span>VAT 12%:</span><span>${P}${fmt(data.vat12)}</span></div>
      ${discountLines}
      <div class="al al-total"><span>TOTAL AMOUNT:</span><span>${P}${fmt(data.totalAmount)}</span></div>
      <div class="al-blank" style="margin-top:10px;"><span style="font-weight:700">Amount Paid: ${P}</span><span class="al-blank-line"></span></div>
      <div class="al-blank"><span style="font-weight:700">Balance: ${P}</span><span class="al-blank-line"></span></div>
    </div>
    <div>
      <div class="notes-lbl">Special Instructions / Notes:</div>
      <div class="notes-val">${data.summary ? escapeHtml(data.summary) : ""}</div>
      <div class="cust-sig">
        <span class="cust-sig-lbl">Customer Signature:</span>
        <span class="cust-sig-line"></span>
      </div>
    </div>
  </div>

  <!-- TEAR-OFF -->
  <hr class="tear-sep" />
  <div class="tear-grid">
    <div class="tear-col">
      <div class="slip-hdr">
        ${logoHtml ? `<img src="${co1.logoUrl ? escapeHtml(co1.logoUrl) : ""}" alt="" class="slip-logo" onerror="this.style.display='none'" />` : ""}
        <span class="slip-title">JOB ORDER SLIP</span>
        <span class="slip-ctrl">Control No.: <span>${fv(data.referenceNo)}</span></span>
      </div>
      <div class="sf"><span class="sf-lbl">Customer Name:</span><span class="sf-val">${fv(data.customerName)}</span></div>
      <div class="sf"><span class="sf-lbl">Contact No.:</span><span class="sf-val">${fv(data.customerMobile)}</span></div>
      <div class="sf"><span class="sf-lbl">Service/Package:</span><span class="sf-val">${fv(serviceSummary)}</span></div>
      ${detailerNames ? `<div class="sf"><span class="sf-lbl">Detailer:</span><span class="sf-val">${escapeHtml(detailerNames)}</span></div>` : ""}
      <div class="sf"><span class="sf-lbl">Washer Signature:</span><span class="sf-val"></span></div>
      <div class="sf"><span class="sf-lbl">Target Release Time:</span><span class="sf-val"></span></div>
      <div class="sf-row">
        <div class="sf" style="flex:2"><span class="sf-lbl">Prepared By:</span><span class="sf-val"></span></div>
        <div class="sf" style="flex:1"><span class="sf-lbl">Date:</span><span class="sf-val"></span></div>
      </div>
    </div>
    <div class="tear-col">
      <div class="slip-hdr">
        ${logoHtml ? `<img src="${co1.logoUrl ? escapeHtml(co1.logoUrl) : ""}" alt="" class="slip-logo" onerror="this.style.display='none'" />` : ""}
        <span class="slip-title">GATE PASS</span>
        <span class="slip-ctrl">Control No.: <span>${fv(data.referenceNo)}</span></span>
      </div>
      <div class="sf"><span class="sf-lbl">Customer Name:</span><span class="sf-val">${fv(data.customerName)}</span></div>
      <div class="sf-row">
        <div class="sf" style="flex:2"><span class="sf-lbl">Plate No.:</span><span class="sf-val">${fv(data.plateNo)}</span></div>
        <div class="sf" style="flex:2"><span class="sf-lbl">Date In:</span><span class="sf-val">${fv(dateStr)}</span></div>
        <div class="sf" style="flex:1.5"><span class="sf-lbl">Time In:</span><span class="sf-val"></span></div>
      </div>
      <div class="sf"><span class="sf-lbl">Service/Package:</span><span class="sf-val">${fv(serviceSummary)}</span></div>
      <div class="sf"><span class="sf-lbl">Remarks:</span><span class="sf-val"></span></div>
      <div class="gate-note">THIS SERVES AS YOUR GATE PASS. PLEASE PRESENT THIS WHEN CLAIMING YOUR VEHICLE.</div>
    </div>
  </div>

  <div class="pftr">Printed: ${escapeHtml(printedAt)}</div>

</div>
</body>
</html>`;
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
      font-size: 8.5px;
      line-height: 1.35;
    }
    .page {
      width: min(794px, calc(100% - 24px));
      margin: 16px auto;
      background: #fff;
      border: 1px solid #cbd5e1;
      padding: 16px 18px;
    }

    /* Header */
    .rpt-header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 10px;
      align-items: center;
      border-bottom: 2px solid #1e293b;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .co-block { font-size: 7.5px; color: #475569; line-height: 1.4; display: flex; align-items: center; gap: 7px; }
    .co-block.right { flex-direction: row-reverse; text-align: right; }
    .co-logo { flex-shrink: 0; max-height: 36px; max-width: 90px; object-fit: contain; }
    .co-text { }
    .co-name { font-weight: 700; font-size: 9px; color: #0f172a; text-transform: uppercase; letter-spacing: .04em; margin-bottom: 1px; }
    .doc-center { text-align: center; }
    .doc-type { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; color: #0f172a; }
    .doc-ref { font-size: 8.5px; color: #64748b; margin-top: 2px; }
    .doc-status {
      display: inline-block; margin-top: 4px;
      padding: 1px 8px; border-radius: 3px;
      font-size: 7px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em;
    }
    .st-open    { background: #dcfce7; color: #15803d; }
    .st-closed  { background: #e0e7ff; color: #3730a3; }
    .st-pending { background: #fef9c3; color: #854d0e; }
    .st-other   { background: #f1f5f9; color: #475569; }

    /* Info cards */
    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 8px;
    }
    .info-card { border: 1px solid #e2e8f0; border-radius: 3px; overflow: hidden; }
    .info-card-hdr {
      background: #f1f5f9; border-bottom: 1px solid #e2e8f0;
      padding: 3px 7px; font-size: 7px; font-weight: 700;
      text-transform: uppercase; letter-spacing: .06em; color: #475569;
    }
    .info-card-body { padding: 4px 7px; }
    .kv {
      display: flex; gap: 4px; justify-content: space-between;
      padding: 1.5px 0; border-bottom: 1px dotted #e2e8f0;
    }
    .kv:last-child { border-bottom: none; }
    .kv-lbl { color: #64748b; white-space: nowrap; flex-shrink: 0; }
    .kv-val { font-weight: 600; text-align: right; }

    /* Text sections */
    .txt-section { margin-bottom: 8px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-bottom: 8px; }
    .s-title {
      font-size: 7px; font-weight: 700; text-transform: uppercase;
      letter-spacing: .06em; color: #475569;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 2px; margin-bottom: 4px;
    }
    .txt-box {
      background: #f8fafc; border: 1px solid #e2e8f0;
      border-radius: 2px; padding: 4px 7px;
      min-height: 20px; white-space: pre-wrap;
    }

    /* Legend */
    .legend {
      display: flex; gap: 10px; align-items: center; flex-wrap: wrap;
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 2px;
      padding: 3px 7px; margin-bottom: 6px; font-size: 7.5px; color: #475569;
    }
    .legend-lbl { font-weight: 700; color: #334155; }

    /* Checklist table */
    .cl-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 7.5px; }
    .cl-table caption {
      text-align: left; font-size: 7px; font-weight: 700;
      text-transform: uppercase; letter-spacing: .06em; color: #475569; padding-bottom: 2px;
    }
    .cl-table th {
      background: #f1f5f9; border: 1px solid #cbd5e1;
      padding: 2px 5px; text-align: left; font-size: 7px;
      text-transform: uppercase; letter-spacing: .04em; color: #475569;
    }
    .cl-table td { border: 1px solid #e2e8f0; padding: 2px 5px; vertical-align: top; }
    .cl-table tr.alt td { background: #f8fafc; }
    .grp-hdr td {
      background: #1e293b !important; color: #fff !important;
      font-weight: 700; font-size: 7.5px; text-transform: uppercase;
      letter-spacing: .04em; padding: 2px 5px;
    }
    .tc { text-align: center; }
    .cond-cell { font-weight: 700; font-size: 7.5px; white-space: nowrap; }
    .cond-c  { color: #15803d; }
    .cond-a  { color: #b45309; }
    .cond-r  { color: #dc2626; }
    .cond-na { color: #94a3b8; }
    .muted   { color: #94a3b8; }

    /* Recommendations */
    .rec-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 7.5px; }
    .rec-table caption {
      text-align: left; font-size: 7px; font-weight: 700;
      text-transform: uppercase; letter-spacing: .06em; color: #475569; padding-bottom: 2px;
    }
    .rec-table th {
      background: #f1f5f9; border: 1px solid #cbd5e1;
      padding: 2px 5px; text-align: left; font-size: 7px;
      text-transform: uppercase; color: #475569;
    }
    .rec-table td { border: 1px solid #e2e8f0; padding: 2px 5px; vertical-align: top; }
    .rec-table tr.alt td { background: #f8fafc; }

    /* Signatures */
    .sig-section { margin-bottom: 8px; }
    .sig-grid { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 6px; }
    .sig-block { flex: 1; min-width: 100px; text-align: center; }
    .sig-line { border-bottom: 1px solid #334155; height: 30px; margin-bottom: 3px; }
    .sig-name { font-weight: 600; font-size: 8px; }
    .sig-role { font-size: 7px; color: #64748b; }

    /* Footer */
    .rpt-footer {
      border-top: 1px solid #e2e8f0; margin-top: 8px; padding-top: 4px;
      display: flex; justify-content: space-between; flex-wrap: wrap; gap: 2px;
      font-size: 6.5px; color: #94a3b8;
    }

    @media print {
      @page { size: A4 portrait; margin: 8mm 10mm; }
      body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { width: 100%; max-width: none; margin: 0; border: 0; padding: 0; }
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
        <th style="width:28px;">#</th>
        <th>Inspection Item</th>
        <th style="width:72px;">Status</th>
        <th style="width:28%;">Remarks</th>
      </tr>
    </thead>
    <tbody>${checklistRows}</tbody>
  </table>

  <div class="two-col">
    <div class="txt-section" style="margin-bottom:0">
      <div class="s-title">Diagnostic Result</div>
      <div class="txt-box">${escapeHtml(data.diagnosticResult || "—")}</div>
    </div>
    <div class="txt-section" style="margin-bottom:0">
      <div class="s-title">Summary / Remarks</div>
      <div class="txt-box">${escapeHtml(data.summaryRemarks || "—")}</div>
    </div>
  </div>

  <table class="rec-table">
    <caption>Recommendations</caption>
    <thead>
      <tr>
        <th style="width:28px;">#</th>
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

// ─── Daily Sales Report renderer ─────────────────────────────────────────────

export type DailySalesReportRow = {
  date: Date | null;
  customerName: string;
  vehicleSummary: string;
  particulars: string;
  serviceAmount: number | null;
  discount: number | null;
  sellingPrice: number | null;
  total: number | null;
  invoiceRefNo: string;
  modeOfPayment: string;
  emphasize: boolean;
};

export type DailySalesPrintData = {
  companies: ReportCompany[];
  reportDate: string;
  rows: DailySalesReportRow[];
  totals: {
    serviceAmount: number;
    discount: number;
    sellingPrice: number;
    grandTotal: number;
    deposit: number;
  };
  paymentBreakdown: Array<{ label: string; amount: number }>;
  transactionCount: number;
  collected: number;
};

export function renderDailySalesHtml(data: DailySalesPrintData): string {
  const companies = normalizeCompanies(data.companies);
  const co1 = companies[0];
  const co2 = companies[1];

  const P = "&#x20B1;";
  const fv = (s: string) => escapeHtml(s || "");
  const fmtN = (n: number) => escapeHtml(formatNumber(n));
  const fmtNz = (n: number | null | undefined) =>
    n == null || n === 0 ? "" : escapeHtml(formatNumber(n));

  const printedAt = new Date().toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const coLogo = (co: ReportCompany) =>
    co.logoUrl
      ? `<img src="${escapeHtml(co.logoUrl)}" alt="${fv(co.name)}" class="co-logo" onerror="this.style.display='none'" />`
      : "";

  const coContactLine = (co: ReportCompany) => {
    const parts = [co.mobileNumber, co.email].filter(Boolean);
    return parts.length > 0
      ? `<div class="co-inf">${parts.map(fv).join("&nbsp;|&nbsp;")}</div>`
      : "";
  };

  // Build table rows
  let invoiceIdx = 0;
  const tableRows: string[] = [];
  for (const row of data.rows) {
    if (row.emphasize) {
      invoiceIdx++;
      const label = [
        row.date
          ? row.date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : "",
        row.customerName,
        row.vehicleSummary,
        row.particulars,
      ]
        .filter(Boolean)
        .join("  •  ");
      tableRows.push(
        `<tr class="sec-row"><td colspan="11">${escapeHtml(label)}</td></tr>`,
      );
      continue;
    }
    const isNewInvoice = row.date !== null;
    if (isNewInvoice) invoiceIdx++;
    const cls = invoiceIdx % 2 === 0 ? "row-b" : "row-a";
    const dateStr = row.date
      ? row.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
      : "";
    tableRows.push(
      `<tr class="${cls}">
        <td class="tc mono">${isNewInvoice ? invoiceIdx : ""}</td>
        <td class="nowrap">${escapeHtml(dateStr)}</td>
        <td>${fv(row.customerName)}</td>
        <td class="vehicle">${fv(row.vehicleSummary)}</td>
        <td>${fv(row.particulars)}</td>
        <td class="num">${fmtNz(row.serviceAmount)}</td>
        <td class="num">${fmtNz(row.discount)}</td>
        <td class="num">${fmtNz(row.sellingPrice)}</td>
        <td class="num bold">${fmtNz(row.total)}</td>
        <td class="mono ref">${fv(row.invoiceRefNo)}</td>
        <td>${fv(row.modeOfPayment)}</td>
      </tr>`,
    );
  }

  const hasData = data.rows.some((r) => !r.emphasize);

  const payCards = data.paymentBreakdown
    .map(
      (item) =>
        `<div class="pay-card">
          <div class="pay-lbl">${fv(item.label)}</div>
          <div class="pay-amt">${P}&nbsp;${fmtN(item.amount)}</div>
        </div>`,
    )
    .join("");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Daily Sales Report — ${fv(data.reportDate)}</title>
  <style>
    :root {
      color-scheme: light;
      --primary: #0f4c81;
      --primary-dk: #0a3660;
      --primary-lt: #dbeafe;
      --accent: #0284c7;
      --text: #1e293b;
      --muted: #64748b;
      --line: #e2e8f0;
      --soft: #f8fafc;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #e2e8f0;
      color: var(--text);
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10.5px;
      line-height: 1.4;
    }
    .page {
      width: min(1300px, calc(100% - 24px));
      margin: 20px auto;
      background: white;
      border: 1px solid var(--line);
    }
    /* Header */
    .hdr {
      background: var(--primary-dk);
      color: white;
      padding: 14px 20px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 16px;
    }
    .co-side { font-size: 9.5px; line-height: 1.6; }
    .co-side.r { text-align: right; }
    .co-logo { max-height: 46px; max-width: 110px; object-fit: contain; display: block; margin-bottom: 3px; }
    .co-side.r .co-logo { margin-left: auto; }
    .co-nm { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    .co-inf { opacity: 0.78; font-size: 9px; }
    .hdr-ctr { text-align: center; }
    .hdr-title { font-size: 20px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap; }
    .hdr-sub { font-size: 11px; opacity: 0.82; margin-top: 4px; }
    /* KPI strip */
    .kpi-bar {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border-bottom: 2px solid var(--primary);
    }
    .kpi { padding: 12px 16px; border-right: 1px solid var(--line); }
    .kpi:last-child { border-right: none; }
    .kpi-lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); margin-bottom: 3px; }
    .kpi-val { font-size: 20px; font-weight: 700; color: var(--primary); font-variant-numeric: tabular-nums; }
    .kpi-hint { font-size: 9px; color: var(--muted); margin-top: 2px; }
    /* Body */
    .body { padding: 14px 18px; }
    /* Table */
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    caption { text-align: left; font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); padding-bottom: 5px; }
    th {
      background: var(--primary-dk);
      color: white;
      padding: 6px 7px;
      text-align: left;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
      border: 1px solid var(--primary-dk);
    }
    td { border: 1px solid var(--line); padding: 5px 7px; vertical-align: top; }
    .row-a td { background: white; }
    .row-b td { background: #f1f5f9; }
    tfoot td { background: var(--primary); color: white; font-weight: 700; border-color: var(--primary); }
    .sec-row td {
      background: var(--primary-lt) !important;
      color: var(--primary-dk);
      font-weight: 700;
      border-color: #bfdbfe !important;
      font-size: 10px;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .tc { text-align: center; }
    .bold { font-weight: 700; }
    .mono { font-family: monospace; font-size: 9.5px; }
    .ref { color: var(--muted); }
    .nowrap { white-space: nowrap; }
    .vehicle { max-width: 110px; }
    .empty-row td { text-align: center; color: var(--muted); padding: 20px; }
    /* Payment breakdown */
    .s-hdr {
      font-size: 9.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--muted);
      border-bottom: 1px solid var(--line); padding-bottom: 4px; margin: 14px 0 8px;
    }
    .pay-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 7px; }
    .pay-card {
      border: 1px solid var(--line);
      border-left: 3px solid var(--accent);
      padding: 8px 10px;
      background: var(--soft);
      border-radius: 2px;
    }
    .pay-card.deposit { border-left-color: var(--primary); }
    .pay-card.grand { border-left-color: #22c55e; background: #f0fdf4; }
    .pay-card.grand .pay-amt { color: #15803d; }
    .pay-lbl { font-size: 9px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 3px; }
    .pay-amt { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
    /* Footer */
    .rpt-footer {
      border-top: 1px solid var(--line);
      padding: 7px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.5px;
      color: var(--muted);
      background: var(--soft);
    }
    @media print {
      @page { size: A3 landscape; margin: 8mm 10mm; }
      body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { width: 100%; max-width: none; margin: 0; border: 0; }
      tr { page-break-inside: avoid; }
      .sec-row { page-break-after: avoid; }
    }
  </style>
</head>
<body>
<div class="page">

  <header class="hdr">
    <div class="co-side">
      ${coLogo(co1)}
      <div class="co-nm">${fv(co1.name)}</div>
      ${co1.address ? `<div class="co-inf">${fv(co1.address)}</div>` : ""}
      ${coContactLine(co1)}
      ${co1.tin ? `<div class="co-inf">TIN: ${fv(co1.tin)}</div>` : ""}
    </div>
    <div class="hdr-ctr">
      <div class="hdr-title">Daily Sales Report</div>
      <div class="hdr-sub">${fv(data.reportDate)}</div>
    </div>
    <div class="co-side r">
      ${coLogo(co2)}
      ${co2.name ? `<div class="co-nm">${fv(co2.name)}</div>` : ""}
      ${co2.address ? `<div class="co-inf">${fv(co2.address)}</div>` : ""}
      ${coContactLine(co2)}
    </div>
  </header>

  <div class="kpi-bar">
    <div class="kpi">
      <div class="kpi-lbl">Total Transactions</div>
      <div class="kpi-val">${data.transactionCount}</div>
      <div class="kpi-hint">invoices processed today</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Gross Sales</div>
      <div class="kpi-val">${P}&nbsp;${fmtN(data.totals.serviceAmount)}</div>
      <div class="kpi-hint">before discounts</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Total Discount</div>
      <div class="kpi-val">${P}&nbsp;${fmtN(data.totals.discount)}</div>
      <div class="kpi-hint">discounts applied</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Net Collected</div>
      <div class="kpi-val">${P}&nbsp;${fmtN(data.collected)}</div>
      <div class="kpi-hint">actual payments received</div>
    </div>
  </div>

  <div class="body">
    <table>
      <caption>Transaction Details — ${fv(data.reportDate)}</caption>
      <thead>
        <tr>
          <th style="width:28px">#</th>
          <th style="width:65px">Date</th>
          <th>Customer</th>
          <th style="width:110px">Vehicle</th>
          <th>Particulars</th>
          <th style="width:88px; text-align:right">Svc. Amount</th>
          <th style="width:72px; text-align:right">Discount</th>
          <th style="width:88px; text-align:right">Selling Price</th>
          <th style="width:78px; text-align:right">Total</th>
          <th style="width:88px">Invoice No.</th>
          <th style="width:88px">Payment Mode</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows.length > 0
          ? tableRows.join("")
          : `<tr class="empty-row"><td colspan="11">No transactions recorded for this date.</td></tr>`}
      </tbody>
      ${hasData
        ? `<tfoot>
          <tr>
            <td colspan="5" style="text-align:right; letter-spacing:0.05em; font-size:9px">COLUMN TOTALS</td>
            <td class="num">${fmtN(data.totals.serviceAmount)}</td>
            <td class="num">${fmtN(data.totals.discount)}</td>
            <td class="num">${fmtN(data.totals.sellingPrice)}</td>
            <td class="num">${fmtN(data.totals.grandTotal)}</td>
            <td colspan="2"></td>
          </tr>
        </tfoot>`
        : ""}
    </table>

    ${data.paymentBreakdown.length > 0 || data.totals.deposit > 0
      ? `<div class="s-hdr">Payment Breakdown</div>
        <div class="pay-grid">
          ${payCards}
          ${data.totals.deposit > 0
            ? `<div class="pay-card deposit">
                <div class="pay-lbl">Deposit Applied</div>
                <div class="pay-amt">${P}&nbsp;${fmtN(data.totals.deposit)}</div>
              </div>`
            : ""}
          <div class="pay-card grand">
            <div class="pay-lbl">Grand Total (Invoiced)</div>
            <div class="pay-amt">${P}&nbsp;${fmtN(data.totals.grandTotal)}</div>
          </div>
        </div>`
      : ""}
  </div>

  <footer class="rpt-footer">
    <span>Daily Sales Report &nbsp;&bull;&nbsp; ${fv(data.reportDate)}</span>
    <span>Printed: ${escapeHtml(printedAt)}</span>
  </footer>

</div>
</body>
</html>`;
}

// ─── Monthly Sales Summary renderer ──────────────────────────────────────────

export type MonthlySalesRow = {
  date: Date;
  sales: number;
  cash: number;
  localCreditCard: number;
  maya: number;
  gCash: number;
  bankTransfer: number;
  localDebitCard: number;
  es: number;
  discount: number;
};

export type MonthlySalesPrintData = {
  companies: ReportCompany[];
  startDate: string;
  endDate: string;
  rows: MonthlySalesRow[];
  totals: {
    sales: number;
    cash: number;
    localCreditCard: number;
    maya: number;
    gCash: number;
    bankTransfer: number;
    localDebitCard: number;
    es: number;
    discount: number;
  };
  daysActive: number;
  bestDayAmount: number;
  bestDayLabel: string;
};

export function renderMonthlySalesSummaryHtml(data: MonthlySalesPrintData): string {
  const companies = normalizeCompanies(data.companies);
  const co1 = companies[0];
  const co2 = companies[1];

  const P = "&#x20B1;";
  const fv = (s: string) => escapeHtml(s || "");
  const fmtN = (n: number) => escapeHtml(formatNumber(n));
  const fmtNz = (n: number) => (n === 0 ? "" : escapeHtml(formatNumber(n)));

  const printedAt = new Date().toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const coLogo = (co: ReportCompany) =>
    co.logoUrl
      ? `<img src="${escapeHtml(co.logoUrl)}" alt="${fv(co.name)}" class="co-logo" onerror="this.style.display='none'" />`
      : "";

  const coContactLine = (co: ReportCompany) => {
    const parts = [co.mobileNumber, co.email].filter(Boolean);
    return parts.length > 0
      ? `<div class="co-inf">${parts.map(fv).join("&nbsp;|&nbsp;")}</div>`
      : "";
  };

  const netRevenue = data.totals.sales - data.totals.discount;

  const fmtRowDate = (d: Date) =>
    d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

  // Table rows
  const tableRows = data.rows
    .map(
      (row, i) =>
        `<tr class="${i % 2 === 0 ? "row-a" : "row-b"}">
          <td class="nowrap">${escapeHtml(fmtRowDate(row.date))}</td>
          <td class="num bold">${fmtN(row.sales)}</td>
          <td class="num">${fmtNz(row.cash)}</td>
          <td class="num">${fmtNz(row.localCreditCard)}</td>
          <td class="num">${fmtNz(row.maya)}</td>
          <td class="num">${fmtNz(row.gCash)}</td>
          <td class="num">${fmtNz(row.bankTransfer)}</td>
          <td class="num">${fmtNz(row.localDebitCard)}</td>
          <td class="num">${fmtNz(row.es)}</td>
          <td class="num disc">${fmtNz(row.discount)}</td>
        </tr>`,
    )
    .join("");

  // Payment channel mix (only channels with data)
  type ChannelDef = { label: string; amount: number; color: string };
  const channels: ChannelDef[] = [
    { label: "Cash", amount: data.totals.cash, color: "#22c55e" },
    { label: "Credit Card", amount: data.totals.localCreditCard, color: "#3b82f6" },
    { label: "Maya", amount: data.totals.maya, color: "#a855f7" },
    { label: "GCash", amount: data.totals.gCash, color: "#06b6d4" },
    { label: "Bank Transfer", amount: data.totals.bankTransfer, color: "#f59e0b" },
    { label: "Debit Card", amount: data.totals.localDebitCard, color: "#6366f1" },
    { label: "E-Sales", amount: data.totals.es, color: "#ef4444" },
  ].filter((ch) => ch.amount > 0);

  const baseForPct = Math.max(netRevenue, 0.01);
  const channelCards = channels
    .map((ch) => {
      const pct = Math.min(100, (ch.amount / baseForPct) * 100);
      return `<div class="ch-card">
        <div class="ch-top">
          <span class="ch-lbl">${escapeHtml(ch.label)}</span>
          <span class="ch-pct">${pct.toFixed(1)}%</span>
        </div>
        <div class="ch-amt">${P}&nbsp;${fmtN(ch.amount)}</div>
        <div class="ch-bar-bg">
          <div class="ch-bar" style="width:${pct.toFixed(1)}%;background:${ch.color}"></div>
        </div>
      </div>`;
    })
    .join("");

  const periodLabel =
    data.startDate === data.endDate
      ? fv(data.startDate)
      : `${fv(data.startDate)} &mdash; ${fv(data.endDate)}`;

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Monthly Sales Summary</title>
  <style>
    :root {
      color-scheme: light;
      --primary: #0f4c81;
      --primary-dk: #0a3660;
      --text: #1e293b;
      --muted: #64748b;
      --line: #e2e8f0;
      --soft: #f8fafc;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #e2e8f0;
      color: var(--text);
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10.5px;
      line-height: 1.4;
    }
    .page {
      width: min(1120px, calc(100% - 24px));
      margin: 20px auto;
      background: white;
      border: 1px solid var(--line);
    }
    /* Header */
    .hdr {
      background: var(--primary-dk);
      color: white;
      padding: 14px 20px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 16px;
    }
    .co-side { font-size: 9.5px; line-height: 1.6; }
    .co-side.r { text-align: right; }
    .co-logo { max-height: 46px; max-width: 110px; object-fit: contain; display: block; margin-bottom: 3px; }
    .co-side.r .co-logo { margin-left: auto; }
    .co-nm { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    .co-inf { opacity: 0.78; font-size: 9px; }
    .hdr-ctr { text-align: center; }
    .hdr-title { font-size: 20px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.08em; white-space: nowrap; }
    .hdr-sub { font-size: 11px; opacity: 0.82; margin-top: 4px; }
    /* KPI strip */
    .kpi-bar {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border-bottom: 2px solid var(--primary);
    }
    .kpi { padding: 12px 16px; border-right: 1px solid var(--line); }
    .kpi:last-child { border-right: none; }
    .kpi-lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); margin-bottom: 3px; }
    .kpi-val { font-size: 20px; font-weight: 700; color: var(--primary); font-variant-numeric: tabular-nums; }
    .kpi-hint { font-size: 9px; color: var(--muted); margin-top: 2px; }
    /* Body */
    .body { padding: 14px 18px; }
    /* Table */
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    caption { text-align: left; font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); padding-bottom: 5px; }
    th {
      background: var(--primary-dk);
      color: white;
      padding: 6px 7px;
      text-align: right;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
      border: 1px solid var(--primary-dk);
    }
    th:first-child { text-align: left; }
    td { border: 1px solid var(--line); padding: 5px 7px; vertical-align: top; }
    .row-a td { background: white; }
    .row-b td { background: #f1f5f9; }
    tfoot td {
      background: var(--primary);
      color: white;
      font-weight: 700;
      border-color: var(--primary);
      text-align: right;
    }
    tfoot td:first-child { text-align: left; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bold { font-weight: 700; }
    .nowrap { white-space: nowrap; }
    .disc { color: #dc2626; }
    .empty-row td { text-align: center; color: var(--muted); padding: 20px; }
    /* Channel mix */
    .s-hdr {
      font-size: 9.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--muted);
      border-bottom: 1px solid var(--line); padding-bottom: 4px; margin: 14px 0 8px;
    }
    .ch-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 8px; }
    .ch-card { border: 1px solid var(--line); padding: 8px 10px; border-radius: 2px; background: var(--soft); }
    .ch-top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px; }
    .ch-lbl { font-size: 9.5px; font-weight: 700; color: var(--text); }
    .ch-pct { font-size: 9px; color: var(--muted); font-weight: 600; }
    .ch-amt { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; margin-bottom: 5px; }
    .ch-bar-bg { height: 5px; background: var(--line); border-radius: 3px; overflow: hidden; }
    .ch-bar { height: 100%; border-radius: 3px; }
    /* Best day callout */
    .best-day {
      margin-top: 12px; padding: 10px 14px;
      border: 1px solid var(--line); border-left: 3px solid var(--primary);
      background: var(--soft); border-radius: 2px; font-size: 10.5px;
    }
    /* Footer */
    .rpt-footer {
      border-top: 1px solid var(--line);
      padding: 7px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.5px;
      color: var(--muted);
      background: var(--soft);
    }
    @media print {
      @page { size: A4 landscape; margin: 8mm 10mm; }
      body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { width: 100%; max-width: none; margin: 0; border: 0; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
<div class="page">

  <header class="hdr">
    <div class="co-side">
      ${coLogo(co1)}
      <div class="co-nm">${fv(co1.name)}</div>
      ${co1.address ? `<div class="co-inf">${fv(co1.address)}</div>` : ""}
      ${coContactLine(co1)}
      ${co1.tin ? `<div class="co-inf">TIN: ${fv(co1.tin)}</div>` : ""}
    </div>
    <div class="hdr-ctr">
      <div class="hdr-title">Monthly Sales Summary</div>
      <div class="hdr-sub">${periodLabel}</div>
    </div>
    <div class="co-side r">
      ${coLogo(co2)}
      ${co2.name ? `<div class="co-nm">${fv(co2.name)}</div>` : ""}
      ${co2.address ? `<div class="co-inf">${fv(co2.address)}</div>` : ""}
      ${coContactLine(co2)}
    </div>
  </header>

  <div class="kpi-bar">
    <div class="kpi">
      <div class="kpi-lbl">Days w/ Sales</div>
      <div class="kpi-val">${data.daysActive}</div>
      <div class="kpi-hint">active days in period</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Gross Sales</div>
      <div class="kpi-val">${P}&nbsp;${fmtN(data.totals.sales)}</div>
      <div class="kpi-hint">before discounts</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Total Discount</div>
      <div class="kpi-val">${P}&nbsp;${fmtN(data.totals.discount)}</div>
      <div class="kpi-hint">discounts applied</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Net Revenue</div>
      <div class="kpi-val">${P}&nbsp;${fmtN(netRevenue)}</div>
      <div class="kpi-hint">after discounts</div>
    </div>
  </div>

  <div class="body">
    <table>
      <caption>Daily Breakdown</caption>
      <thead>
        <tr>
          <th style="width:90px; text-align:left">Date</th>
          <th style="width:88px">Sales</th>
          <th style="width:72px">Cash</th>
          <th style="width:84px">Credit Card</th>
          <th style="width:72px">Maya</th>
          <th style="width:72px">GCash</th>
          <th style="width:88px">Bank Transfer</th>
          <th style="width:72px">Debit Card</th>
          <th style="width:68px">E-Sales</th>
          <th style="width:72px">Discount</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows || `<tr class="empty-row"><td colspan="10">No data for the selected period.</td></tr>`}
      </tbody>
      ${data.rows.length > 0
        ? `<tfoot>
          <tr>
            <td>TOTAL</td>
            <td>${fmtN(data.totals.sales)}</td>
            <td>${fmtNz(data.totals.cash)}</td>
            <td>${fmtNz(data.totals.localCreditCard)}</td>
            <td>${fmtNz(data.totals.maya)}</td>
            <td>${fmtNz(data.totals.gCash)}</td>
            <td>${fmtNz(data.totals.bankTransfer)}</td>
            <td>${fmtNz(data.totals.localDebitCard)}</td>
            <td>${fmtNz(data.totals.es)}</td>
            <td>${fmtNz(data.totals.discount)}</td>
          </tr>
        </tfoot>`
        : ""}
    </table>

    ${channels.length > 0
      ? `<div class="s-hdr">Payment Channel Mix</div>
        <div class="ch-grid">${channelCards}</div>`
      : ""}

    ${data.bestDayAmount > 0
      ? `<div class="best-day">
          <strong>Best Sales Day:</strong>&nbsp;
          ${fv(data.bestDayLabel)} &nbsp;&mdash;&nbsp; ${P}&nbsp;${fmtN(data.bestDayAmount)}
        </div>`
      : ""}
  </div>

  <footer class="rpt-footer">
    <span>Monthly Sales Summary &nbsp;&bull;&nbsp; ${periodLabel}</span>
    <span>Printed: ${escapeHtml(printedAt)}</span>
  </footer>

</div>
</body>
</html>`;
}
