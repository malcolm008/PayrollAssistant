import { useState } from "react";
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
import {
    useTerminalBenefits,
    type TerminalBenefit,
    type TerminalBenefitInput,
} from "../../hooks/useTerminalBenefits";

const emptyForm: TerminalBenefitInput = {
    name: "",
    description: "",
    active: true,
};

interface TerminalBenefitsModalProps {
    onClose: () => void;
}

export function TerminalBenefitsModal({ onClose }: TerminalBenefitsModalProps) {
    const {
        benefits,
        addBenefit,
        updateBenefit,
        deleteBenefit,
        toggleBenefitStatus,
    } = useTerminalBenefits();

    const [editing, setEditing] = useState<TerminalBenefit | "new" | null>(null);
    const [form, setForm] = useState<TerminalBenefitInput>(emptyForm);
    const [error, setError] = useState("");

    const editingItem = typeof editing === "object" ? editing : null;

    const activeCount = benefits.filter((benefit) => benefit.active).length;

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

    const openEdit = (benefit: TerminalBenefit) => {
        setForm({
        name: benefit.name,
        description: benefit.description,
        active: benefit.active,
        });
        setError("");
        setEditing(benefit);
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        try {
        if (editingItem) {
            updateBenefit(editingItem.id, form);
        } else {
            addBenefit(form);
        }

        closeForm();
        } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
        }
    };

    return (
        <ModalShell title="Terminal benefits" onClose={onClose} maxWidth="max-w-2xl">
        {editing === null ? (
            <div>
            <div className="flex justify-end">
                <Button onClick={openCreate}>
                <Plus size={16} />
                Add benefit
                </Button>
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
                    className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3"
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
                    </div>

                    <ActiveT
                        active={benefit.active}
                        onToggle={() => toggleBenefitStatus(benefit.id)}
                    />

                    <RowActions
                        name={benefit.name}
                        onEdit={() => openEdit(benefit)}
                        onDelete={() => deleteBenefit(benefit.id)}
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
            <h3 className="text-base font-semibold text-[var(--color-text)]">
                {editingItem ? "Edit terminal benefit" : "New terminal benefit"}
            </h3>

            <Field label="Name" required>
                <Input
                autoFocus
                required
                value={form.name}
                onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder="Payment in lieu of notice"
                />
            </Field>

            <Field label="Description">
                <textarea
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
                onChange={(active) => setForm((current) => ({ ...current, active }))}
                hint="Inactive benefits can't be chosen when processing a termination."
            />

            <FormError message={error} />

            <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-5">
                <Button type="button" variant="ghost" onClick={closeForm}>
                Cancel
                </Button>

                <Button type="submit">
                {editingItem ? "Save changes" : "Add benefit"}
                </Button>
            </div>
            </form>
        )}
        </ModalShell>
    );
}
