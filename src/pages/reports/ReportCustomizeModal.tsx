import { Building2, Loader2, Plus, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { Button } from "../../components/ui/Button";
import {
  buildDefaultReportSettings,
  resizeLogoFileToDataUrl,
} from "../../services/reportSettings";
import type {
  CompanyReportSettings,
  ReportSignatory,
} from "../../types/report";

interface ReportCustomizeModalProps {
  settings: CompanyReportSettings;
  companyName: string;
  onClose: () => void;
  onSave: (next: CompanyReportSettings) => Promise<void>;
}

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

// Restrained tones: the report uses the accent only for the masthead rule
const ACCENT_PRESETS: Array<{ color: string; label: string }> = [
  { color: "#111111", label: "Ink (default)" },
  { color: "#1e3a5f", label: "Navy" },
  { color: "#0f5f5a", label: "Deep teal" },
  { color: "#3f3f46", label: "Graphite" },
  { color: "#7a2e2e", label: "Oxblood" },
];

const SAMPLE_IDENTIFIERS = {
  reg: "Reg No: 123456",
  tin: "TIN: 123-456-789",
  wcf: "WCF: WCF-00042",
};
const SAMPLE_ADDRESS = "Plot 14, Samora Avenue, Dar es Salaam";
const SAMPLE_CONTACT = "Tel: +255 22 000 0000  |  payroll@company.co.tz";

const fieldClass =
  "h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]";

const signatoryFieldClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]";

/* ------------------------------------------------------------------ */
/* Small presentational helpers (module scope)                         */
/* ------------------------------------------------------------------ */

function Section({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3 border-b border-[var(--color-border)] pb-2">
        <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
          {number}
        </span>
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            {title}
          </h3>
        </div>
      </div>
      {children}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

/**
 * Schematic of the first page of a report, built from the same settings the
 * printed document uses. Identifiers and address are sample values.
 */
function TemplatePreview({
  draft,
  companyName,
}: {
  draft: CompanyReportSettings;
  companyName: string;
}) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(draft.accentColor)
    ? draft.accentColor
    : "#111111";
  const title = draft.displayName.trim() || companyName || "Company Name";

  const identifiers = [
    draft.showRegNumber ? SAMPLE_IDENTIFIERS.reg : null,
    draft.showTin ? SAMPLE_IDENTIFIERS.tin : null,
    draft.showWcf ? SAMPLE_IDENTIFIERS.wcf : null,
  ].filter((item): item is string => Boolean(item));

  const metaLines = [
    identifiers.join("  |  "),
    draft.showAddress ? SAMPLE_ADDRESS : "",
    draft.showAddress ? SAMPLE_CONTACT : "",
  ].filter(Boolean);

  const signatories = draft.signatories.filter((s) => s.enabled);
  const reference = `${draft.referencePrefix || "RPT"}-PAYREG-202612`;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[#e9ecef] p-3">
      <div className="rounded-md bg-white p-4 text-[#111] shadow-sm">
        {/* Masthead */}
        <div
          className="flex items-start justify-between gap-3 border-b-2 pb-2"
          style={{ borderColor: accent }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {draft.logoDataUrl ? (
              <img
                src={draft.logoDataUrl}
                alt=""
                className="h-8 max-w-[70px] object-contain"
              />
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold">{title}</p>
              <p className="truncate text-[7px] uppercase tracking-wider text-[#444]">
                {draft.headerSubtitle || "Document subtitle"}
              </p>
              {metaLines.map((line) => (
                <p key={line} className="truncate text-[7px] text-[#555]">
                  {line}
                </p>
              ))}
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-[9px] font-bold">Report title</p>
            <p className="text-[7px] text-[#444]">Reference {reference}</p>
            {draft.showConfidentialWatermark && (
              <span className="mt-1 inline-block border border-[#111] px-1 text-[6px] uppercase tracking-widest">
                Confidential
              </span>
            )}
          </div>
        </div>

        {/* Table skeleton */}
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full border-b border-[#111]" />
          <div className="h-1 w-full border-b border-[#d4d4d4]" />
          <div className="h-1 w-full border-b border-[#d4d4d4]" />
          <div className="h-1 w-full border-b border-[#111]" />
        </div>

        {/* Certification and signatures */}
        {signatories.length > 0 && (
          <div className="mt-4">
            <p className="text-[6px] font-bold uppercase tracking-wider">
              Certification and authorization
            </p>
            <div
              className="mt-2 grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${signatories.length}, minmax(0, 1fr))`,
              }}
            >
              {signatories.map((sig) => (
                <div key={sig.id}>
                  <div className="h-5 border-b border-[#111]" />
                  <p className="mt-0.5 truncate text-[6px] uppercase tracking-wider text-[#555]">
                    {sig.roleTitle || "Role"}
                  </p>
                  <p className="truncate text-[7px] font-semibold">
                    {sig.personName || "Name"}
                  </p>
                  <p className="truncate text-[6px] text-[#555]">
                    {sig.designation}
                  </p>
                  {sig.showStampBox && (
                    <div className="mt-1 h-7 border border-dashed border-[#999] text-center text-[5px] leading-[28px] tracking-widest text-[#888]">
                      OFFICIAL STAMP
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="mt-3 border-t border-[#999] pt-1 text-[6px] text-[#555]">
          {draft.footerNote || "Footer notice"}
        </p>
      </div>
      <p className="mt-2 text-center text-[10px] text-[var(--color-text-muted)]">
        Schematic of page 1. Identifiers and address are sample values.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export default function ReportCustomizeModal({
  settings,
  companyName,
  onClose,
  onSave,
}: ReportCustomizeModalProps) {
  const [draft, setDraft] = useState<CompanyReportSettings>(() => ({
    ...settings,
    signatories: settings.signatories.map((s) => ({ ...s })),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const patch = (changes: Partial<CompanyReportSettings>) =>
    setDraft((prev) => ({ ...prev, ...changes }));

  const handleLogoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      patch({ logoDataUrl: dataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load logo.");
    } finally {
      event.target.value = "";
    }
  };

  const updateSignatory = (id: string, change: Partial<ReportSignatory>) => {
    setDraft((prev) => ({
      ...prev,
      signatories: prev.signatories.map((s) =>
        s.id === id ? { ...s, ...change } : s,
      ),
    }));
  };

  const addSignatory = () => {
    setDraft((prev) => ({
      ...prev,
      signatories: [
        ...prev.signatories,
        {
          id: `sig-${Date.now()}`,
          roleTitle: "Audited By",
          personName: "",
          designation: "Internal Audit / Compliance",
          enabled: true,
          showStampBox: false,
        },
      ],
    }));
  };

  const removeSignatory = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      signatories: prev.signatories.filter((s) => s.id !== id),
    }));
  };

  const handleReset = () => {
    setDraft(buildDefaultReportSettings(settings.companyId, companyName));
  };

  const saveDraft = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save report template.",
      );
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text)]">
              Report Template
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template editor"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-0 overflow-hidden lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-7 overflow-y-auto p-6">
            {error && (
              <div className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] px-4 py-2.5 text-xs text-[var(--color-danger)]">
                {error}
              </div>
            )}

            {/* 1. Masthead */}
            <Section
              number="01"
              title="Masthead"
            >
              <div className="grid gap-4 md:grid-cols-[180px_1fr]">
                <div>
                  <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] bg-white p-2">
                    {draft.logoDataUrl ? (
                      <img
                        src={draft.logoDataUrl}
                        alt="Logo preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-slate-400">
                        <Building2 size={20} />
                        <span className="text-[10px]">No logo</span>
                      </div>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="mt-2 flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-8 flex-1 px-2.5 text-xs"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      Upload
                    </Button>
                    {draft.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => patch({ logoDataUrl: null })}
                        title="Remove logo"
                        className="flex h-8 items-center justify-center rounded-lg border border-[var(--color-border)] px-2.5 text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                      Display name
                    </span>
                    <input
                      type="text"
                      value={draft.displayName}
                      onChange={(e) => patch({ displayName: e.target.value })}
                      placeholder={companyName || "Company legal name"}
                      className={fieldClass}
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                      Subtitle
                    </span>
                    <input
                      type="text"
                      value={draft.headerSubtitle}
                      onChange={(e) =>
                        patch({ headerSubtitle: e.target.value })
                      }
                      placeholder="Official Statutory & Management Report"
                      className={fieldClass}
                    />
                  </label>
                </div>
              </div>
            </Section>

            {/* 2. Identification */}
            <Section
              number="02"
              title="Identification"
            >
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3.5">
                  <Toggle
                    label="Registration number"
                    checked={draft.showRegNumber}
                    onChange={(v) => patch({ showRegNumber: v })}
                  />
                  <Toggle
                    label="TIN"
                    checked={draft.showTin}
                    onChange={(v) => patch({ showTin: v })}
                  />
                  <Toggle
                    label="WCF number"
                    checked={draft.showWcf}
                    onChange={(v) => patch({ showWcf: v })}
                  />
                  <Toggle
                    label="Address, phone and email"
                    checked={draft.showAddress}
                    onChange={(v) => patch({ showAddress: v })}
                  />
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                    Reference prefix
                  </span>
                  <input
                    type="text"
                    maxLength={12}
                    value={draft.referencePrefix}
                    onChange={(e) =>
                      patch({ referencePrefix: e.target.value.toUpperCase() })
                    }
                    placeholder="RPT"
                    className={`${fieldClass} font-mono`}
                  />
                  <span className="mt-1.5 block text-[11px] text-[var(--color-text-muted)]">
                    Example: {draft.referencePrefix || "RPT"}-PAYREG-202612
                  </span>
                </label>
              </div>
            </Section>

            {/* 3. Accent and classification */}
            <Section
              number="03"
              title="Accent and classification"
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      draft.accentColor.toLowerCase() === preset.color;
                    return (
                      <button
                        key={preset.color}
                        type="button"
                        onClick={() => patch({ accentColor: preset.color })}
                        title={preset.label}
                        aria-label={preset.label}
                        style={{ backgroundColor: preset.color }}
                        className={`h-6 w-6 rounded-full border-2 transition-transform ${
                          selected
                            ? "scale-110 border-white ring-2 ring-[var(--color-brand)]"
                            : "border-transparent"
                        }`}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={draft.accentColor}
                    onChange={(e) => patch({ accentColor: e.target.value })}
                    title="Custom colour"
                    aria-label="Custom colour"
                    className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </div>

                <Toggle
                  label="Print 'Confidential' mark under the reference"
                  checked={draft.showConfidentialWatermark}
                  onChange={(v) => patch({ showConfidentialWatermark: v })}
                />
              </div>
            </Section>

            {/* 4. Certification and signatories */}
            <Section
              number="04"
              title="Certification and signatories"
            >
              <div className="space-y-2.5">
                {draft.signatories.map((sig) => (
                  <div
                    key={sig.id}
                    className="grid items-center gap-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-2.5 md:grid-cols-[auto_1fr_1.2fr_1.2fr_auto_auto]"
                  >
                    <input
                      type="checkbox"
                      checked={sig.enabled}
                      onChange={(e) =>
                        updateSignatory(sig.id, { enabled: e.target.checked })
                      }
                      title="Include this signatory"
                      aria-label="Include this signatory"
                    />

                    <input
                      type="text"
                      value={sig.roleTitle}
                      onChange={(e) =>
                        updateSignatory(sig.id, { roleTitle: e.target.value })
                      }
                      placeholder="Role, e.g. Prepared By"
                      className={signatoryFieldClass}
                    />

                    <input
                      type="text"
                      value={sig.personName}
                      onChange={(e) =>
                        updateSignatory(sig.id, { personName: e.target.value })
                      }
                      placeholder="Name (optional)"
                      className={signatoryFieldClass}
                    />

                    <input
                      type="text"
                      value={sig.designation}
                      onChange={(e) =>
                        updateSignatory(sig.id, { designation: e.target.value })
                      }
                      placeholder="Title / department"
                      className={signatoryFieldClass}
                    />

                    <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[11px] text-[var(--color-text-secondary)]">
                      <input
                        type="checkbox"
                        checked={sig.showStampBox}
                        onChange={(e) =>
                          updateSignatory(sig.id, {
                            showStampBox: e.target.checked,
                          })
                        }
                      />
                      Stamp box
                    </label>

                    <button
                      type="button"
                      onClick={() => removeSignatory(sig.id)}
                      title="Remove signatory"
                      aria-label="Remove signatory"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={addSignatory}
                >
                  <Plus size={13} />
                  Add signatory
                </Button>
              </div>

              <label className="mt-4 block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Footer notice
                </span>
                <textarea
                  rows={2}
                  value={draft.footerNote}
                  onChange={(e) => patch({ footerNote: e.target.value })}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                />
              </label>
            </Section>
          </div>

          {/* Live preview */}
          <aside className="hidden overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-surface-hover)] p-5 lg:block">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Live preview
            </p>
            <TemplatePreview draft={draft} companyName={companyName} />
          </aside>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] px-6 py-3.5">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <RotateCcw size={13} />
            Reset to standard
          </button>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void saveDraft()} disabled={saving}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              Save template
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}