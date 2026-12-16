import {
  Building2,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import {Button} from "../../components/ui/Button";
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

const ACCENT_PRESETS = [
  "#2f6fed",
  "#0f766e",
  "#1e293b",
  "#7c3aed",
  "#b45309",
  "#be123c",
];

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

  const handleLogoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      setDraft((prev) => ({ ...prev, logoDataUrl: dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load logo.");
    } finally {
      event.target.value = "";
    }
  };

  const updateSignatory = (
    id: string,
    patch: Partial<ReportSignatory>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      signatories: prev.signatories.map((s) =>
        s.id === id ? { ...s, ...patch } : s,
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text)]">
              Customize Company Report Template
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Configure your company logo, header reference layout, statutory
              identifiers, and required signatory blocks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] px-4 py-2.5 text-xs text-[var(--color-danger)]">
              {error}
            </div>
          )}

          {/* Brand & Logo Section */}
          <div className="grid gap-6 md:grid-cols-[240px_1fr]">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-hover)] p-4">
              <p className="text-xs font-semibold text-[var(--color-text)]">
                Company Logo
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                Appears at the top-left of every report header & PDF export.
              </p>

              <div className="mt-3 flex h-28 items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] bg-white p-3">
                {draft.logoDataUrl ? (
                  <img
                    src={draft.logoDataUrl}
                    alt="Company Logo Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400">
                    <Building2 size={24} />
                    <span className="text-[11px]">No logo uploaded</span>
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

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-8 flex-1 px-2.5 text-xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={13} />
                  Upload Logo
                </Button>
                {draft.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, logoDataUrl: null }))
                    }
                    className="flex h-8 items-center justify-center rounded-lg border border-[var(--color-border)] px-2.5 text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                    title="Remove Logo"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                    Report Display Name
                  </span>
                  <input
                    type="text"
                    value={draft.displayName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        displayName: e.target.value,
                      }))
                    }
                    placeholder={companyName || "Company Legal Name"}
                    className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                    Reference Code Prefix
                  </span>
                  <input
                    type="text"
                    maxLength={12}
                    value={draft.referencePrefix}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        referencePrefix: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="RPT"
                    className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 text-sm font-mono text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                    Document Header Classification / Subtitle
                  </span>
                  <input
                    type="text"
                    value={draft.headerSubtitle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        headerSubtitle: e.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />
                </label>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                    Brand Accent Color
                  </span>
                  <div className="flex h-10 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5">
                    {ACCENT_PRESETS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, accentColor: color }))
                        }
                        style={{ backgroundColor: color }}
                        className={`h-5 w-5 rounded-full border-2 transition-transform ${
                          draft.accentColor.toLowerCase() === color
                            ? "scale-110 border-white ring-2 ring-[var(--color-brand)]"
                            : "border-transparent"
                        }`}
                        title={color}
                      />
                    ))}
                    <input
                      type="color"
                      value={draft.accentColor}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          accentColor: e.target.value,
                        }))
                      }
                      className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      title="Custom accent color"
                    />
                  </div>
                </div>
              </div>

              {/* Company Metadata Toggles */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-hover)] p-3.5">
                <p className="mb-2.5 text-xs font-semibold text-[var(--color-text)]">
                  Company Reference Details Shown on Header
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-xs text-[var(--color-text-secondary)]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showTin}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          showTin: e.target.checked,
                        }))
                      }
                    />
                    Show TIN Number
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showWcf}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          showWcf: e.target.checked,
                        }))
                      }
                    />
                    Show WCF Number
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showRegNumber}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          showRegNumber: e.target.checked,
                        }))
                      }
                    />
                    Show Registration No.
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showAddress}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          showAddress: e.target.checked,
                        }))
                      }
                    />
                    Show Address & Contact
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showConfidentialWatermark}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          showConfidentialWatermark: e.target.checked,
                        }))
                      }
                    />
                    Confidential Watermark
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Required Personnel & Standard Signatories */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-hover)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--color-text)]">
                  Required Personnel & Authorized Signatories
                </h3>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Included automatically on official statutory, payroll, and
                  management reports to meet modern audit standards.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-3 text-xs"
                onClick={addSignatory}
              >
                <Plus size={13} />
                Add Signatory
              </Button>
            </div>

            <div className="space-y-2.5">
              {draft.signatories.map((sig) => (
                <div
                  key={sig.id}
                  className="grid items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 md:grid-cols-[auto_1fr_1fr_1fr_auto_auto]"
                >
                  <input
                    type="checkbox"
                    checked={sig.enabled}
                    onChange={(e) =>
                      updateSignatory(sig.id, { enabled: e.target.checked })
                    }
                    title="Enable signatory block"
                  />

                  <input
                    type="text"
                    value={sig.roleTitle}
                    onChange={(e) =>
                      updateSignatory(sig.id, { roleTitle: e.target.value })
                    }
                    placeholder="Role (e.g. Prepared By)"
                    className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />

                  <input
                    type="text"
                    value={sig.personName}
                    onChange={(e) =>
                      updateSignatory(sig.id, { personName: e.target.value })
                    }
                    placeholder="Printed Name (or leave blank)"
                    className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />

                  <input
                    type="text"
                    value={sig.designation}
                    onChange={(e) =>
                      updateSignatory(sig.id, { designation: e.target.value })
                    }
                    placeholder="Title / Department"
                    className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />

                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--color-text-secondary)] whitespace-nowrap cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sig.showStampBox}
                      onChange={(e) =>
                        updateSignatory(sig.id, {
                          showStampBox: e.target.checked,
                        })
                      }
                    />
                    Stamp Box
                  </label>

                  <button
                    type="button"
                    onClick={() => removeSignatory(sig.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)]"
                    title="Remove signatory"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Footer Note */}
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
              Footer Verification & Compliance Notice
            </span>
            <textarea
              rows={2}
              value={draft.footerNote}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, footerNote: e.target.value }))
              }
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
            />
          </label>
        </form>

        {/* Actions */}
        <div className="flex items-center justify-between border-t border-[var(--color-border)] px-6 py-4">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <RotateCcw size={13} />
            Reset to Standard Defaults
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
            <Button
              type="button"
              onClick={() => void handleSubmit({ preventDefault: () => {} } as React.FormEvent)}
              disabled={saving}
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Save Report Template
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
