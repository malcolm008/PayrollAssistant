import { useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import {
  ActiveCheckbox,
  Field,
  FormError,
  ModalShell,
  RowActions,
} from "../ui/RecordModal";
import { usePaymentMethods } from "../../hooks/usePaymentMethod";
import type { PaymentMethod, PaymentMethodType } from "../../types/paymentMethod";

interface PaymentMethodForm {
  name: string;
  type: PaymentMethodType;
  active: boolean;
}

const emptyForm: PaymentMethodForm = {
  name: "",
  type: "bank",
  active: true,
};

const TYPE_OPTIONS: { value: PaymentMethodType; label: string }[] = [
  { value: "bank", label: "Bank Transfer" },
  { value: "cash", label: "Cash" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

const toCode = (name: string) =>
  name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 20);

interface PaymentMethodsModalProps {
  onClose: () => void;
}

export function PaymentMethodsModal({ onClose }: PaymentMethodsModalProps) {
  const {
    paymentMethods,
    loading,
    error: loadError,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    togglePaymentMethod,
  } = usePaymentMethods();

  // null shows the list, "new" and a record show the form.
  const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null);
  const [form, setForm] = useState<PaymentMethodForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");

  const editingItem = typeof editing === "object" ? editing : null;

  const activeCount = paymentMethods.filter((method) => method.active).length;

  const closeForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setError("");
  };

  const openCreate = () => {
    setForm(emptyForm);
    setError("");
    setEditing("new");
  };

  const openEdit = (method: PaymentMethod) => {
    setForm({
      name: method.name,
      type: method.type,
      active: method.active,
    });
    setError("");
    setEditing(method);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const name = form.name.trim();
    if (!name) {
      setError("Enter a name.");
      return;
    }

    const duplicate = paymentMethods.some(
      (method) =>
        method.name.toLowerCase() === name.toLowerCase() &&
        method.id !== editingItem?.id,
    );

    if (duplicate) {
      setError(`"${name}" already exists.`);
      return;
    }

    setSaving(true);
    setError("");

    try {
      if (editingItem) {
        await updatePaymentMethod(editingItem.id, {
          name,
          type: form.type,
          active: form.active,
        });
      } else {
        await addPaymentMethod({
          code: toCode(name),
          name,
          type: form.type,
          description: "",
          active: form.active,
        });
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
      await togglePaymentMethod(id);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleDelete = async (id: string) => {
    setListError("");
    try {
      await deletePaymentMethod(id);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to delete payment method.");
    }
  };

  return (
    <ModalShell title="Payment methods" onClose={onClose} maxWidth="max-w-xl">
      {loading ? (
        <div className="py-16 text-center text-sm text-[var(--color-text-secondary)]">
          Loading…
        </div>
      ) : loadError ? (
        <div className="py-16 text-center">
          <FormError message={loadError} />
        </div>
      ) : editing === null ? (
        <div>
          <div className="flex justify-end">
            <Button onClick={openCreate}>
              <Plus size={16} />
              Add method
            </Button>
          </div>

          {listError && (
            <div className="mt-4">
              <FormError message={listError} />
            </div>
          )}

          {paymentMethods.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm font-medium text-[var(--color-text)]">
                No payment methods yet
              </p>

              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                Add the ways employees are paid, for example "Bank transfer".
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--color-border)]">
              {paymentMethods.map((method) => (
                <li
                  key={method.id}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3"
                >
                  <span
                    className={`min-w-0 flex-1 basis-40 truncate text-sm font-medium ${
                      method.active
                        ? "text-[var(--color-text)]"
                        : "text-[var(--color-text-muted)]"
                    }`}
                  >
                    {method.name}
                  </span>

                  <ActiveCheckbox
                    checked={method.active}
                    onChange={() => handleToggle(method.id)}
                  />

                  <RowActions
                    name={method.name}
                    onEdit={() => openEdit(method)}
                    onDelete={() => handleDelete(method.id)}
                  />
                </li>
              ))}
            </ul>
          )}

          {paymentMethods.length > 0 && (
            <p className="mt-5 text-xs text-[var(--color-text-muted)]">
              {paymentMethods.length}{" "}
              {paymentMethods.length === 1 ? "method" : "methods"},{" "}
              {activeCount} active.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <h3 className="text-base font-semibold text-[var(--color-text)]">
            {editingItem ? "Edit payment method" : "New payment method"}
          </h3>

          <Field label="Name" required>
            <Input
              autoFocus
              required
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="Bank transfer"
            />
          </Field>

          <Field label="Type">
            <select
              value={form.type}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  type: event.target.value as PaymentMethodType,
                }))
              }
              className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </Field>

          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  active: event.target.checked,
                }))
              }
              className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
            />

            <span>
              <span className="block text-sm font-medium text-[var(--color-text)]">
                Active
              </span>

              <span className="block text-xs text-[var(--color-text-muted)]">
                Inactive methods won't be offered when choosing how to pay.
              </span>
            </span>
          </label>

          <FormError message={error} />

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-5">
            <Button type="button" variant="ghost" onClick={closeForm} disabled={saving}>
              Cancel
            </Button>

            <Button type="submit" loading={saving}>
              {editingItem ? "Save changes" : "Add method"}
            </Button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
