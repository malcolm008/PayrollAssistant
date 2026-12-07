import {
  ArrowUpDown,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import { usePaymentVaribles } from "../../hooks/usePaymentVariables";
import {
  useTerminalBenefits,
  type TerminalBenefit,
} from "../../hooks/useTerminalBenefits";
import {
  OTHER_TEMPORARY_TREATMENTS,
  OTHER_TEMPORARY_TREATMENT_MAP,
  type OtherTemporaryTreatment,
  type PaymentPicklistItem,
  type PaymentVariable,
  type PaymentVariableCategory,
} from "../../types/paymentVariables";

type ModalTab =
  | "picklist"
  | "Permanent"
  | "Temporary"
  | "Other Temporary"
  | "terminal";

interface PaymentVariablesModalProps {
  onClose: () => void;
}

const emptyPicklistForm = {
  name: "",
  description: "",
  active: true,
};

const emptyVariableForm: {
  picklistItemId: string;
  category: PaymentVariableCategory;
  treatment: OtherTemporaryTreatment;
} = {
  picklistItemId: "",
  category: "Permanent",
  treatment: "taxable_no_pension",
};

const emptyTerminalForm = {
  picklistItemId: "",
  description: "",
  active: true,
};

export function PaymentVariablesModal({
  onClose,
}: PaymentVariablesModalProps) {
  const {
    picklist,
    paymentVariables,
    loading,
    error: loadError,
    addPicklistItem,
    updatePicklistItem,
    deletePicklistItem,
    addPaymentVariable,
    updatePaymentVariable,
    deletePaymentVariable,
  } = usePaymentVaribles();

  const {
    benefits,
    loading: benefitsLoading,
    error: benefitsError,
    addBenefit,
    updateBenefit,
    deleteBenefit,
    toggleBenefitStatus,
  } = useTerminalBenefits();

  const [tab, setTab] = useState<ModalTab>("picklist");
  const [search, setSearch] = useState("");
  const [treatmentFilter, setTreatmentFilter] = useState<
    "all" | OtherTemporaryTreatment
  >("all");

  const [showForm, setShowForm] = useState(false);
  const [editingPicklist, setEditingPicklist] =
    useState<PaymentPicklistItem | null>(null);
  const [editingVariable, setEditingVariable] =
    useState<PaymentVariable | null>(null);
  const [editingBenefit, setEditingBenefit] =
    useState<TerminalBenefit | null>(null);

  const [picklistForm, setPicklistForm] = useState(emptyPicklistForm);
  const [variableForm, setVariableForm] = useState(emptyVariableForm);
  const [terminalForm, setTerminalForm] = useState(emptyTerminalForm);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "picklist"; item: PaymentPicklistItem }
    | { kind: "variable"; item: PaymentVariable }
    | { kind: "terminal"; item: TerminalBenefit }
    | null
  >(null);

  const assignedPicklistIds = useMemo(() => {
    const ids = new Set<string>();
    for (const v of paymentVariables) {
      if (v.picklistItemId) ids.add(v.picklistItemId);
    }
    return ids;
  }, [paymentVariables]);

  const terminalPicklistIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of benefits) {
      if (b.picklistItemId) ids.add(b.picklistItemId);
    }
    return ids;
  }, [benefits]);

  const availableVariablePicklist = useMemo(
    () =>
      picklist.filter(
        (item) =>
          (item.active || item.id === editingVariable?.picklistItemId) &&
          (!assignedPicklistIds.has(item.id) ||
            item.id === editingVariable?.picklistItemId),
      ),
    [picklist, assignedPicklistIds, editingVariable],
  );

  const availableTerminalPicklist = useMemo(
    () =>
      picklist.filter(
        (item) =>
          (item.active || item.id === editingBenefit?.picklistItemId) &&
          (!terminalPicklistIds.has(item.id) ||
            item.id === editingBenefit?.picklistItemId),
      ),
    [picklist, terminalPicklistIds, editingBenefit],
  );

  const query = search.trim().toLowerCase();

  const filteredPicklist = useMemo(
    () =>
      picklist.filter(
        (item) =>
          !query ||
          item.name.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query),
      ),
    [picklist, query],
  );

  const filteredVariables = useMemo(
    () =>
      paymentVariables.filter((item) => {
        if (
          tab !== "Permanent" &&
          tab !== "Temporary" &&
          tab !== "Other Temporary"
        ) {
          return false;
        }
        if (item.category !== tab) return false;
        if (
          tab === "Other Temporary" &&
          treatmentFilter !== "all" &&
          item.treatment !== treatmentFilter
        ) {
          return false;
        }
        return !query || item.name.toLowerCase().includes(query);
      }),
    [paymentVariables, tab, treatmentFilter, query],
  );

  const filteredBenefits = useMemo(
    () =>
      benefits.filter(
        (item) =>
          !query ||
          item.name.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query),
      ),
    [benefits, query],
  );

  const closeForm = () => {
    setShowForm(false);
    setEditingPicklist(null);
    setEditingVariable(null);
    setEditingBenefit(null);
    setPicklistForm(emptyPicklistForm);
    setVariableForm(emptyVariableForm);
    setTerminalForm(emptyTerminalForm);
    setError("");
  };

  const switchTab = (next: ModalTab) => {
    setTab(next);
    setSearch("");
    setListError("");
    closeForm();
  };

  const openCreateForm = () => {
    setError("");
    setEditingPicklist(null);
    setEditingVariable(null);
    setEditingBenefit(null);

    if (tab === "picklist") {
      setPicklistForm(emptyPicklistForm);
    } else if (tab === "terminal") {
      const firstId = availableTerminalPicklist[0]?.id ?? "";
      setTerminalForm({
        picklistItemId: firstId,
        description:
          availableTerminalPicklist.find((i) => i.id === firstId)?.description ??
          "",
        active: true,
      });
    } else {
      setVariableForm({
        picklistItemId: availableVariablePicklist[0]?.id ?? "",
        category: tab,
        treatment: "taxable_no_pension",
      });
    }
    setShowForm(true);
  };

  const openEditPicklist = (item: PaymentPicklistItem) => {
    setEditingPicklist(item);
    setPicklistForm({
      name: item.name,
      description: item.description,
      active: item.active,
    });
    setError("");
    setShowForm(true);
  };

  const openEditVariable = (item: PaymentVariable) => {
    setEditingVariable(item);
    setVariableForm({
      picklistItemId: item.picklistItemId ?? "",
      category: item.category,
      treatment: item.treatment ?? "taxable_no_pension",
    });
    setError("");
    setShowForm(true);
  };

  const openEditBenefit = (item: TerminalBenefit) => {
    setEditingBenefit(item);
    setTerminalForm({
      picklistItemId: item.picklistItemId ?? "",
      description: item.description,
      active: item.active,
    });
    setError("");
    setShowForm(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);

    try {
      if (tab === "picklist") {
        if (editingPicklist) {
          await updatePicklistItem(editingPicklist.id, picklistForm);
        } else {
          await addPicklistItem(picklistForm);
        }
      } else if (tab === "terminal") {
        const picked = picklist.find(
          (i) => i.id === terminalForm.picklistItemId,
        );
        const name = picked?.name ?? editingBenefit?.name ?? "";
        if (!name) {
          throw new Error("Select a payment item from the picklist.");
        }

        if (editingBenefit) {
          await updateBenefit(editingBenefit.id, {
            picklistItemId: picked?.id ?? editingBenefit.picklistItemId,
            name,
            description: terminalForm.description,
            active: terminalForm.active,
          });
        } else {
          await addBenefit({
            picklistItemId: picked?.id ?? null,
            name,
            description: terminalForm.description,
            active: terminalForm.active,
          });
        }
      } else {
        const picked = picklist.find(
          (i) => i.id === variableForm.picklistItemId,
        );
        const name = picked?.name ?? editingVariable?.name ?? "";
        if (!name) {
          throw new Error("Select a payment item from the picklist.");
        }

        const payload = {
          picklistItemId: picked?.id ?? editingVariable?.picklistItemId ?? null,
          name,
          category: variableForm.category,
          treatment:
            variableForm.category === "Other Temporary"
              ? variableForm.treatment
              : null,
        };

        if (editingVariable) {
          await updatePaymentVariable(editingVariable.id, payload);
        } else {
          await addPaymentVariable(payload);
        }
      }

      closeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setListError("");

    try {
      if (deleteTarget.kind === "picklist") {
        await deletePicklistItem(deleteTarget.item.id);
      } else if (deleteTarget.kind === "terminal") {
        await deleteBenefit(deleteTarget.item.id);
      } else {
        await deletePaymentVariable(deleteTarget.item.id);
      }
      setDeleteTarget(null);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to delete item.",
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleBenefit = async (id: string) => {
    setListError("");
    try {
      await toggleBenefitStatus(id);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to update status.",
      );
    }
  };

  const countByCategory = (cat: PaymentVariableCategory) =>
    paymentVariables.filter((item) => item.category === cat).length;

  const tabs: { id: ModalTab; label: string; count: number }[] = [
    { id: "picklist", label: "Picklist", count: picklist.length },
    { id: "Permanent", label: "Permanent", count: countByCategory("Permanent") },
    { id: "Temporary", label: "Temporary", count: countByCategory("Temporary") },
    {
      id: "Other Temporary",
      label: "Other Temporary",
      count: countByCategory("Other Temporary"),
    },
    { id: "terminal", label: "Terminal Benefits", count: benefits.length },
  ];

  const isLoading = loading || (tab === "terminal" && benefitsLoading);
  const currentLoadError = loadError || (tab === "terminal" ? benefitsError : "");

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <Wallet size={20} />
            </div>

            <div>
              <h2 className="text-base font-semibold text-[var(--color-text)]">
                Payment Variables
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={19} />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          className="flex gap-5 overflow-x-auto border-b border-[var(--color-border)] px-6 pt-3"
        >
          {tabs.map((item) => {
            const active = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(item.id)}
                className={`-mb-px shrink-0 border-b-2 pb-3 text-xs transition-colors sm:text-sm ${
                  active
                    ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                    : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                }`}
              >
                {item.label}
                <span className="ml-1.5 text-xs font-normal tabular-nums text-[var(--color-text-muted)]">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {isLoading ? (
            <div className="py-16 text-center text-sm text-[var(--color-text-secondary)]">
              Loading payment variables…
            </div>
          ) : currentLoadError ? (
            <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 p-4 text-center text-xs text-[var(--color-danger)]">
              {currentLoadError}
            </div>
          ) : (
            <>
              {listError && (
                <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 p-3 text-xs text-[var(--color-danger)]">
                  {listError}
                </div>
              )}

              {/* Toolbar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={
                        tab === "picklist"
                          ? "Search picklist items…"
                          : "Search items…"
                      }
                      className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] py-2.5 pl-9 pr-3 text-sm text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)]"
                    />
                  </div>

                  {tab === "Other Temporary" && (
                    <select
                      value={treatmentFilter}
                      onChange={(e) =>
                        setTreatmentFilter(
                          e.target.value as "all" | OtherTemporaryTreatment,
                        )
                      }
                      className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                    >
                      <option value="all">All tax &amp; pension rules</option>
                      {OTHER_TEMPORARY_TREATMENTS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={openCreateForm}
                  className="flex items-center justify-center gap-2 rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-xs font-semibold text-black transition hover:opacity-90 sm:text-sm"
                >
                  <Plus size={16} />
                  {tab === "picklist"
                    ? "Add to Picklist"
                    : "Define from Picklist"}
                </button>
              </div>

              {/* Add / Edit Form */}
              {showForm && (
                <form
                  onSubmit={handleSubmit}
                  className="space-y-4 rounded-xl border border-[var(--color-brand)]/30 bg-[var(--color-surface-raised)] p-4"
                >
                  {tab === "picklist" && (
                    <>
                      <h3 className="text-sm font-semibold text-[var(--color-text)]">
                        {editingPicklist
                          ? "Update Picklist Item"
                          : "New Picklist Item"}
                      </h3>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                            Payment Item Name
                          </label>
                          <input
                            autoFocus
                            required
                            value={picklistForm.name}
                            onChange={(e) =>
                              setPicklistForm((c) => ({
                                ...c,
                                name: e.target.value,
                              }))
                            }
                            placeholder="e.g. Housing Allowance"
                            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                            Description
                          </label>
                          <input
                            value={picklistForm.description}
                            onChange={(e) =>
                              setPicklistForm((c) => ({
                                ...c,
                                description: e.target.value,
                              }))
                            }
                            placeholder="Optional notes"
                            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                          />
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--color-text-secondary)]">
                        <input
                          type="checkbox"
                          checked={picklistForm.active}
                          onChange={(e) =>
                            setPicklistForm((c) => ({
                              ...c,
                              active: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[var(--color-brand)]"
                        />
                        Active in picklist
                      </label>
                    </>
                  )}

                  {(tab === "Permanent" ||
                    tab === "Temporary" ||
                    tab === "Other Temporary") && (
                    <>
                      <h3 className="text-sm font-semibold text-[var(--color-text)]">
                        {editingVariable
                          ? `Update ${editingVariable.name}`
                          : `Define ${tab} Payment Variable`}
                      </h3>

                      {availableVariablePicklist.length === 0 &&
                      !editingVariable ? (
                        <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] p-4 text-xs text-[var(--color-text-secondary)]">
                          All active picklist items are already assigned, or no
                          picklist items exist yet.{" "}
                          <button
                            type="button"
                            onClick={() => switchTab("picklist")}
                            className="font-semibold text-[var(--color-brand)] hover:underline"
                          >
                            Add items to the Picklist first
                          </button>
                          .
                        </div>
                      ) : (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                              Picklist Item
                            </label>
                            <select
                              value={variableForm.picklistItemId}
                              onChange={(e) =>
                                setVariableForm((c) => ({
                                  ...c,
                                  picklistItemId: e.target.value,
                                }))
                              }
                              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                            >
                              {availableVariablePicklist.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                              Category
                            </label>
                            <select
                              value={variableForm.category}
                              onChange={(e) =>
                                setVariableForm((c) => ({
                                  ...c,
                                  category: e.target
                                    .value as PaymentVariableCategory,
                                }))
                              }
                              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                            >
                              <option value="Permanent">Permanent</option>
                              <option value="Temporary">Temporary</option>
                              <option value="Other Temporary">
                                Other Temporary
                              </option>
                            </select>
                          </div>

                          {variableForm.category === "Other Temporary" && (
                            <div className="sm:col-span-2">
                              <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                                Tax &amp; Pension Treatment
                              </label>
                              <div className="grid gap-2.5 sm:grid-cols-3">
                                {OTHER_TEMPORARY_TREATMENTS.map((option) => {
                                  const selected =
                                    variableForm.treatment === option.id;
                                  return (
                                    <button
                                      key={option.id}
                                      type="button"
                                      onClick={() =>
                                        setVariableForm((c) => ({
                                          ...c,
                                          treatment: option.id,
                                        }))
                                      }
                                      className={`rounded-lg border p-3 text-left transition-colors ${
                                        selected
                                          ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]"
                                          : "border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]"
                                      }`}
                                    >
                                      <p className="text-xs font-semibold text-[var(--color-text)]">
                                        {option.label}
                                      </p>
                                      <p className="mt-1 text-[11px] leading-4 text-[var(--color-text-muted)]">
                                        {option.description}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {tab === "terminal" && (
                    <>
                      <h3 className="text-sm font-semibold text-[var(--color-text)]">
                        {editingBenefit
                          ? `Update ${editingBenefit.name}`
                          : "Define Terminal Benefit from Picklist"}
                      </h3>

                      {availableTerminalPicklist.length === 0 &&
                      !editingBenefit ? (
                        <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] p-4 text-xs text-[var(--color-text-secondary)]">
                          No available picklist items to assign.{" "}
                          <button
                            type="button"
                            onClick={() => switchTab("picklist")}
                            className="font-semibold text-[var(--color-brand)] hover:underline"
                          >
                            Add items to the Picklist first
                          </button>
                          .
                        </div>
                      ) : (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                              Picklist Item
                            </label>
                            <select
                              value={terminalForm.picklistItemId}
                              onChange={(e) => {
                                const id = e.target.value;
                                const picked = picklist.find(
                                  (i) => i.id === id,
                                );
                                setTerminalForm((c) => ({
                                  ...c,
                                  picklistItemId: id,
                                  description:
                                    c.description || picked?.description || "",
                                }));
                              }}
                              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                            >
                              {availableTerminalPicklist.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
                              Description
                            </label>
                            <input
                              value={terminalForm.description}
                              onChange={(e) =>
                                setTerminalForm((c) => ({
                                  ...c,
                                  description: e.target.value,
                                }))
                              }
                              placeholder="Optional description"
                              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                            />
                          </div>

                          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--color-text-secondary)] sm:col-span-2">
                            <input
                              type="checkbox"
                              checked={terminalForm.active}
                              onChange={(e) =>
                                setTerminalForm((c) => ({
                                  ...c,
                                  active: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 accent-[var(--color-brand)]"
                            />
                            Active (available when processing terminations)
                          </label>
                        </div>
                      )}
                    </>
                  )}

                  {error && (
                    <p className="text-xs text-[var(--color-danger)]">{error}</p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={closeForm}
                      className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-[var(--color-brand)] px-4 py-2 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
                    >
                      {saving
                        ? "Saving…"
                        : editingPicklist || editingVariable || editingBenefit
                          ? "Save Changes"
                          : "Save"}
                    </button>
                  </div>
                </form>
              )}

              {/* Table: Picklist */}
              {tab === "picklist" && (
                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[var(--color-surface-raised)]">
                        <tr className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                          <th className="px-4 py-3 font-semibold">
                            Payment Item
                          </th>
                          <th className="px-4 py-3 font-semibold">
                            Assigned Definitions
                          </th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 text-right font-semibold">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {filteredPicklist.map((item) => {
                          const assignedVar = paymentVariables.find(
                            (v) => v.picklistItemId === item.id,
                          );
                          const isTerminal = benefits.some(
                            (b) => b.picklistItemId === item.id,
                          );

                          return (
                            <tr
                              key={item.id}
                              className="transition hover:bg-[var(--color-surface-hover)]"
                            >
                              <td className="px-4 py-3">
                                <p className="text-sm font-medium text-[var(--color-text)]">
                                  {item.name}
                                </p>
                                {item.description && (
                                  <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                                    {item.description}
                                  </p>
                                )}
                              </td>

                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-1.5">
                                  {assignedVar && (
                                    <span className="rounded-md bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                                      {assignedVar.category}
                                      {assignedVar.treatment
                                        ? ` · ${OTHER_TEMPORARY_TREATMENT_MAP[assignedVar.treatment].shortLabel}`
                                        : ""}
                                    </span>
                                  )}
                                  {isTerminal && (
                                    <span className="rounded-md bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-400">
                                      Terminal Benefit
                                    </span>
                                  )}
                                  {!assignedVar && !isTerminal && (
                                    <span className="text-xs text-[var(--color-text-muted)]">
                                      Unassigned
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    item.active
                                      ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                                      : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
                                  }`}
                                >
                                  {item.active ? "Active" : "Inactive"}
                                </span>
                              </td>

                              <td className="px-4 py-3">
                                <div className="flex justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditPicklist(item)}
                                    title="Edit item"
                                    className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-brand)]"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "picklist",
                                        item,
                                      })
                                    }
                                    title="Delete item"
                                    className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-red-500/10 hover:text-red-400"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {filteredPicklist.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-4 py-12 text-center">
                              <ListChecks
                                size={22}
                                className="mx-auto mb-2 text-[var(--color-text-muted)]"
                              />
                              <p className="text-sm text-[var(--color-text-secondary)]">
                                No picklist items found.
                              </p>
                              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                                Add general payment items here, then assign them
                                to Permanent, Temporary, Other Temporary, or
                                Terminal Benefits.
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Table: Permanent / Temporary / Other Temporary */}
              {(tab === "Permanent" ||
                tab === "Temporary" ||
                tab === "Other Temporary") && (
                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[var(--color-surface-raised)]">
                        <tr className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                          <th className="px-4 py-3 font-semibold">No.</th>
                          <th className="px-4 py-3 font-semibold">
                            Payment Variable
                          </th>
                          {tab === "Other Temporary" && (
                            <th className="px-4 py-3 font-semibold">
                              Tax &amp; Pension Rule
                            </th>
                          )}
                          <th className="px-4 py-3 text-right font-semibold">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {filteredVariables.map((item, idx) => (
                          <tr
                            key={item.id}
                            className="transition hover:bg-[var(--color-surface-hover)]"
                          >
                            <td className="px-4 py-3 text-xs tabular-nums text-[var(--color-text-muted)]">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3 text-sm font-medium text-[var(--color-text)]">
                              {item.name}
                            </td>
                            {tab === "Other Temporary" && (
                              <td className="px-4 py-3">
                                {item.treatment ? (
                                  <span className="rounded-md bg-[var(--color-brand-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--color-brand)]">
                                    {
                                      OTHER_TEMPORARY_TREATMENT_MAP[
                                        item.treatment
                                      ].label
                                    }
                                  </span>
                                ) : (
                                  "—"
                                )}
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditVariable(item)}
                                  title="Edit classification"
                                  className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-brand)]"
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: "variable",
                                      item,
                                    })
                                  }
                                  title="Remove from category"
                                  className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-red-500/10 hover:text-red-400"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}

                        {filteredVariables.length === 0 && (
                          <tr>
                            <td
                              colSpan={tab === "Other Temporary" ? 4 : 3}
                              className="px-4 py-12 text-center"
                            >
                              <ArrowUpDown
                                size={22}
                                className="mx-auto mb-2 text-[var(--color-text-muted)]"
                              />
                              <p className="text-sm text-[var(--color-text-secondary)]">
                                No {tab.toLowerCase()} payment variables defined.
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Table: Terminal Benefits */}
              {tab === "terminal" && (
                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[var(--color-surface-raised)]">
                        <tr className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                          <th className="px-4 py-3 font-semibold">
                            Terminal Benefit
                          </th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 text-right font-semibold">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {filteredBenefits.map((benefit) => (
                          <tr
                            key={benefit.id}
                            className="transition hover:bg-[var(--color-surface-hover)]"
                          >
                            <td className="px-4 py-3">
                              <p className="text-sm font-medium text-[var(--color-text)]">
                                {benefit.name}
                              </p>
                              {benefit.description && (
                                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                                  {benefit.description}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => handleToggleBenefit(benefit.id)}
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  benefit.active
                                    ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                                    : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
                                }`}
                              >
                                {benefit.active ? "Active" : "Inactive"}
                              </button>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditBenefit(benefit)}
                                  title="Edit benefit"
                                  className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-brand)]"
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: "terminal",
                                      item: benefit,
                                    })
                                  }
                                  title="Delete benefit"
                                  className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-red-500/10 hover:text-red-400"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}

                        {filteredBenefits.length === 0 && (
                          <tr>
                            <td colSpan={3} className="px-4 py-12 text-center">
                              <ArrowUpDown
                                size={22}
                                className="mx-auto mb-2 text-[var(--color-text-muted)]"
                              />
                              <p className="text-sm text-[var(--color-text-secondary)]">
                                No terminal benefits defined yet.
                              </p>
                              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                                Define terminal benefits from your Payment
                                Variables picklist.
                              </p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Summary Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <SummaryCard
                  label="Picklist Items"
                  value={picklist.length}
                />
                <SummaryCard
                  label="Permanent"
                  value={countByCategory("Permanent")}
                />
                <SummaryCard
                  label="Temporary / Other"
                  value={
                    countByCategory("Temporary") +
                    countByCategory("Other Temporary")
                  }
                />
                <SummaryCard
                  label="Terminal Benefits"
                  value={benefits.length}
                />
              </div>
            </>
          )}
        </div>

        {/* Delete Confirmation */}
        {deleteTarget && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-5 shadow-2xl">
              <h3 className="text-sm font-semibold text-[var(--color-text)]">
                {deleteTarget.kind === "picklist"
                  ? "Delete Picklist Item?"
                  : deleteTarget.kind === "terminal"
                    ? "Remove Terminal Benefit?"
                    : "Remove Payment Variable?"}
              </h3>

              <p className="mt-2 text-xs leading-5 text-[var(--color-text-secondary)]">
                Are you sure you want to remove{" "}
                <span className="font-semibold text-[var(--color-text)]">
                  {deleteTarget.item.name}
                </span>
                ?
                {deleteTarget.kind === "picklist" &&
                  " Any payment variable category assignments linked to this picklist item will also be removed."}
              </p>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-text-secondary)]"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="rounded-lg bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
                >
                  {deleting ? "Removing…" : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5">
      <p className="text-[11px] text-[var(--color-text-muted)]">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text)]">
        {value}
      </p>
    </div>
  );
}