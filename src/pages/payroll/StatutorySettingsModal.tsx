import { Loader2, ShieldCheck, X } from "lucide-react";
import { useState } from "react";

import { Button } from "../../components/ui/Button";
import {
  DEFAULT_STATUTORY_SETTINGS,
  type CompanyStatutorySettings,
  type PensionBasis,
} from "../../types/payrollCalculation";

interface StatutorySettingsModalProps {
  settings: CompanyStatutorySettings;
  canEdit: boolean;
  onSave: (next: CompanyStatutorySettings) => Promise<void>;
  onClose: () => void;
}

export function StatutorySettingsModal({
  settings,
  canEdit,
  onSave,
  onClose,
}: StatutorySettingsModalProps) {
  const [draft, setDraft] = useState<CompanyStatutorySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setNum = (key: keyof CompanyStatutorySettings, raw: string) => {
    const val = Number(raw);
    setDraft((curr) => ({
      ...curr,
      [key]: Number.isFinite(val) && val >= 0 ? val : 0,
    }));
  };

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save statutory calculation settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <ShieldCheck size={17} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text)]">
                Statutory &amp; Payroll Calculation Parameters
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close statutory settings"
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Pension Scheme Rates */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Pension Scheme Rates (%)
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <RatePairCard
                title="NSSF"
                empValue={draft.nssfEmployeePercent}
                erValue={draft.nssfEmployerPercent}
                disabled={!canEdit || saving}
                onEmpChange={(v) => setNum("nssfEmployeePercent", v)}
                onErChange={(v) => setNum("nssfEmployerPercent", v)}
              />
              <RatePairCard
                title="PSSSF"
                empValue={draft.psssfEmployeePercent}
                erValue={draft.psssfEmployerPercent}
                disabled={!canEdit || saving}
                onEmpChange={(v) => setNum("psssfEmployeePercent", v)}
                onErChange={(v) => setNum("psssfEmployerPercent", v)}
              />
              <RatePairCard
                title="ZSSF"
                empValue={draft.zssfEmployeePercent}
                erValue={draft.zssfEmployerPercent}
                disabled={!canEdit || saving}
                onEmpChange={(v) => setNum("zssfEmployeePercent", v)}
                onErChange={(v) => setNum("zssfEmployerPercent", v)}
              />
              <RatePairCard
                title="Other Pension Scheme"
                empValue={draft.otherEmployeePercent}
                erValue={draft.otherEmployerPercent}
                disabled={!canEdit || saving}
                onEmpChange={(v) => setNum("otherEmployeePercent", v)}
                onErChange={(v) => setNum("otherEmployerPercent", v)}
              />
            </div>

            <label className="block space-y-1.5 pt-1">
              <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                Pension Calculation Basis
              </span>
              <select
                disabled={!canEdit || saving}
                value={draft.pensionBasis}
                onChange={(e) =>
                  setDraft((c) => ({
                    ...c,
                    pensionBasis: e.target.value as PensionBasis,
                  }))
                }
                className="form-input"
              >
                <option value="pensionable_earnings">
                  All Pensionable Earnings (Basic + Permanent + Temporary + Pensionable Other)
                </option>
                <option value="basic_salary">
                  Basic Salary Only
                </option>
              </select>
            </label>
          </section>

          {/* Employer Levies & Union */}
          <section className="space-y-3 border-t border-[var(--color-border)] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Employer Levies &amp; Union Dues
            </h3>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <NumField
                label="WCF Employer (%)"
                value={draft.wcfEmployerPercent}
                step={0.1}
                disabled={!canEdit || saving}
                onChange={(v) => setNum("wcfEmployerPercent", v)}
              />
              <NumField
                label="SDL Employer (%)"
                value={draft.sdlEmployerPercent}
                step={0.1}
                disabled={!canEdit || saving}
                onChange={(v) => setNum("sdlEmployerPercent", v)}
              />
              <NumField
                label="Trade Union (% Basic)"
                value={draft.tradeUnionPercent}
                step={0.1}
                disabled={!canEdit || saving}
                onChange={(v) => setNum("tradeUnionPercent", v)}
              />
              <NumField
                label="Trade Union Fixed (TZS)"
                value={draft.tradeUnionFixed}
                step={500}
                disabled={!canEdit || saving}
                onChange={(v) => setNum("tradeUnionFixed", v)}
              />
            </div>
          </section>

          {/* Calculation Toggles */}
          <section className="space-y-3 border-t border-[var(--color-border)] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Tax &amp; Recovery Options
            </h3>

            <label className="flex items-start gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5 text-xs">
              <input
                type="checkbox"
                disabled={!canEdit || saving}
                checked={draft.pfDeductibleFromTax}
                onChange={(e) =>
                  setDraft((c) => ({
                    ...c,
                    pfDeductibleFromTax: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <div>
                <p className="font-medium text-[var(--color-text)]">
                  Deduct Company Provident Fund from PAYE Taxable Income
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  When enabled, employee provident fund contributions reduce chargeable income before PAYE brackets apply.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5 text-xs">
              <input
                type="checkbox"
                disabled={!canEdit || saving}
                checked={draft.includeAdvanceLedger}
                onChange={(e) =>
                  setDraft((c) => ({
                    ...c,
                    includeAdvanceLedger: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <div>
                <p className="font-medium text-[var(--color-text)]">
                  Auto-deduct Scheduled Salary Advance Installments
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  Automatically includes approved/paid salary advances set for Payroll Deduction due in this period, and records repayments when payroll is marked Paid.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5 text-xs">
              <input
                type="checkbox"
                disabled={!canEdit || saving}
                checked={draft.includeLoanLedger ?? true}
                onChange={(e) =>
                  setDraft((c) => ({
                    ...c,
                    includeLoanLedger: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <div>
                <p className="font-medium text-[var(--color-text)]">
                  Auto-deduct Scheduled Employee Loans (In-House, HESLB &amp; 3rd-Party)
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  Automatically calculates fixed or percentage-based loan installments due in this period and records loan repayments when payroll is marked Paid.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5 text-xs">
              <input
                type="checkbox"
                disabled={!canEdit || saving}
                checked={draft.protectNetPay ?? true}
                onChange={(e) =>
                  setDraft((c) => ({
                    ...c,
                    protectNetPay: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <div>
                <p className="font-medium text-[var(--color-text)]">
                  Protect Take-Home Pay (Prevent Negative Net Pay from Loans &amp; Advances)
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  Deduces statutory taxes &amp; pensions first, then allocates Government Loans (HESLB), Other Loans, and Advances up to available net pay — carrying any shortfall forward automatically.
                </p>
              </div>
            </label>
          </section>

          {error && (
            <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-border)] px-6 py-4">
          {canEdit ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => setDraft(DEFAULT_STATUTORY_SETTINGS)}
              className="text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            >
              Restore TZ Defaults
            </button>
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <Button variant="secondary" disabled={saving} onClick={onClose}>
              {canEdit ? "Cancel" : "Close"}
            </Button>
            {canEdit && (
              <Button disabled={saving} onClick={handleSave}>
                {saving && <Loader2 size={14} className="animate-spin" />}
                Save Parameters
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RatePairCard({
  title,
  empValue,
  erValue,
  disabled,
  onEmpChange,
  onErChange,
}: {
  title: string;
  empValue: number;
  erValue: number;
  disabled: boolean;
  onEmpChange: (val: string) => void;
  onErChange: (val: string) => void;
}) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
      <p className="mb-3 text-xs font-semibold text-[var(--color-text)]">
        {title}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <NumField
          label="Employee %"
          value={empValue}
          step={0.5}
          disabled={disabled}
          onChange={onEmpChange}
        />
        <NumField
          label="Employer %"
          value={erValue}
          step={0.5}
          disabled={disabled}
          onChange={onErChange}
        />
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  step,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  disabled: boolean;
  onChange: (val: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
        {label}
      </span>
      <input
        type="number"
        min={0}
        step={step}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="form-input tabular-nums"
      />
    </label>
  );
}
