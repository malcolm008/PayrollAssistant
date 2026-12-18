import { Download, Printer, Settings2, X } from "lucide-react";
import { useMemo } from "react";

import { Button } from "../../components/ui/Button";
import type { CompanyRow } from "../../services/company";
import type {
  CompanyReportSettings,
  ReportDocumentData,
} from "../../types/report";

interface ReportPreviewModalProps {
  report: ReportDocumentData;
  company: CompanyRow | null;
  settings: CompanyReportSettings;
  onClose: () => void;
  onCustomize: () => void;
  onExported?: (mode: "csv" | "print") => void;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function safeAccent(color: string | undefined): string {
  return color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#111111";
}

function safeRef(ref: string): string {
  return ref.replace(/[^A-Za-z0-9\-_]/g, "");
}

function buildMetaLines(
  company: CompanyRow | null,
  settings: CompanyReportSettings,
): string[] {
  const identifiers = [
    settings.showRegNumber && company?.registration_number
      ? `Reg No: ${company.registration_number}`
      : null,
    settings.showTin && company?.tin_number
      ? `TIN: ${company.tin_number}`
      : null,
    settings.showWcf && company?.wcf_number
      ? `WCF: ${company.wcf_number}`
      : null,
  ].filter((item): item is string => Boolean(item));

  const address =
    settings.showAddress && (company?.address || company?.city)
      ? [company.address, company.city].filter(Boolean).join(", ")
      : "";
  const phone =
    settings.showAddress && company?.phone ? `Tel: ${company.phone}` : "";
  const email =
    settings.showAddress && company?.email ? company.email : "";

  return [identifiers.join("  |  "), address, phone, email].filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Single source of truth: the preview and the print both use this     */
/* ------------------------------------------------------------------ */

function buildReportHtml(
  report: ReportDocumentData,
  company: CompanyRow | null,
  settings: CompanyReportSettings,
): string {
  const companyTitle =
    settings.displayName.trim() || company?.name || "Company Name";
  const accent = safeAccent(settings.accentColor);
  const metaLines = buildMetaLines(company, settings);
  const colCount = report.columns.length;

  const alignClass = (align?: string) =>
    align === "right" ? "num" : align === "center" ? "ctr" : "";

  const kpiCells = report.kpis
    .map(
      (kpi) => `
        <td style="width:${(100 / Math.max(report.kpis.length, 1)).toFixed(2)}%">
          <div class="label">${escapeHtml(kpi.label)}</div>
          <div class="value">${escapeHtml(kpi.value)}</div>
        </td>`,
    )
    .join("");

  const headCells = report.columns
    .map(
      (col) =>
        `<th class="${alignClass(col.align)}">${escapeHtml(col.label)}</th>`,
    )
    .join("");

  const bodyRows =
    report.rows.length === 0
      ? `<tr><td colspan="${colCount}" class="empty">No records match the selected period and filters.</td></tr>`
      : report.rows
          .map(
            (row) =>
              `<tr>${report.columns
                .map(
                  (col) =>
                    `<td class="${alignClass(col.align)}">${escapeHtml(row[col.key] ?? "")}</td>`,
                )
                .join("")}</tr>`,
          )
          .join("");

  const totalsHtml = report.totalsRow
    ? `<tfoot><tr>${report.columns
        .map(
          (col) =>
            `<td class="${alignClass(col.align)}">${escapeHtml(report.totalsRow?.[col.key] ?? "")}</td>`,
        )
        .join("")}</tr></tfoot>`
    : "";

  const signatories =
    report.requiresOfficialSignoff
      ? settings.signatories.filter((s) => s.enabled)
      : [];

  const signatureBlock =
    signatories.length > 0
      ? `
    <section class="cert">
      <div class="cert-title">Certification and authorization</div>
      <p class="cert-text">${escapeHtml(report.standardSignatoryNotes)}</p>
      <table class="sign"><tr>
        ${signatories
          .map(
            (s) => `
          <td style="width:${(100 / signatories.length).toFixed(2)}%">
            <div class="sig-space"></div>
            <div class="sig-role">${escapeHtml(s.roleTitle)}</div>
            <div class="sig-name">${escapeHtml(s.personName || "Name")}</div>
            <div class="sig-desig">${escapeHtml(s.designation || "")}</div>
            <div class="sig-date">Date: ____ / ____ / ________</div>
            ${s.showStampBox ? `<div class="stamp">OFFICIAL STAMP</div>` : ""}
          </td>`,
          )
          .join("")}
      </tr></table>
    </section>`
      : "";

  const logoHtml = settings.logoDataUrl
    ? `<img class="logo" src="${escapeHtml(settings.logoDataUrl)}" alt="" />`
    : "";

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(report.title)} - ${escapeHtml(report.referenceCode)}</title>
<style>
  @page {
    size: A4 landscape;
    margin: 12mm 12mm 16mm 12mm;
    @bottom-left {
      content: "${safeRef(report.referenceCode)}";
      font-size: 8px;
      color: #666;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-size: 8px;
      color: #666;
    }
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: "Helvetica Neue", Arial, "Segoe UI", sans-serif;
    color: #111;
    font-size: 10px;
    line-height: 1.4;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet { max-width: 1040px; margin: 0 auto; padding: 28px 32px; background: #fff; }

  @media screen {
    body { background: #e9ecef; }
    .sheet { margin: 16px auto; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
  }
  @media print {
    body { background: #fff; }
    .sheet { max-width: none; margin: 0; padding: 0; box-shadow: none; }
  }

  /* Masthead */
  .masthead {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    padding-bottom: 10px;
    border-bottom: 2px solid ${accent};
  }
  .org { display: flex; gap: 14px; align-items: center; }
  .logo { height: 46px; max-width: 130px; object-fit: contain; }
  .org-name { font-size: 15px; font-weight: 700; }
  .org-sub {
    font-size: 9px;
    color: #444;
    margin-top: 2px;
    text-transform: uppercase;
    letter-spacing: .08em;
  }
  .org-meta { font-size: 9px; color: #555; margin-top: 4px; line-height: 1.55; }
  .doc { text-align: right; }
  .doc-title { font-size: 14px; font-weight: 700; }
  .doc-sub { font-size: 9.5px; color: #444; margin-top: 2px; }
  .doc-ref { font-size: 9.5px; margin-top: 6px; color: #333; }
  .doc-ref strong { font-weight: 600; font-variant-numeric: tabular-nums; }
  .classification {
    display: inline-block;
    margin-top: 6px;
    font-size: 8px;
    letter-spacing: .14em;
    text-transform: uppercase;
    border: 1px solid #111;
    padding: 2px 6px;
  }

  /* Document control */
  .control {
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0 14px;
    font-size: 9px;
  }
  .control td { padding: 3px 0; vertical-align: top; }
  .control .k {
    width: 13%;
    color: #555;
    text-transform: uppercase;
    letter-spacing: .06em;
    font-size: 8px;
  }
  .control .v { width: 37%; font-weight: 600; }

  /* Summary strip */
  .summary {
    width: 100%;
    border-collapse: collapse;
    border-top: 1px solid #111;
    border-bottom: 1px solid #111;
    margin-bottom: 14px;
  }
  .summary td { padding: 8px 10px; border-left: 1px solid #bbb; vertical-align: top; }
  .summary td:first-child { border-left: none; }
  .summary .label {
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: .08em;
    color: #555;
  }
  .summary .value {
    font-size: 13px;
    font-weight: 700;
    margin-top: 3px;
    font-variant-numeric: tabular-nums;
  }

  /* Data table */
  table.data { width: 100%; border-collapse: collapse; }
  table.data thead { display: table-header-group; }
  table.data th {
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: .06em;
    font-weight: 700;
    text-align: left;
    padding: 6px 7px;
    border-bottom: 1.25px solid #111;
  }
  table.data td {
    padding: 5px 7px;
    border-bottom: 0.5px solid #d4d4d4;
    font-size: 9.5px;
    vertical-align: top;
  }
  table.data tr { page-break-inside: avoid; }
  table.data tfoot td {
    border-top: 1px solid #111;
    border-bottom: 3px double #111;
    font-weight: 700;
    padding: 6px 7px;
  }
  .num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ctr { text-align: center !important; }
  .empty { text-align: center; padding: 22px; color: #555; font-style: italic; }

  /* Certification and signatures */
  .cert { margin-top: 22px; page-break-inside: avoid; }
  .cert-title {
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: .08em;
    font-weight: 700;
    margin-bottom: 6px;
  }
  .cert-text { font-size: 9px; color: #333; margin: 0 0 14px; }
  table.sign { width: 100%; border-collapse: separate; border-spacing: 16px 0; margin: 0 -16px; }
  table.sign td { vertical-align: bottom; }
  .sig-space { height: 42px; border-bottom: 1px solid #111; }
  .sig-role {
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: .06em;
    color: #555;
    margin-top: 4px;
  }
  .sig-name { font-size: 9.5px; font-weight: 600; margin-top: 2px; }
  .sig-desig { font-size: 8.5px; color: #555; }
  .sig-date { font-size: 8.5px; color: #555; margin-top: 6px; }
  .stamp {
    margin-top: 8px;
    height: 52px;
    border: 1px dashed #999;
    font-size: 7.5px;
    letter-spacing: .1em;
    color: #888;
    text-align: center;
    line-height: 52px;
  }

  /* Footer */
  .footer {
    margin-top: 18px;
    padding-top: 6px;
    border-top: 0.5px solid #999;
    font-size: 8px;
    color: #555;
  }
</style>
</head>
<body>
<div class="sheet">
  <header class="masthead">
    <div class="org">
      ${logoHtml}
      <div>
        <div class="org-name">${escapeHtml(companyTitle)}</div>
        <div class="org-sub">${escapeHtml(settings.headerSubtitle)}</div>
        ${
          metaLines.length > 0
            ? `<div class="org-meta">${metaLines
                .map((line) => `<div>${escapeHtml(line)}</div>`)
                .join("")}</div>`
            : ""
        }
      </div>
    </div>
    <div class="doc">
      <div class="doc-title">${escapeHtml(report.title)}</div>
      <div class="doc-sub">${escapeHtml(report.subtitle)}</div>
      <div class="doc-ref">Reference <strong>${escapeHtml(report.referenceCode)}</strong></div>
      ${settings.showConfidentialWatermark ? `<div class="classification">Confidential</div>` : ""}
    </div>
  </header>

  <table class="control">
    <tr>
      <td class="k">Payroll period</td>
      <td class="v">${escapeHtml(report.periodLabel)}</td>
      <td class="k">Generated</td>
      <td class="v">${escapeHtml(report.generatedAt)}</td>
    </tr>
    <tr>
      <td class="k">Prepared by</td>
      <td class="v">${escapeHtml(report.generatedBy)}</td>
      <td class="k">Data source</td>
      <td class="v">${escapeHtml(report.dataSourceNote)}</td>
    </tr>
  </table>

  ${
    report.kpis.length > 0
      ? `<table class="summary"><tr>${kpiCells}</tr></table>`
      : ""
  }

  <table class="data">
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
    ${totalsHtml}
  </table>

  ${signatureBlock}

  <footer class="footer">${escapeHtml(settings.footerNote)}</footer>
</div>
</body>
</html>`;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function ReportPreviewModal({
  report,
  company,
  settings,
  onClose,
  onCustomize,
  onExported,
}: ReportPreviewModalProps) {
  const documentHtml = useMemo(
    () => buildReportHtml(report, company, settings),
    [report, company, settings],
  );

  const handleExportCsv = () => {
    const companyTitle =
      settings.displayName.trim() || company?.name || "Company Name";
    const signatories = report.requiresOfficialSignoff
      ? settings.signatories.filter((s) => s.enabled)
      : [];

    const lines: string[] = [
      [companyTitle, settings.headerSubtitle].map(escapeCsvCell).join(","),
      [report.title, report.subtitle, `Ref: ${report.referenceCode}`]
        .map(escapeCsvCell)
        .join(","),
      [
        `Generated: ${report.generatedAt}`,
        `By: ${report.generatedBy}`,
        report.dataSourceNote,
      ]
        .map(escapeCsvCell)
        .join(","),
      "",
      report.columns.map((c) => escapeCsvCell(c.label)).join(","),
      ...report.rows.map((row) =>
        report.columns
          .map((c) => escapeCsvCell(row[c.key] ?? ""))
          .join(","),
      ),
    ];

    if (report.totalsRow) {
      lines.push(
        report.columns
          .map((c) => escapeCsvCell(report.totalsRow?.[c.key] ?? ""))
          .join(","),
      );
    }

    if (signatories.length > 0) {
      lines.push("");
      lines.push(
        signatories
          .map((s) =>
            escapeCsvCell(`${s.roleTitle}: ${s.personName || "__________"}`),
          )
          .join(","),
      );
    }

    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeRef(report.referenceCode)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onExported?.("csv");
  };

  const handlePrint = () => {
    const frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);

    const win = frame.contentWindow;
    const doc = frame.contentDocument ?? win?.document;
    if (!win || !doc) {
      frame.remove();
      return;
    }

    doc.open();
    doc.write(documentHtml);
    doc.close();

    // Give the document a moment to lay out before the print dialog opens
    setTimeout(() => {
      win.focus();
      win.print();
      setTimeout(() => frame.remove(), 1000);
    }, 300);

    onExported?.("print");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--color-text)]">
              {report.title}
            </h2>
            <p className="truncate text-xs text-[var(--color-text-muted)]">
              {report.subtitle} • {report.dataSourceNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              className="h-9 px-3 text-xs"
              onClick={onCustomize}
            >
              <Settings2 size={14} />
              Customize Template
            </Button>

            <Button
              type="button"
              variant="secondary"
              className="h-9 px-3 text-xs"
              onClick={handlePrint}
            >
              <Printer size={14} />
              Print / Save PDF
            </Button>

            <Button
              type="button"
              className="h-9 px-3 text-xs"
              onClick={handleExportCsv}
            >
              <Download size={14} />
              Export CSV
            </Button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden bg-[#e9ecef] p-3">
          <iframe
            title={`${report.title} preview`}
            srcDoc={documentHtml}
            sandbox=""
            className="h-[70vh] w-full rounded-md border border-[var(--color-border)] bg-white"
          />
        </div>
      </div>
    </div>
  );
}