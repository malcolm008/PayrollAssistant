import { useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "../ui/Button";
import { Input } from "../ui/Input";

import { Field, FormError, ModalShell, inputClass } from "../ui/RecordModal";

import { emptyCompany, useCompanies, type Company, type CompanyInput } from "../../hooks/useCompany";

type View = { type: "list" } | { type: "editor"; company: Company | null } | { type: "delete"; company: Company };

type Tab = "general" | "structure" | "types";

type TextField = Exclude<keyof CompanyInput, "departments" | "jobTitles" | "employmentTypes">;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s" }`;

const toInput = (company: Company): CompanyInput => ({
    name: company.name,
    registrationNumber: company.registrationNumber,
    tinNumber: company.tinNumber,
    wcfNumber: company.wcfNumber,
    phone: company.phone,
    email: company.email,
    city: company.city,
    address: company.address,
    departments: [...company.departments],
    jobTitles: [...company.jobTitles],
    employmentTypes: [...company.employmentTypes],
});

interface CompanyConfigurationModalProps {
    onClose: () => void;
}

export function CompanyConfigurationModal({
    onClose,
}: CompanyConfigurationModalProps) {

    const { companies, addCompany, updatedCompany, deleteCompany } = useCompanies();

    const [ view, setView ] = useState<View>({ type: "list" });

    const backToList = () => setView({ type: "list"});

    return (
        <ModalShell title="Company configuration" onClose={onClose}>
        {view.type === "list" && (
            <div>
            <div className="flex justify-end">
                <Button onClick={() => setView({ type: "editor", company: null })}>
                <Plus size={16} />
                Add company
                </Button>
            </div>

            {companies.length === 0 ? (
                <div className="py-14 text-center">
                <p className="text-sm font-medium text-[var(--color-text)]">
                    No companies yet
                </p>

                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    Add the company payroll is run for.
                </p>
                </div>
            ) : (
                <ul className="mt-4 divide-y divide-[var(--color-border)]">
                {companies.map((company) => {
                    const details = [
                    company.city,
                    company.tinNumber && `TIN ${company.tinNumber}`,
                    ]
                    .filter(Boolean)
                    .join(", ");

                    return (
                    <li
                        key={company.id}
                        className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3"
                    >
                        <div className="min-w-0 flex-1 basis-64">
                        <p className="truncate text-sm font-medium text-[var(--color-text)]">
                            {company.name}
                        </p>

                        {details && (
                            <p className="truncate text-xs tabular-nums text-[var(--color-text-secondary)]">
                            {details}
                            </p>
                        )}

                        <p className="text-xs text-[var(--color-text-muted)]">
                            {plural(company.departments.length, "department")},{" "}
                            {plural(company.jobTitles.length, "job title")},{" "}
                            {plural(
                            company.employmentTypes.length,
                            "employment type",
                            )}
                        </p>
                        </div>

                        <span className="flex items-center gap-3 text-xs">
                        <button
                            type="button"
                            onClick={() => setView({ type: "editor", company })}
                            aria-label={`Edit ${company.name}`}
                            className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand)]"
                        >
                            Edit
                        </button>

                        <button
                            type="button"
                            onClick={() => setView({ type: "delete", company })}
                            aria-label={`Delete ${company.name}`}
                            className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-danger)]"
                        >
                            Delete
                        </button>
                        </span>
                    </li>
                    );
                })}
                </ul>
            )}
            </div>
        )}

        {view.type === "editor" && (
            <CompanyEditor
            key={view.company?.id ?? "new"}
            company={view.company}
            onCancel={backToList}
            onSave={(input) => {
                // Throws a readable Error if something is wrong, which the
                // editor shows. Only go back to the list when it worked.
                if (view.company) {
                updatedCompany(view.company.id, input);
                } else {
                addCompany(input);
                }

                backToList();
            }}
            />
        )}

        {view.type === "delete" && (
            <DeleteApproval
            company={view.company}
            onCancel={backToList}
            onApproved={() => {
                deleteCompany(view.company.id);
                backToList();
            }}
            />
        )}
        </ModalShell>
    );
}

function CompanyEditor({
    company,
    onSave,
    onCancel,
}: {
    company: Company | null;
    onSave: (input: CompanyInput) => void;
    onCancel: () => void;
}) {
    const [draft, setDraft] = useState<CompanyInput>(() => company ? toInput(company) : emptyCompany);
    const [tab, setTab] = useState<Tab>("general");
    const [error, setError] = useState("");

    const setText = (field: TextField, value: string) => setDraft((current) => ({...current, [field]: value}));

    const setList = (
        field: "departments" | "jobTitles" | "employmentTypes",
        items: string[],
    ) => setDraft((current) => ({...current, [field]: items }));

    const save = () => {
        setError("");

        try {
            onSave(draft);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong.");

            setTab("general");
        }
    };

    const tabs: { id: Tab; label: string }[] = [
        { id: "general", label: "General" },
        { id: "structure", label: "Departments and job titles" },
        { id: "types", label: "Employment types" }, 
    ];

    return (
        <div>
        <h3 className="text-base font-semibold text-[var(--color-text)]">
            {company ? `Edit ${company.name}` : "New company"}
        </h3>

        <div
            role="tablist"
            className="mt-4 flex flex-wrap gap-x-6 border-b border-[var(--color-border)]"
        >
            {tabs.map((item) => {
            const isActive = item.id === tab;

            return (
                <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setTab(item.id)}
                className={`-mb-px border-b-2 pb-3 text-sm transition-colors ${
                    isActive
                    ? "border-[var(--color-brand)] font-medium text-[var(--color-text)]"
                    : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                }`}
                >
                {item.label}
                </button>
            );
            })}
        </div>

        <div className="mt-6">
            {tab === "general" && (
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                <Field label="Company name" required>
                    <Input
                    autoFocus
                    value={draft.name}
                    onChange={(event) => setText("name", event.target.value)}
                    />
                </Field>
                </div>

                <Field label="Registration number">
                <Input
                    value={draft.registrationNumber}
                    onChange={(event) =>
                    setText("registrationNumber", event.target.value)
                    }
                />
                </Field>

                <Field label="TIN number">
                <Input
                    value={draft.tinNumber}
                    onChange={(event) => setText("tinNumber", event.target.value)}
                />
                </Field>

                <Field label="WCF registration number">
                <Input
                    value={draft.wcfNumber}
                    onChange={(event) => setText("wcfNumber", event.target.value)}
                />
                </Field>

                <Field label="Phone">
                <Input
                    type="tel"
                    value={draft.phone}
                    onChange={(event) => setText("phone", event.target.value)}
                />
                </Field>

                <Field label="Email">
                <Input
                    type="email"
                    value={draft.email}
                    onChange={(event) => setText("email", event.target.value)}
                />
                </Field>

                <Field label="City">
                <Input
                    value={draft.city}
                    onChange={(event) => setText("city", event.target.value)}
                />
                </Field>

                <div className="sm:col-span-2">
                <Field label="Address">
                    <textarea
                    value={draft.address}
                    onChange={(event) => setText("address", event.target.value)}
                    rows={2}
                    className={`${inputClass} h-auto resize-none py-2.5`}
                    />
                </Field>
                </div>
            </div>
            )}

            {tab === "structure" && (
            <div className="grid gap-8 md:grid-cols-2">
                <NameList
                title="Departments"
                placeholder="Finance"
                items={draft.departments}
                onChange={(items) => setList("departments", items)}
                />

                <NameList
                title="Job titles"
                placeholder="Accountant"
                items={draft.jobTitles}
                onChange={(items) => setList("jobTitles", items)}
                />
            </div>
            )}

            {tab === "types" && (
            <div className="max-w-md">
                <NameList
                title="Employment types"
                placeholder="Permanent"
                items={draft.employmentTypes}
                onChange={(items) => setList("employmentTypes", items)}
                />
            </div>
            )}
        </div>

        {error && (
            <div className="mt-5">
            <FormError message={error} />
            </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--color-border)] pt-5">
            <p className="text-xs text-[var(--color-text-muted)]">
            Changes apply when you save.
            </p>

            <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onCancel}>
                Cancel
            </Button>

            <Button type="button" onClick={save}>
                {company ? "Save changes" : "Add company"}
            </Button>
            </div>
        </div>
        </div>
    );
}

function NameList({
    title,
    placeholder,
    items,
    onChange,
}: {
    title: string;
    placeholder: string;
    items: string[],
    onChange: (items: string[]) => void;
}) {
    const [draft, setDraft] = useState("");
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [editValue, setEditValue] = useState("");
    const [error, setError] = useState("");

    const taken = (value: string, ignoreIndex?: number) => items.some((item, index) => index !== ignoreIndex && item.toLowerCase() === value.toLowerCase());

    const add = () => {
        const value = draft.trim();

        if (!value ) return ;

        if (taken(value)) {
            setError(`"${value}" is already in the list.`);
            return;
        }

        onChange([...items, value]);
        setDraft("");
        setError("");
    }

    const startEdit = (index: number) => {
        setEditingIndex(index);
        setEditValue(items[index]);
        setError("");
    };

    const saveEdit = () => {
        if (editingIndex === null) return;

        const value = editValue.trim();
        
        if (!value) { 
            setError("The name can't ne empty.");
            return;
        }

        if (taken(value, editingIndex)) {
            setError(`"${value}" is already in the list.`);
            return;
        }

        onChange(items.map((item, index) => (index === editingIndex ? value : item)));
        setEditingIndex(null);
        setError("");
    };

    const remove = (index: number) => {
        onChange(items.filter((_, i) => i !== index));
        setEditingIndex(null);
        setError("");
    };

    const onEnter = (action: () => void) => (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.preventDefault();
            action();
        }
    };

    return (
        <div>
        <h4 className="text-sm font-semibold text-[var(--color-text)]">
            {title}

            <span className="ml-1.5 text-xs font-normal tabular-nums text-[var(--color-text-muted)]">
            {items.length}
            </span>
        </h4>

        <div className="mt-3 flex gap-2">
            <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onEnter(add)}
            placeholder={placeholder}
            aria-label={`New ${title.toLowerCase()} name`}
            />

            <Button type="button" variant="secondary" onClick={add}>
            Add
            </Button>
        </div>

        {error && (
            <p className="mt-2 text-xs text-[var(--color-danger)]">{error}</p>
        )}

        {items.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-text-muted)]">
            None added yet.
            </p>
        ) : (
            <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {items.map((item, index) => (
                <li key={item} className="flex items-center gap-3 py-2">
                {editingIndex === index ? (
                    <>
                    <Input
                        autoFocus
                        value={editValue}
                        onChange={(event) => setEditValue(event.target.value)}
                        onKeyDown={onEnter(saveEdit)}
                        aria-label={`Rename ${item}`}
                    />

                    <span className="flex shrink-0 items-center gap-3 text-xs">
                        <button
                        type="button"
                        onClick={saveEdit}
                        className="font-medium text-[var(--color-brand)] hover:underline"
                        >
                        Save
                        </button>

                        <button
                        type="button"
                        onClick={() => {
                            setEditingIndex(null);
                            setError("");
                        }}
                        className="text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                        >
                        Cancel
                        </button>
                    </span>
                    </>
                ) : (
                    <>
                    <span className="min-w-0 flex-1 truncate text-sm text-[var(--color-text)]">
                        {item}
                    </span>

                    <span className="flex shrink-0 items-center gap-3 text-xs">
                        <button
                        type="button"
                        onClick={() => startEdit(index)}
                        aria-label={`Rename ${item}`}
                        className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand)]"
                        >
                        Rename
                        </button>

                        <button
                        type="button"
                        onClick={() => remove(index)}
                        aria-label={`Remove ${item}`}
                        className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-danger)]"
                        >
                        Remove
                        </button>
                    </span>
                    </>
                )}
                </li>
            ))}
            </ul>
        )}
        </div>
    )
}

function DeleteApproval({
    company,
    onCancel,
    onApproved,
}: {
    company: Company,
    onCancel: () => void;
    onApproved: () => void;
}) {
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const approve = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!password || busy) return;

        setBusy(true);
        setError("");

        try {
            onApproved();
        } catch {
            setError("Couldn't check yoour password. Try again.");
            setBusy(false);
        }
    };

    return (
        <form onSubmit={approve} className="max-w-md space-y-5">
        <div>
            <h3 className="text-base font-semibold text-[var(--color-text)]">
            Delete {company.name}?
            </h3>

            <p className="mt-2 text-sm leading-6 text-[var(--color-text-secondary)]">
            This also removes its departments, job titles and employment types,
            and can't be undone.
            </p>
        </div>

        <Field label="Your password" hint="Needed to approve deleting a company.">
            <Input
            autoFocus
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            />
        </Field>

        <FormError message={error} />

        <div className="flex gap-2 border-t border-[var(--color-border)] pt-5">
            <Button
            type="submit"
            variant="danger"
            loading={busy}
            disabled={!password}
            >
            Delete company
            </Button>

            <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
            </Button>
        </div>
        </form>
    )
}