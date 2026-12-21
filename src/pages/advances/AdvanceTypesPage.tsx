import {
  Check,
  Edit3,
  MoreHorizontal,
  Plus,
  Settings2,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { useAdvances } from "../../hooks/useAdvances";
import type {
  AdvanceMaxAmountMode,
  AdvanceType,
  RepaymentMethod,
} from "../../types/advanceTypes";

const formatLimit = (type: AdvanceType) => {
  if (type.maxAmount === undefined || type.maxAmount <= 0) return "No limit";
  const mode: AdvanceMaxAmountMode =
    type.maxAmountMode ??
    (type.maxAmount <= 1 ? "percent_salary" : "fixed_amount");
  if (mode === "percent_salary") {
    const pct = type.maxAmount <= 1 ? type.maxAmount * 100 : type.maxAmount;
    return `${Math.round(pct * 100) / 100}% of salary`;
  }
  return `TZS ${Math.round(type.maxAmount).toLocaleString()}`;
};

const formatInstallments = (value?: number) => {
  if (!value) return "No limit";
  return `${value} installment${value === 1 ? "" : "s"}`;
};

export function AdvanceTypesPage() {
  const {
    advanceTypes,
    advanceTypesLoading,
    advanceTypesError,
    createAdvanceType,
    updateAdvanceType,
    deleteAdvanceType,
    toggleAdvanceType,
  } = useAdvances();

  const [showForm, setShowForm] = useState(false);
  const [editingType, setEditingType] = useState<AdvanceType | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [repaymentMethod, setRepaymentMethod] =
    useState<RepaymentMethod>("Payroll Deduction");
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [maxAmountMode, setMaxAmountMode] =
    useState<AdvanceMaxAmountMode>("fixed_amount");
  const [maxAmount, setMaxAmount] = useState("");
  const [maxInstallments, setMaxInstallments] = useState("");

  const resetForm = () => {
    setName("");
    setCode("");
    setDescription("");
    setRepaymentMethod("Payroll Deduction");
    setRequiresApproval(true);
    setMaxAmountMode("fixed_amount");
    setMaxAmount("");
    setMaxInstallments("");
    setFormError("");
    setEditingType(null);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (type: AdvanceType) => {
    const inferredMode: AdvanceMaxAmountMode =
      type.maxAmountMode ??
      (type.maxAmount !== undefined && type.maxAmount > 0 && type.maxAmount <= 1
        ? "percent_salary"
        : "fixed_amount");

    setEditingType(type);
    setName(type.name);
    setCode(type.code);
    setDescription(type.description);
    setRepaymentMethod(type.repaymentMethod);
    setRequiresApproval(type.requiresApproval);
    setMaxAmountMode(inferredMode);

    if (type.maxAmount !== undefined && type.maxAmount > 0) {
      const displayVal =
        inferredMode === "percent_salary" && type.maxAmount <= 1
          ? Math.round(type.maxAmount * 10000) / 100
          : type.maxAmount;
      setMaxAmount(String(displayVal));
    } else {
      setMaxAmount("");
    }

    setMaxInstallments(
      type.maxInstallments !== undefined ? String(type.maxInstallments) : "",
    );

    setFormError("");
    setOpenMenu(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    resetForm();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim() || !code.trim() || saving) return;

    const amountLimit = maxAmount.trim() ? Number(maxAmount) : undefined;
    const installments = maxInstallments.trim()
      ? Math.max(1, Math.round(Number(maxInstallments)))
      : undefined;

    if (amountLimit !== undefined && (!Number.isFinite(amountLimit) || amountLimit <= 0)) {
      setFormError("Max limit must be a positive number.");
      return;
    }

    if (maxAmountMode === "percent_salary" && amountLimit !== undefined && amountLimit > 100) {
      setFormError("Salary percentage cap cannot exceed 100%.");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        description: description.trim(),
        repaymentMethod,
        requiresApproval,
        maxAmount: amountLimit,
        maxAmountMode,
        maxInstallments: installments,
        active: editingType ? editingType.active : true,
      };

      if (editingType) {
        await updateAdvanceType(editingType.id, payload);
      } else {
        await createAdvanceType(payload);
      }
      closeForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save advance type.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (id: string) => {
    setOpenMenu(null);
    await toggleAdvanceType(id);
  };

  const handleDeleteType = async (id: string) => {
    setOpenMenu(null);
    await deleteAdvanceType(id);
  };

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text)]">
      <div className="mx-auto max-w-[1600px] space-y-6 p-6 lg:p-8">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
              <Settings2 size={16} />
              <span>Settings / Payroll / Advance Types</span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight">
              Advance Types
            </h1>

            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Configure company advance policies persisted to Supabase and
              enforced during advance registration.
            </p>
          </div>

          <Button
            onClick={openCreate}
            className="flex items-center justify-center gap-2"
          >
            <Plus size={17} />
            Add Advance Type
          </Button>
        </div>

        {advanceTypesError && (
          <div className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
            {advanceTypesError}
          </div>
        )}

        {/* Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard
            label="Total Types"
            value={advanceTypes.length}
            icon={<Settings2 size={18} />}
          />

          <SummaryCard
            label="Active Types"
            value={advanceTypes.filter((type) => type.active).length}
            icon={<Check size={18} />}
          />

          <SummaryCard
            label="Approval Required"
            value={advanceTypes.filter((type) => type.requiresApproval).length}
            icon={<Check size={18} />}
          />

          <SummaryCard
            label="Payroll Deduction"
            value={
              advanceTypes.filter(
                (type) =>
                  type.repaymentMethod === "Payroll Deduction" ||
                  type.repaymentMethod === "Both",
              ).length
            }
            icon={<Settings2 size={18} />}
          />
        </div>

        {/* Table */}
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--color-border)] px-5 py-4">
            <h2 className="font-semibold">Configured Advance Types</h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Only active advance types appear in the Register Advance workflow.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-hover)]">
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Advance Type
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Code
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Repayment
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Limit
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Installments
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Approval
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Status
                  </th>
                  <th className="w-16 px-5 py-3" />
                </tr>
              </thead>

              <tbody>
                {advanceTypesLoading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-12 text-center text-sm text-[var(--color-text-muted)]"
                    >
                      Loading advance types...
                    </td>
                  </tr>
                ) : (
                  advanceTypes.map((type) => (
                    <tr
                      key={type.id}
                      className="border-b border-[var(--color-border)] transition-colors last:border-b-0 hover:bg-[var(--color-surface-hover)]"
                    >
                      <td className="px-5 py-4">
                        <div className="font-medium">{type.name}</div>
                        <div className="mt-1 max-w-xs truncate text-xs text-[var(--color-text-muted)]">
                          {type.description}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-2 py-1 font-mono text-xs text-[var(--color-text-secondary)]">
                          {type.code}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm text-[var(--color-text-secondary)]">
                        {type.repaymentMethod}
                      </td>

                      <td className="px-5 py-4 text-sm">{formatLimit(type)}</td>

                      <td className="px-5 py-4 text-sm text-[var(--color-text-secondary)]">
                        {formatInstallments(type.maxInstallments)}
                      </td>

                      <td className="px-5 py-4">
                        {type.requiresApproval ? (
                          <span className="inline-flex items-center gap-1.5 text-sm text-[var(--color-success)]">
                            <Check size={15} />
                            Required
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)]">
                            <X size={15} />
                            Not required
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge active={type.active} />
                      </td>

                      <td className="relative px-5 py-4">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenu((current) =>
                              current === type.id ? null : type.id,
                            )
                          }
                          className="rounded-lg p-2 text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                          aria-label={`Actions for ${type.name}`}
                        >
                          <MoreHorizontal size={18} />
                        </button>

                        {openMenu === type.id && (
                          <div className="absolute right-5 top-12 z-30 w-44 overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] p-1 shadow-xl">
                            <MenuButton
                              icon={<Edit3 size={15} />}
                              label="Edit"
                              onClick={() => openEdit(type)}
                            />

                            <MenuButton
                              icon={
                                type.active ? (
                                  <ToggleLeft size={15} />
                                ) : (
                                  <ToggleRight size={15} />
                                )
                              }
                              label={type.active ? "Deactivate" : "Activate"}
                              onClick={() => void handleToggleStatus(type.id)}
                            />

                            <MenuButton
                              danger
                              icon={<Trash2 size={15} />}
                              label="Delete"
                              onClick={() => void handleDeleteType(type.id)}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!advanceTypesLoading && advanceTypes.length === 0 && (
            <div className="px-6 py-16 text-center">
              <Settings2
                className="mx-auto text-[var(--color-text-muted)]"
                size={30}
              />

              <h3 className="mt-3 font-medium">No advance types</h3>

              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                Add an advance type to make it available during advance
                creation.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Create / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[var(--color-border)] px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold">
                  {editingType ? "Edit Advance Type" : "Add Advance Type"}
                </h2>

                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                  Configure how this advance type behaves in registration and
                  payroll.
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {formError && (
                <div className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-4 py-2.5 text-xs text-[var(--color-danger)]">
                  {formError}
                </div>
              )}

              <div className="grid gap-5 md:grid-cols-2">
                <Input
                  label="Advance Name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. School Fees Advance"
                  required
                />

                <Input
                  label="Code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  placeholder="e.g. SCHOOL_FEES"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Description
                </label>

                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Describe what this advance is used for"
                  rows={3}
                  className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)]"
                />
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Repayment Method
                  </label>

                  <select
                    value={repaymentMethod}
                    onChange={(event) =>
                      setRepaymentMethod(event.target.value as RepaymentMethod)
                    }
                    className="h-11 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3.5 text-sm outline-none transition focus:border-[var(--color-brand)]"
                  >
                    <option value="Payroll Deduction">Payroll Deduction</option>
                    <option value="Manual">Manual</option>
                    <option value="Both">Both</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Maximum Limit Basis
                  </label>

                  <select
                    value={maxAmountMode}
                    onChange={(event) =>
                      setMaxAmountMode(
                        event.target.value as AdvanceMaxAmountMode,
                      )
                    }
                    className="h-11 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3.5 text-sm outline-none transition focus:border-[var(--color-brand)]"
                  >
                    <option value="fixed_amount">Fixed Amount (TZS)</option>
                    <option value="percent_salary">% of Basic Salary</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <Input
                  label={
                    maxAmountMode === "percent_salary"
                      ? "Max Limit (% of Salary)"
                      : "Max Limit (TZS)"
                  }
                  type="number"
                  min="1"
                  step="any"
                  value={maxAmount}
                  onChange={(event) => setMaxAmount(event.target.value)}
                  placeholder={
                    maxAmountMode === "percent_salary"
                      ? "e.g. 50 (leave empty for no limit)"
                      : "e.g. 500000 (leave empty for no limit)"
                  }
                />

                <Input
                  label="Maximum Installments"
                  type="number"
                  min="1"
                  max="60"
                  value={maxInstallments}
                  onChange={(event) => setMaxInstallments(event.target.value)}
                  placeholder="Leave empty for no limit"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
                <div>
                  <div className="text-sm font-medium">Requires Approval</div>
                  <div className="mt-1 text-xs text-[var(--color-text-muted)]">
                    Require manager sign-off before advance becomes active for
                    payroll deduction.
                  </div>
                </div>

                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(event) =>
                    setRequiresApproval(event.target.checked)
                  }
                  className="h-4 w-4 accent-[var(--color-brand)]"
                />
              </label>

              <div className="flex justify-end gap-3 border-t border-[var(--color-border)] pt-4">
                <Button type="button" variant="ghost" onClick={closeForm}>
                  Cancel
                </Button>

                <Button type="submit" loading={saving}>
                  {editingType ? "Save Changes" : "Create Advance Type"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: ReactNode;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--color-text-muted)]">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
          {icon}
        </div>
      </div>
    </Card>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
        active
          ? "bg-[var(--color-success)]/15 text-[var(--color-success)]"
          : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function MenuButton({
  icon,
  label,
  onClick,
  danger = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition hover:bg-[var(--color-surface-hover)] ${
        danger ? "text-[var(--color-danger)]" : "text-[var(--color-text)]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}