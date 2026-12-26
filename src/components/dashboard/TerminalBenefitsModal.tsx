import { useMemo, useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import {
  ActiveCheckbox,
  ActiveT,
  Field,
  FormError,
  ModalShell,
  RowActions,
  inputClass,
} from "../ui/RecordModal";
import { usePaymentVaribles } from "../../hooks/usePaymentVariables";
import {
  useTerminalBenefits,
  type TerminalBenefit,
  type TerminalBenefitInput,
} from "../../hooks/useTerminalBenefits";
import type { TerminalBenefitCalculationMethod } from "../../types/termination";

const CALCULATION_METHOD_OPTIONS: {
  value: TerminalBenefitCalculationMethod;
  label: string;
  hint: string;
  valueLabel: string;
}[] = [
  {
    value: "manual",
    label: "Manual Entry",
    hint: "Amount entered or adjusted per termination case (optional default below).",
    valueLabel: "Default Amount (TZS)",
  },
  {
    value: "fixed",
    label: "Fixed Amount",
    hint: "Applies a standard fixed payout amount to each termination.",
    valueLabel: "Fixed Amount (TZS)",
  },
  {
    value: "percent_basic",
    label: "% of Basic Salary",
    hint: "Automatically calculates as a percentage of the employee's Basic Pay.",
    valueLabel: "Percentage (%)",
  },
  {
    value: "days_basic",
    label: "Days of Basic Salary",
    hint: "Calculates based on (Basic Pay / 26 working days) × configured days.",
    valueLabel: "Number of Days",
  },
  {
    value: "years_of_service",
    label: "Per Year of Service",
    hint: "Multiplies configured rate per year by completed years of service.",
    valueLabel: "Amount per Year (TZS)",
  },
];

function formatRuleSummary(benefit: TerminalBenefit): string {
  switch (benefit.calculationMethod) {
    case "fixed":
      return `Fixed ${Number(benefit.defaultValue || 0).toLocaleString()}`;
    case "percent_basic":
      return `${benefit.defaultValue}% of Basic`;
    case "days_basic":
      return `${benefit.defaultValue} days basic`;
    case "years_of_service":
      return `${Number(benefit.defaultValue || 0).toLocaleString()} / yr of service`;
    default:
      return benefit.defaultValue > 0
        ? `Manual (default ${Number(benefit.defaultValue).toLocaleString()})`
        : "Manual";
  }
}

const emptyForm: TerminalBenefitInput = {
  picklistItemId: null,
  name: "",
  description: "",
  calculationMethod: "manual",
  defaultValue: 0,
  taxable: true,
  pensionable: false,
  active: true,
};

interface TerminalBenefitsModalProps {
  onClose: () => void;
}

export function TerminalBenefitsModal({ onClose }: TerminalBenefitsModalProps) {
  const { picklist, addPicklistItem } = usePaymentVaribles();
  const {
    benefits,
    loading,
    error: loadError,
    addBenefit,
    updateBenefit,
    deleteBenefit,
    toggleBenefitStatus,
  } = useTerminalBenefits();

  const [editing, setEditing] = useState<TerminalBenefit | "new" | null>(null);
  const [sourceMode, setSourceMode] = useState<"picklist" | "custom">("picklist");
  const [form, setForm] = useState<TerminalBenefitInput>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");

  const editingItem = typeof editing === "object" ? editing : null;

  const usedPicklistIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of benefits) {
      if (b.picklistItemId) ids.add(b.picklistItemId);
    }
    return ids;
  }, [benefits]);

  const availablePicklist = useMemo(
    () =>
      picklist.filter(
        (item) =>
          (item.active || item.id === editingItem?.picklistItemId) &&
          (!usedPicklistIds.has(item.id) ||
            item.id === editingItem?.picklistItemId),
      ),
    [picklist, usedPicklistIds, editingItem],
  );

  const activeCount = benefits.filter((benefit) => benefit.active).length;
  const methodMeta =
    CALCULATION_METHOD_OPTIONS.find((m) => m.value === form.calculationMethod) ??
    CALCULATION_METHOD_OPTIONS[0];

  const closeForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setError("");
  };

  const openCreate = () => {
    const first = availablePicklist[0] ?? null;
    if (first) {
      setSourceMode("picklist");
      setForm({
        ...emptyForm,
        picklistItemId: first.id,
        name: first.name,
        description: first.description,
      });
    } else {
      setSourceMode("custom");
      setForm(emptyForm);
    }
    setError("");
    setEditing("new");
  };

  const openEdit = (benefit: TerminalBenefit) => {
    const linked = Boolean(benefit.picklistItemId);
    setSourceMode(linked ? "picklist" : "custom");
    setForm({
      picklistItemId: benefit.picklistItemId,
      name: benefit.name,
      description: benefit.description,
      calculationMethod: benefit.calculationMethod,
      defaultValue: benefit.defaultValue,
      taxable: benefit.taxable,
      pensionable: benefit.pensionable,
      active: benefit.active,
    });
    setError("");
    setEditing(benefit);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");

    try {
      let payload = { ...form };

      if (sourceMode === "picklist") {
        const picked = picklist.find((i) => i.id === form.picklistItemId);
        if (!picked) {
          throw new Error("Select a payment item from the picklist.");
        }
        payload = {
          ...payload,
          picklistItemId: picked.id,
          name: picked.name,
        };
      } else if (!editingItem) {
        const existingPicklist = picklist.find(
          (i) => i.name.toLowerCase() === form.name.trim().toLowerCase(),
        );
        const picklistItem =
          existingPicklist ??
          (await addPicklistItem({
            name: form.name,
            description: form.description,
            active: true,
          }));
        payload = {
          ...payload,
          picklistItemId: picklistItem.id,
          name: picklistItem.name,
        };
      }

      if (editingItem) {
        await updateBenefit(editingItem.id, payload);
      } else {
        await addBenefit(payload);
      }

      closeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string) => {
    setListError("");
    try {
      await toggleBenefitStatus(id);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to update benefit status.",
      );
    }
  };

  const handleDelete = async (id: string) => {
    setListError("");
    try {
      await deleteBenefit(id);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to delete terminal benefit.",
      );
    }
  };

  return (
    <ModalShell title="Terminal benefits" onClose={onClose} maxWidth="max-w-2xl">
      {loading ? (
        <div className="py-14 text-center text-sm text-[var(--color-text-secondary)]">
          Loading terminal benefits…
        </div>
      ) : loadError ? (
        <div className="py-10 text-center">
          <FormError message={loadError} />
        </div>
      ) : editing === null ? (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--color-text-muted)]">
              Active benefits here are automatically pulled into Employee Terminations.
            </p>
            <Button onClick={openCreate}>
              <Plus size={16} />
              Add benefit
            </Button>
          </div>

          <div className="mt-3">
            <FormError message={listError} />
          </div>

          {benefits.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm font-medium text-[var(--color-text)]">
                No terminal benefits yet
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--color-border)]">
              {benefits.map((benefit) => (
                <li
                  key={benefit.id}
                  className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <p
                      className={`truncate text-sm font-medium ${
                        benefit.active
                          ? "text-[var(--color-text)]"
                          : "text-[var(--color-text-muted)]"
                      }`}
                    >
                      {benefit.name}
                    </p>

                    {benefit.description && (
                      <p className="truncate text-xs text-[var(--color-text-secondary)]">
                        {benefit.description}
                      </p>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded bg-[var(--color-surface-raised)] px-2 py-0.5 font-medium text-[var(--color-text-secondary)]">
                        {formatRuleSummary(benefit)}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 font-medium ${
                          benefit.taxable
                            ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                            : "bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]"
                        }`}
                      >
                        {benefit.taxable ? "Taxable" : "Non-Taxable"}
                      </span>
                      {benefit.pensionable && (
                        <span className="rounded bg-[var(--color-info)]/15 px-2 py-0.5 font-medium text-[var(--color-info)]">
                          Pensionable
                        </span>
                      )}
                    </div>
                  </div>

                  <ActiveT
                    active={benefit.active}
                    onToggle={() => handleToggle(benefit.id)}
                  />

                  <RowActions
                    name={benefit.name}
                    onEdit={() => openEdit(benefit)}
                    onDelete={() => handleDelete(benefit.id)}
                  />
                </li>
              ))}
            </ul>
          )}

          {benefits.length > 0 && (
            <p className="mt-5 text-xs text-[var(--color-text-muted)]">
              {benefits.length} {benefits.length === 1 ? "benefit" : "benefits"},{" "}
              {activeCount} active.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-[var(--color-text)]">
              {editingItem ? "Edit terminal benefit" : "New terminal benefit"}
            </h3>

            {!editingItem && availablePicklist.length > 0 && (
              <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const first = availablePicklist[0];
                    setSourceMode("picklist");
                    if (first) {
                      setForm((c) => ({
                        ...c,
                        picklistItemId: first.id,
                        name: first.name,
                        description: c.description || first.description,
                      }));
                    }
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    sourceMode === "picklist"
                      ? "bg-[var(--color-brand)] text-black"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  From Picklist
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode("custom");
                    setForm((c) => ({ ...c, picklistItemId: null, name: "" }));
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    sourceMode === "custom"
                      ? "bg-[var(--color-brand)] text-black"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  New Item
                </button>
              </div>
            )}
          </div>

          {sourceMode === "picklist" && availablePicklist.length > 0 ? (
            <Field label="Picklist Item" required>
              <select
                disabled={saving}
                value={form.picklistItemId ?? ""}
                onChange={(e) => {
                  const id = e.target.value;
                  const picked = picklist.find((i) => i.id === id);
                  setForm((current) => ({
                    ...current,
                    picklistItemId: id,
                    name: picked?.name ?? "",
                    description: current.description || picked?.description || "",
                  }));
                }}
                className={inputClass}
              >
                {availablePicklist.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field
              label="Name"
              required
              hint={
                !editingItem
                  ? "New items are also added to the Payment Variables picklist."
                  : undefined
              }
            >
              <Input
                autoFocus
                required
                disabled={saving}
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Severance Pay"
              />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Calculation Formula" hint={methodMeta.hint}>
              <select
                disabled={saving}
                value={form.calculationMethod}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    calculationMethod: event.target
                      .value as TerminalBenefitCalculationMethod,
                  }))
                }
                className={inputClass}
              >
                {CALCULATION_METHOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={methodMeta.valueLabel}>
              <Input
                type="number"
                min="0"
                step="0.01"
                disabled={saving}
                value={form.defaultValue}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    defaultValue: Number(event.target.value) || 0,
                  }))
                }
              />
            </Field>
          </div>

          <div className="grid gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs">
              <input
                type="checkbox"
                checked={form.taxable}
                disabled={saving}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    taxable: event.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <span>
                <span className="block font-medium text-[var(--color-text)]">
                  Taxable (PAYE)
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Include this benefit in Taxable Gross during final settlement.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs">
              <input
                type="checkbox"
                checked={form.pensionable}
                disabled={saving}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    pensionable: event.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <span>
                <span className="block font-medium text-[var(--color-text)]">
                  Pensionable
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Include this benefit in the statutory pension calculation base.
                </span>
              </span>
            </label>
          </div>

          <Field label="Description">
            <textarea
              disabled={saving}
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              rows={2}
              className={`${inputClass} h-auto resize-none py-2.5`}
            />
          </Field>

          <ActiveCheckbox
            checked={form.active}
            onChange={(active) =>
              setForm((current) => ({ ...current, active }))
            }
            hint="Inactive benefits won't appear when processing a termination."
          />

          <FormError message={error} />

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-5">
            <Button
              type="button"
              variant="ghost"
              onClick={closeForm}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button type="submit" loading={saving}>
              {editingItem ? "Save changes" : "Add benefit"}
            </Button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
