import { useState } from "react";

import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Field, FormError, ModalShell, inputClass } from "../ui/RecordModal";
import { useCompany, type CompanyRow, type LookupRow, type CompanyPatch } from "../../hooks/useCompany";

type Tab = "general" | "structure" | "types";

interface CompanyConfigurationModalProps {
  onClose: () => void;
}

export function CompanyConfigurationModal({ onClose }: CompanyConfigurationModalProps) {
  const {
    company,
    departments,
    jobTitles,
    employmentTypes,
    loading,
    error,
    updateCompany,
    addDepartment,
    renameDepartment,
    deleteDepartment,
    addJobTitle,
    renameJobTitle,
    deleteJobTitle,
    addEmploymentType,
    renameEmploymentType,
    deleteEmploymentType,
  } = useCompany();

  return (
    <ModalShell title="Company information" onClose={onClose}>

      {/* ── Loading ───────────────────────────────────────── */}
      {loading && (
        <div className="py-16 text-center text-sm text-[var(--color-text-secondary)]">
          Loading…
        </div>
      )}

      {/* ── Load error ────────────────────────────────────── */}
      {!loading && error && (
        <div className="py-16 text-center">
          <FormError message={error} />
        </div>
      )}

      {/* ── Main editor ───────────────────────────────────── */}
      {!loading && !error && company && (
        <CompanyEditor
          key={company.id}
          company={company}
          departments={departments}
          jobTitles={jobTitles}
          employmentTypes={employmentTypes}
          onClose={onClose}
          updateCompany={updateCompany}
          addDepartment={addDepartment}
          renameDepartment={renameDepartment}
          deleteDepartment={deleteDepartment}
          addJobTitle={addJobTitle}
          renameJobTitle={renameJobTitle}
          deleteJobTitle={deleteJobTitle}
          addEmploymentType={addEmploymentType}
          renameEmploymentType={renameEmploymentType}
          deleteEmploymentType={deleteEmploymentType}
        />
      )}
    </ModalShell>
  );
}

// ── CompanyEditor ────────────────────────────────────────────
// Mounted only once `company` is loaded so `draft` initializes directly
// from props without needing a useEffect + setState sync.

function CompanyEditor({
  company,
  departments,
  jobTitles,
  employmentTypes,
  onClose,
  updateCompany,
  addDepartment,
  renameDepartment,
  deleteDepartment,
  addJobTitle,
  renameJobTitle,
  deleteJobTitle,
  addEmploymentType,
  renameEmploymentType,
  deleteEmploymentType,
}: {
  company: CompanyRow;
  departments: LookupRow[];
  jobTitles: LookupRow[];
  employmentTypes: LookupRow[];
  onClose: () => void;
  updateCompany: (patch: CompanyPatch) => Promise<void>;
  addDepartment: (name: string) => Promise<void>;
  renameDepartment: (id: string, name: string) => Promise<void>;
  deleteDepartment: (id: string) => Promise<void>;
  addJobTitle: (name: string) => Promise<void>;
  renameJobTitle: (id: string, name: string) => Promise<void>;
  deleteJobTitle: (id: string) => Promise<void>;
  addEmploymentType: (name: string) => Promise<void>;
  renameEmploymentType: (id: string, name: string) => Promise<void>;
  deleteEmploymentType: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("general");

  const [draft, setDraft] = useState<CompanyPatch>(() => ({
    name:                company.name,
    registration_number: company.registration_number,
    tin_number:          company.tin_number,
    wcf_number:          company.wcf_number,
    phone:               company.phone,
    email:               company.email,
    city:                company.city,
    address:             company.address,
  }));

  const [saving, setSaving]       = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved]         = useState(false);

  const setText = (field: keyof CompanyPatch, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value || null }));
    setSaved(false);
  };

  const save = async () => {
    const name = (draft.name ?? "").trim();
    if (!name) { setSaveError("Company name is required."); return; }

    setSaving(true);
    setSaveError("");
    setSaved(false);

    try {
      await updateCompany({ ...draft, name });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "general",   label: "General" },
    { id: "structure", label: "Departments & job titles" },
    { id: "types",     label: "Employment types" },
  ];

  return (
    <div>
      {/* Tab bar */}
      <div
        role="tablist"
        className="mt-2 flex flex-wrap gap-x-6 border-b border-[var(--color-border)]"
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

      {/* ── General tab ─────────────────────────────── */}
      {tab === "general" && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Company name" required>
              <Input
                autoFocus
                value={draft.name ?? ""}
                onChange={(e) => setText("name", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Registration number">
            <Input
              value={draft.registration_number ?? ""}
              onChange={(e) => setText("registration_number", e.target.value)}
            />
          </Field>

          <Field label="TIN number">
            <Input
              value={draft.tin_number ?? ""}
              onChange={(e) => setText("tin_number", e.target.value)}
            />
          </Field>

          <Field label="WCF registration number">
            <Input
              value={draft.wcf_number ?? ""}
              onChange={(e) => setText("wcf_number", e.target.value)}
            />
          </Field>

          <Field label="Phone">
            <Input
              type="tel"
              value={draft.phone ?? ""}
              onChange={(e) => setText("phone", e.target.value)}
            />
          </Field>

          <Field label="Email">
            <Input
              type="email"
              value={draft.email ?? ""}
              onChange={(e) => setText("email", e.target.value)}
            />
          </Field>

          <Field label="City">
            <Input
              value={draft.city ?? ""}
              onChange={(e) => setText("city", e.target.value)}
            />
          </Field>

          <div className="sm:col-span-2">
            <Field label="Address">
              <textarea
                value={draft.address ?? ""}
                onChange={(e) => setText("address", e.target.value)}
                rows={2}
                className={`${inputClass} h-auto resize-none py-2.5`}
              />
            </Field>
          </div>
        </div>
      )}

      {/* ── Departments & job titles tab ─────────────── */}
      {tab === "structure" && (
        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <LookupList
            title="Departments"
            placeholder="Finance"
            items={departments}
            onAdd={addDepartment}
            onRename={renameDepartment}
            onDelete={deleteDepartment}
          />
          <LookupList
            title="Job titles"
            placeholder="Accountant"
            items={jobTitles}
            onAdd={addJobTitle}
            onRename={renameJobTitle}
            onDelete={deleteJobTitle}
          />
        </div>
      )}

      {/* ── Employment types tab ─────────────────────── */}
      {tab === "types" && (
        <div className="mt-6 max-w-md">
          <LookupList
            title="Employment types"
            placeholder="Permanent"
            items={employmentTypes}
            onAdd={addEmploymentType}
            onRename={renameEmploymentType}
            onDelete={deleteEmploymentType}
          />
        </div>
      )}

      {/* ── Footer ───────────────────────────────────── */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-border)] pt-5">
        {/* Status message — only relevant on General tab */}
        {tab === "general" && saved && (
          <p className="text-sm font-medium text-[var(--color-brand)]">
            Changes saved.
          </p>
        )}
        {tab === "general" && saveError && (
          <FormError message={saveError} />
        )}
        {tab === "general" && !saved && !saveError && (
          <p className="text-xs text-[var(--color-text-muted)]">
            Changes apply when you save.
          </p>
        )}
        {tab !== "general" && (
          <p className="text-xs text-[var(--color-text-muted)]">
            Changes save immediately.
          </p>
        )}

        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={saving}
          >
            Close
          </Button>

          {/* Save button only relevant on General tab */}
          {tab === "general" && (
            <Button type="button" onClick={save} loading={saving}>
              Save changes
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── LookupList ───────────────────────────────────────────────
// Manages a list of named items backed by Supabase.
// Add / rename / delete each write to the DB immediately.

function LookupList({
  title,
  placeholder,
  items,
  onAdd,
  onRename,
  onDelete,
}: {
  title: string;
  placeholder: string;
  items: LookupRow[];
  onAdd: (name: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [draft, setDraft]         = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [busy, setBusy]           = useState(false);
  const [error, setError]         = useState("");

  const taken = (name: string, excludeId?: string) =>
    items.some(
      (item) =>
        item.id !== excludeId &&
        item.name.toLowerCase() === name.toLowerCase()
    );

  const add = async () => {
    const value = draft.trim();
    if (!value || busy) return;
    if (taken(value)) { setError(`"${value}" is already in the list.`); return; }

    setBusy(true);
    setError("");
    try {
      await onAdd(value);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add.");
    } finally {
      setBusy(false);
    }
  };

  const saveRename = async () => {
    if (!editingId || busy) return;
    const value = editValue.trim();
    if (!value) { setError("Name can't be empty."); return; }
    if (taken(value, editingId)) { setError(`"${value}" is already in the list.`); return; }

    setBusy(true);
    setError("");
    try {
      await onRename(editingId, value);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onDelete(id);
      if (editingId === id) setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove.");
    } finally {
      setBusy(false);
    }
  };

  const onEnter =
    (action: () => void) =>
    (event: React.KeyboardEvent<HTMLInputElement>) => {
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
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onEnter(add)}
          placeholder={placeholder}
          disabled={busy}
          aria-label={`New ${title.toLowerCase()} name`}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={add}
          loading={busy}
          disabled={busy}
        >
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
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2">
              {editingId === item.id ? (
                <>
                  <Input
                    autoFocus
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={onEnter(saveRename)}
                    disabled={busy}
                    aria-label={`Rename ${item.name}`}
                  />
                  <span className="flex shrink-0 items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={saveRename}
                      disabled={busy}
                      className="font-medium text-[var(--color-brand)] hover:underline disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => { setEditingId(null); setError(""); }}
                      disabled={busy}
                      className="text-[var(--color-text-secondary)] hover:text-[var(--color-text)] disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </span>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm text-[var(--color-text)]">
                    {item.name}
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditValue(item.name);
                        setError("");
                      }}
                      disabled={busy}
                      aria-label={`Rename ${item.name}`}
                      className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand)] disabled:opacity-50"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      disabled={busy}
                      aria-label={`Remove ${item.name}`}
                      className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-danger)] disabled:opacity-50"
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
  );
}
