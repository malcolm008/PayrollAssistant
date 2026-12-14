import { CalendarDays, CheckCircle2, FileText, Loader2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "../../hooks/useAuth";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { hasModuleAccess, isSystemAdmin } from "../../lib/permissions";
import {
  fetchPensionReceipts,
  upsertPensionReceipt,
} from "../../services/pensionReceipts";
import {
  emptyForm,
  type PensionReceipt,
  type PensionReceiptFormValues,
  type PensionReceiptsModalProps,
} from "../../types/pension";

function toFormValues(record: PensionReceipt | null): PensionReceiptFormValues {
  if (!record) return emptyForm;
  return {
    nssfReceiptNumber:      record.nssfReceiptNumber,
    nssfReceiptDate:        record.nssfReceiptDate,
    psssfReceiptNumber:     record.psssfReceiptNumber,
    psssfReceiptDate:       record.psssfReceiptDate,
    companyPFReceiptNumber: record.companyPFReceiptNumber,
    companyPFReceiptDate:   record.companyPFReceiptDate,
  };
}

export function PensionReceiptsModal({ onClose }: PensionReceiptsModalProps) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const canEdit = isSystemAdmin(user) || hasModuleAccess(user, "payroll", 3);

  const { periods, activePeriod } = usePayrollPeriod();

  const [selectedPeriodId, setSelectedPeriodId] = useState(
    activePeriod?.id ?? periods[0]?.id ?? "",
  );
  const [receipts, setReceipts] = useState<PensionReceipt[]>([]);
  const [draftsByPeriod, setDraftsByPeriod] = useState<
    Record<string, PensionReceiptFormValues>
  >({});
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchPensionReceipts(companyId);
        if (!cancelled) {
          setReceipts(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load pension receipts.",
          );
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const resolvedPeriod = useMemo(
    () =>
      periods.find((p) => p.id === selectedPeriodId) ??
      activePeriod ??
      periods[0] ??
      null,
    [periods, selectedPeriodId, activePeriod],
  );

  const savedForPeriod = useMemo(
    () =>
      resolvedPeriod
        ? (receipts.find((r) => r.payrollPeriodId === resolvedPeriod.id) ??
          null)
        : null,
    [receipts, resolvedPeriod],
  );

  const form: PensionReceiptFormValues = useMemo(() => {
    if (resolvedPeriod && draftsByPeriod[resolvedPeriod.id]) {
      return draftsByPeriod[resolvedPeriod.id];
    }
    return toFormValues(savedForPeriod);
  }, [resolvedPeriod, draftsByPeriod, savedForPeriod]);

  function updateField(
    field: keyof PensionReceiptFormValues,
    value: string,
  ) {
    if (!resolvedPeriod) return;
    setDraftsByPeriod((current) => {
      const base = current[resolvedPeriod.id] ?? toFormValues(savedForPeriod);
      return {
        ...current,
        [resolvedPeriod.id]: {
          ...base,
          [field]: value,
        },
      };
    });
    setSaved(false);
    setError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || saving || !resolvedPeriod || !companyId) return;

    setSaving(true);
    setError("");
    setSaved(false);

    try {
      const savedRecord = await upsertPensionReceipt({
        companyId,
        payrollPeriodId: resolvedPeriod.id,
        payrollPeriodName: resolvedPeriod.name,
        form,
      });

      setReceipts((current) => [
        savedRecord,
        ...current.filter(
          (r) => r.payrollPeriodId !== savedRecord.payrollPeriodId,
        ),
      ]);

      setDraftsByPeriod((current) => {
        const next = { ...current };
        delete next[resolvedPeriod.id];
        return next;
      });

      setSaved(true);
      window.setTimeout(() => {
        setSaved(false);
      }, 2500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save pension receipts.",
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "h-10 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)] focus:ring-1 focus:ring-[var(--color-brand)] disabled:opacity-60";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] shadow-2xl">
        {/* HEADER */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand-soft)]">
              <FileText size={19} className="text-[var(--color-brand)]" />
            </div>

            <div>
              <h2 className="text-base font-semibold text-[var(--color-text)]">
                Pension Receipts
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pension Receipts"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2
              size={22}
              className="animate-spin text-[var(--color-text-muted)]"
            />
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="space-y-6 p-6">
              {/* PAYROLL PERIOD */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarDays
                      size={16}
                      className="text-[var(--color-brand)]"
                    />
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      Payroll Period
                    </span>
                  </div>

                  {savedForPeriod && (
                    <span className="text-[10px] text-[var(--color-text-muted)]">
                      Last saved{" "}
                      {new Date(savedForPeriod.updatedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>

                <select
                  disabled={saving || periods.length === 0}
                  value={resolvedPeriod?.id ?? ""}
                  onChange={(event) => {
                    setSelectedPeriodId(event.target.value);
                    setSaved(false);
                    setError("");
                  }}
                  className={inputClass}
                >
                  {periods.length === 0 ? (
                    <option value="">No payroll periods configured</option>
                  ) : (
                    periods.map((period) => (
                      <option key={period.id} value={period.id}>
                        {period.name} ({period.status})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* NSSF */}
              <section>
                <div className="mb-4 flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-[var(--color-brand)]" />

                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text)]">
                    NSSF
                  </h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      NSSF Receipt Number
                    </span>

                    <input
                      disabled={!canEdit || saving || !resolvedPeriod}
                      value={form.nssfReceiptNumber}
                      onChange={(event) =>
                        updateField("nssfReceiptNumber", event.target.value)
                      }
                      placeholder="e.g. NSSF-2026-001"
                      className={inputClass}
                    />
                  </label>

                  <label className="space-y-2">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      NSSF Receipt Date
                    </span>

                    <input
                      type="date"
                      disabled={!canEdit || saving || !resolvedPeriod}
                      value={form.nssfReceiptDate}
                      onChange={(event) =>
                        updateField("nssfReceiptDate", event.target.value)
                      }
                      className={inputClass}
                    />
                  </label>
                </div>
              </section>

              {/* PSSSF */}
              <section>
                <div className="mb-4 flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-[var(--color-info)]" />

                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text)]">
                    PSSSF
                  </h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      PSSSF Receipt Number
                    </span>

                    <input
                      disabled={!canEdit || saving || !resolvedPeriod}
                      value={form.psssfReceiptNumber}
                      onChange={(event) =>
                        updateField("psssfReceiptNumber", event.target.value)
                      }
                      placeholder="e.g. PSSSF-2026-001"
                      className={inputClass}
                    />
                  </label>

                  <label className="space-y-2">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      PSSSF Receipt Date
                    </span>

                    <input
                      type="date"
                      disabled={!canEdit || saving || !resolvedPeriod}
                      value={form.psssfReceiptDate}
                      onChange={(event) =>
                        updateField("psssfReceiptDate", event.target.value)
                      }
                      className={inputClass}
                    />
                  </label>
                </div>
              </section>

              {/* COMPANY PF */}
              <section>
                <div className="mb-4 flex items-center gap-2">
                  <span className="h-5 w-1 rounded-full bg-[var(--color-success)]" />

                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text)]">
                    Company PF
                  </h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      Company PF Receipt Number
                    </span>

                    <input
                      disabled={!canEdit || saving || !resolvedPeriod}
                      value={form.companyPFReceiptNumber}
                      onChange={(event) =>
                        updateField(
                          "companyPFReceiptNumber",
                          event.target.value,
                        )
                      }
                      placeholder="e.g. PF-2026-001"
                      className={inputClass}
                    />
                  </label>

                  <label className="space-y-2">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      Company PF Receipt Date
                    </span>

                    <input
                      type="date"
                      disabled={!canEdit || saving || !resolvedPeriod}
                      value={form.companyPFReceiptDate}
                      onChange={(event) =>
                        updateField("companyPFReceiptDate", event.target.value)
                      }
                      className={inputClass}
                    />
                  </label>
                </div>
              </section>

              {error && (
                <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
                  {error}
                </div>
              )}
            </div>

            {/* FOOTER */}
            <div className="flex items-center justify-between border-t border-[var(--color-border)] px-6 py-4">
              <div className="flex items-center gap-2">
                {saved && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-success)]">
                    <CheckCircle2 size={14} />
                    Saved to Supabase
                  </span>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="rounded-xl border border-[var(--color-border)] px-4 py-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                >
                  {canEdit ? "Cancel" : "Close"}
                </button>

                {canEdit && (
                  <button
                    type="submit"
                    disabled={saving || !resolvedPeriod}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brand)] px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
                  >
                    {saving && <Loader2 size={13} className="animate-spin" />}
                    Save Receipts
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
