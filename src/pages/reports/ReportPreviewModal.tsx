import {
  Building2,
  Download,
  Printer,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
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

function escapeCsvCell(value: string): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function ReportPreviewModal({
  report,
  company,
  settings,
  onClose,
  onCustomize,
  onExported,
}: ReportPreviewModalProps) {
  const companyTitle =
    settings.displayName.trim() || company?.name || "Company Name";
  const accent = settings.accentColor || "#2f6fed";
  const activeSignatories = settings.signatories.filter((s) => s.enabled);

  const metadataItems = [
    settings.showRegNumber && company?.registration_number
      ? `Reg No: ${company.registration_number}`
      : null,
    settings.showTin && company?.tin_number
      ? `TIN: ${company.tin_number}`
      : null,
    settings.showWcf && company?.wcf_number
      ? `WCF: ${company.wcf_number}`
      : null,
    settings.showAddress && (company?.address || company?.city)
      ? [company.address, company.city].filter(Boolean).join(", ")
      : null,
    settings.showAddress && company?.phone ? `Tel: ${company.phone}` : null,
    settings.showAddress && company?.email ? company.email : null,
  ].filter(Boolean) as string[];

  const handleExportCsv = () => {
    const lines: string[] = [
      [companyTitle, settings.headerSubtitle].map(escapeCsvCell).join(","),
      [report.title, report.subtitle, `Ref: ${report.referenceCode}`]
        .map(escapeCsvCell)
        .join(","),
      [`Generated: ${report.generatedAt}`, `By: ${report.generatedBy}`, report.dataSourceNote]
        .map(escapeCsvCell)
        .join(","),
      "",
      report.columns.map((c) => escapeCsvCell(c.label)).join(","),
      ...report.rows.map((row) =>
        report.columns.map((c) => escapeCsvCell(row[c.key] ?? "")).join(","),
      ),
    ];

    if (report.totalsRow) {
      lines.push(
        report.columns
          .map((c) => escapeCsvCell(report.totalsRow?.[c.key] ?? ""))
          .join(","),
      );
    }

    if (report.requiresOfficialSignoff && activeSignatories.length > 0) {
      lines.push("");
      lines.push(
        activeSignatories
          .map((s) => escapeCsvCell(`${s.roleTitle}: ${s.personName || "__________"}`))
          .join(","),
      );
    }

    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.referenceCode}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onExported?.("csv");
  };

  const handlePrint = () => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const kpiHtml = report.kpis
      .map(
        (kpi) => `
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(kpi.label)}</div>
        <div class="kpi-value">${escapeHtml(kpi.value)}</div>
      </div>`,
      )
      .join("");

    const headCols = report.columns
      .map(
        (col) =>
          `<th class="${col.align === "right" ? "num" : col.align === "center" ? "center" : ""}">${escapeHtml(col.label)}</th>`,
      )
      .join("");

    const bodyRows =
      report.rows.length > 0
        ? report.rows
            .map(
              (row) =>
                `<tr>${report.columns
                  .map(
                    (col) =>
                      `<td class="${col.align === "right" ? "num" : col.align === "center" ? "center" : ""}">${escapeHtml(row[col.key] ?? "")}</td>`,
                  )
                  .join("")}</tr>`,
            )
            .join("")
        : `<tr><td colspan="${report.columns.length}" class="empty">No matching records for the selected filters.</td></tr>`;

    const totalHtml = report.totalsRow
      ? `<tfoot><tr>${report.columns
          .map(
            (col) =>
              `<td class="${col.align === "right" ? "num" : col.align === "center" ? "center" : ""}">${escapeHtml(report.totalsRow?.[col.key] ?? "")}</td>`,
          )
          .join("")}</tr></tfoot>`
      : "";

    const signatoriesHtml =
      report.requiresOfficialSignoff && activeSignatories.length > 0
        ? `
      <div class="signatories">
        <div class="sig-header">Official Verification & Required Authorization Signatures</div>
        <div class="sig-grid">
          ${activeSignatories
            .map(
              (s) => `
            <div class="sig-box">
              <div class="sig-role">${escapeHtml(s.roleTitle)}</div>
              <div class="sig-line"></div>
              <div class="sig-name">${escapeHtml(s.personName || "Name & Signature")}</div>
              <div class="sig-title">${escapeHtml(s.designation || "")}</div>
              <div class="sig-date">Date: ____ / ____ / ________</div>
              ${s.showStampBox ? `<div class="stamp-box">OFFICIAL COMPANY STAMP</div>` : ""}
            </div>`,
            )
            .join("")}
        </div>
      </div>`
        : "";

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)} - ${escapeHtml(report.referenceCode)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; font-size: 11px; background: #fff; }
    .watermark { position: fixed; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-24deg); font-size: 64px; font-weight: 800; color: rgba(15,23,42,0.05); pointer-events: none; letter-spacing: 6px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${escapeHtml(accent)}; padding-bottom: 12px; margin-bottom: 14px; }
    .brand { display: flex; gap: 12px; align-items: center; }
    .logo { max-height: 52px; max-width: 140px; object-fit: contain; }
    .company-name { font-size: 18px; font-weight: 700; color: #0f172a; }
    .subtitle { font-size: 11px; font-weight: 600; color: ${escapeHtml(accent)}; text-transform: uppercase; letter-spacing: 0.05em; margin-top: 2px; }
    .meta-strip { margin-top: 4px; font-size: 10px; color: #475569; }
    .doc-meta { text-align: right; font-size: 10px; color: #475569; }
    .doc-title { font-size: 15px; font-weight: 700; color: #0f172a; }
    .ref-pill { display: inline-block; margin-top: 4px; padding: 2px 8px; border-radius: 999px; background: #f1f5f9; border: 1px solid #cbd5e1; font-family: monospace; font-size: 10px; font-weight: 600; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
    .kpi-card { border: 1px solid #e2e8f0; border-left: 3px solid ${escapeHtml(accent)}; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
    .kpi-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .kpi-value { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: ${escapeHtml(accent)}; color: #fff; font-size: 10px; font-weight: 600; text-align: left; padding: 7px 8px; border: 1px solid ${escapeHtml(accent)}; }
    td { padding: 6px 8px; border: 1px solid #e2e8f0; font-size: 10px; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tfoot td { background: #e2e8f0; font-weight: 700; border-top: 2px solid #94a3b8; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .center { text-align: center; }
    .empty { text-align: center; padding: 18px; color: #64748b; }
    .signatories { margin-top: 14px; page-break-inside: avoid; }
    .sig-header { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin-bottom: 8px; }
    .sig-grid { display: grid; grid-template-columns: repeat(${Math.max(1, activeSignatories.length)}, 1fr); gap: 14px; }
    .sig-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #fff; }
    .sig-role { font-size: 10px; font-weight: 700; color: ${escapeHtml(accent)}; text-transform: uppercase; }
    .sig-line { margin-top: 28px; border-bottom: 1px dashed #64748b; }
    .sig-name { margin-top: 4px; font-weight: 600; font-size: 10px; }
    .sig-title { font-size: 9px; color: #64748b; }
    .sig-date { margin-top: 6px; font-size: 9px; color: #475569; }
    .stamp-box { margin-top: 8px; border: 1px dashed #94a3b8; border-radius: 4px; text-align: center; padding: 10px 6px; font-size: 9px; color: #94a3b8; letter-spacing: 0.08em; }
    .footer { margin-top: 14px; border-top: 1px solid #cbd5e1; padding-top: 8px; display: flex; justify-content: space-between; font-size: 9px; color: #64748b; }
  </style>
</head>
<body>
  ${settings.showConfidentialWatermark ? '<div class="watermark">CONFIDENTIAL</div>' : ""}
  <div class="header">
    <div class="brand">
      ${settings.logoDataUrl ? `<img class="logo" src="${escapeHtml(settings.logoDataUrl)}" alt="Logo" />` : ""}
      <div>
        <div class="company-name">${escapeHtml(companyTitle)}</div>
        <div class="subtitle">${escapeHtml(settings.headerSubtitle)}</div>
        ${metadataItems.length > 0 ? `<div class="meta-strip">${metadataItems.map(escapeHtml).join(" • ")}</div>` : ""}
      </div>
    </div>
    <div class="doc-meta">
      <div class="doc-title">${escapeHtml(report.title)}</div>
      <div>${escapeHtml(report.subtitle)}</div>
      <div class="ref-pill">${escapeHtml(report.referenceCode)}</div>
      <div style="margin-top:4px;">Generated: ${escapeHtml(report.generatedAt)} • By ${escapeHtml(report.generatedBy)}</div>
    </div>
  </div>
  <div class="kpi-grid">${kpiHtml}</div>
  <table>
    <thead><tr>${headCols}</tr></thead>
    <tbody>${bodyRows}</tbody>
    ${totalHtml}
  </table>
  ${signatoriesHtml}
  <div class="footer">
    <span>${escapeHtml(settings.footerNote)}</span>
    <span>Source: ${escapeHtml(report.dataSourceNote)}</span>
  </div>
</body>
</html>`;

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      iframe.onload = () => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1000);
      };
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            if (document.body.contains(iframe)) document.body.removeChild(iframe);
          }, 1200);
        }
      }, 250);
    }
    onExported?.("print");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--color-text)]">
                {report.title}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                {report.subtitle} • {report.dataSourceNote}
              </p>
            </div>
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
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modern Paper Preview Canvas */}
        <div className="flex-1 overflow-y-auto bg-[var(--color-background)]/60 p-4 sm:p-6">
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl sm:p-8">
            {settings.showConfidentialWatermark && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="-rotate-12 select-none text-6xl font-black tracking-[0.25em] text-slate-900/[0.04]">
                  CONFIDENTIAL
                </span>
              </div>
            )}

            {/* Executive Report Header */}
            <div
              className="relative flex flex-col justify-between gap-4 border-b-4 pb-5 sm:flex-row sm:items-start"
              style={{ borderColor: accent }}
            >
              <div className="flex items-start gap-4">
                {settings.logoDataUrl ? (
                  <img
                    src={settings.logoDataUrl}
                    alt={`${companyTitle} Logo`}
                    className="h-14 max-w-[150px] object-contain"
                  />
                ) : (
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: accent }}
                  >
                    <Building2 size={22} />
                  </div>
                )}

                <div>
                  <h3 className="text-xl font-bold tracking-tight text-slate-900">
                    {companyTitle}
                  </h3>
                  <p
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: accent }}
                  >
                    {settings.headerSubtitle}
                  </p>
                  {metadataItems.length > 0 && (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {metadataItems.join(" • ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-base font-bold text-slate-900">
                  {report.title}
                </p>
                <p className="text-xs text-slate-600">{report.subtitle}</p>
                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {report.referenceCode}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Generated: {report.generatedAt} • By {report.generatedBy}
                </p>
              </div>
            </div>

            {/* KPI Executive Strip */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {report.kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                  style={{ borderLeftWidth: "4px", borderLeftColor: accent }}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {kpi.label}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Structured Report Table */}
            <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ backgroundColor: accent }}>
                    {report.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-3 py-2.5 font-semibold text-white whitespace-nowrap ${
                          col.align === "right"
                            ? "text-right"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left"
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={report.columns.length}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        No matching data records found for this period or
                        filter.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row, idx) => (
                      <tr
                        key={idx}
                        className={idx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}
                      >
                        {report.columns.map((col) => (
                          <td
                            key={col.key}
                            className={`px-3 py-2 whitespace-nowrap text-slate-800 ${
                              col.align === "right"
                                ? "text-right tabular-nums font-medium"
                                : col.align === "center"
                                  ? "text-center"
                                  : "text-left"
                            }`}
                          >
                            {row[col.key] ?? "-"}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
                {report.totalsRow && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                      {report.columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3 py-2.5 whitespace-nowrap ${
                            col.align === "right"
                              ? "text-right tabular-nums"
                              : col.align === "center"
                                ? "text-center"
                                : "text-left"
                          }`}
                        >
                          {report.totalsRow?.[col.key] ?? ""}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Required Personnel Signatory Blocks */}
            {report.requiresOfficialSignoff && activeSignatories.length > 0 && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={15} style={{ color: accent }} />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      Authorized Personnel Sign-Off & Certification
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {report.standardSignatoryNotes}
                  </span>
                </div>

                <div
                  className="grid gap-4"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(
                      activeSignatories.length,
                      4,
                    )}, minmax(0, 1fr))`,
                  }}
                >
                  {activeSignatories.map((sig) => (
                    <div
                      key={sig.id}
                      className="rounded-lg border border-slate-200 bg-white p-3.5"
                    >
                      <p
                        className="text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: accent }}
                      >
                        {sig.roleTitle}
                      </p>

                      <div className="mt-8 border-b border-dashed border-slate-400" />

                      <p className="mt-1.5 text-xs font-semibold text-slate-900">
                        {sig.personName || "Name & Signature"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {sig.designation || "Authorized Role"}
                      </p>
                      <p className="mt-2 text-[10px] text-slate-500">
                        Date: ____ / ____ / ________
                      </p>

                      {sig.showStampBox && (
                        <div className="mt-2.5 rounded border border-dashed border-slate-300 py-2 text-center text-[9px] font-semibold tracking-widest text-slate-400">
                          OFFICIAL COMPANY STAMP
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Report Footer */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
              <span>{settings.footerNote}</span>
              <span>Source: {report.dataSourceNote}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
