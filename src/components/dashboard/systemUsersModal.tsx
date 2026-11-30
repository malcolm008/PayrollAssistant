import {
    AlertCircle,
    ArrowLeft,
    ChevronDown,
    Eye,
    EyeOff,
    Loader2,
    Mail,
    Pencil,
    Power,
    Search,
    UserPlus,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
    Field,
    ModalShell,
    fieldInputClass,
    fieldSelectClass,
} from "../../components/ui/ModalShell";
import type { RoleId, ModuleId, AccessLevel } from "../../types/systemUser";
import { MODULES, LEVELS } from "../../types/systemUser";
import { accessFor, ROLES, ROLE_IDS } from "../../data/roles";
import {
    fetchCompanyUsers,
    callManageUser,
    type CompanyUser,
} from "../../services/users";

// ── Helpers ───────────────────────────────────────────────────────────────────

const getInitials = (name: string) =>
    name
        .split(" ")
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

// ── Small UI pieces ───────────────────────────────────────────────────────────

const StatusBadge = ({ status }: { status: CompanyUser["status"] }) => (
    <span
        className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium ${
            status === "Active"
                ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                : "border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)]"
        }`}
    >
        {status}
    </span>
);

const RoleBadge = ({ role }: { role: RoleId }) => (
    <span className={`inline-flex px-2.5 py-1 text-[10px] font-medium ${ROLES[role].badge}`}>
        {ROLES[role].label}
    </span>
);

// ── Form ──────────────────────────────────────────────────────────────────────

interface FormState {
    full_name: string;
    email: string;
    password: string;
    role: RoleId;
    status: CompanyUser["status"];
    access: Record<ModuleId, AccessLevel>;
}

function UserForm({
    users,
    editingUser,
    currentUserId,
    lockedAdmin,
    onCancel,
    onSaved,
}: {
    users: CompanyUser[];
    editingUser: CompanyUser | null;
    currentUserId?: string;
    lockedAdmin: boolean;
    onCancel: () => void;
    onSaved: () => void;      // tells parent to re-fetch
}) {
    const isNew = editingUser === null;

    const [draft, setDraft] = useState<FormState>(() =>
        editingUser
            ? {
                  full_name: editingUser.full_name,
                  email: editingUser.email,
                  password: "",
                  role: editingUser.role,
                  status: editingUser.status,
                  access: accessFor(editingUser.role),
              }
            : {
                  full_name: "",
                  email: "",
                  password: "",
                  role: "auditor",
                  status: "Active",
                  access: accessFor("auditor"),
              },
    );

    const [showPassword, setShowPassword] = useState(false);
    const [saving, setSaving] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);
    const [resetSent, setResetSent] = useState(false);
    const [resetting, setResetting] = useState(false);

    const statusLocked =
        lockedAdmin || editingUser?.id === currentUserId;

    const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
        setDraft((prev) => ({ ...prev, [key]: value }));

    const errors = useMemo(() => {
        const result: Partial<Record<"full_name" | "email" | "password", string>> = {};

        if (!draft.full_name.trim()) result.full_name = "Required";

        if (!draft.email.trim()) {
            result.email = "Required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
            result.email = "Invalid email";
        } else if (
            isNew &&
            users.some(
                (u) => u.email.toLowerCase() === draft.email.trim().toLowerCase(),
            )
        ) {
            result.email = "Email already used in this company";
        }

        if (isNew) {
            if (!draft.password) {
                result.password = "Required";
            } else if (draft.password.length < 8) {
                result.password = "At least 8 characters";
            }
        }

        return result;
    }, [draft, users, isNew]);

    const isCustom = MODULES.some(
        (m) => draft.access[m.id] !== ROLES[draft.role].access[m.id],
    );

    const handleSubmit = async () => {
        setSubmitted(true);
        setServerError(null);
        if (Object.keys(errors).length > 0) return;

        setSaving(true);
        try {
            let result;
            if (isNew) {
                result = await callManageUser({
                    action: "create",
                    full_name: draft.full_name.trim(),
                    email: draft.email.trim(),
                    role: draft.role,
                    password: draft.password,
                });
            } else {
                result = await callManageUser({
                    action: "update",
                    user_id: editingUser!.id,
                    full_name: draft.full_name.trim(),
                    role: draft.role,
                    status: draft.status,
                });
            }

            if (!result.ok) {
                setServerError(result.error ?? "Something went wrong");
            } else {
                onSaved();
            }
        } finally {
            setSaving(false);
        }
    };

    const handleResetPassword = async () => {
        if (!editingUser) return;
        setResetting(true);
        const result = await callManageUser({
            action: "reset_password",
            user_id: editingUser.id,
        });
        setResetting(false);
        if (result.ok) {
            setResetSent(true);
        } else {
            setServerError(result.error ?? "Failed to send reset email");
        }
    };

    const fieldError = (key: keyof typeof errors) =>
        submitted && errors[key] ? (
            <span className="block text-[11px] text-[var(--color-danger)]">
                {errors[key]}
            </span>
        ) : null;

    const invalidClass = (key: keyof typeof errors) =>
        submitted && errors[key] ? "!border-[var(--color-danger)]/60" : "";

    return (
        <div className="space-y-6">
            <button
                type="button"
                onClick={onCancel}
                className="flex items-center gap-2 text-xs text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)]"
            >
                <ArrowLeft size={14} />
                Back to users
            </button>

            {/* Server error banner */}
            {serverError && (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 px-4 py-3 text-xs text-[var(--color-danger)]">
                    <AlertCircle size={14} className="shrink-0" />
                    {serverError}
                </div>
            )}

            {/* Account */}
            <div>
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--color-text-muted)]">
                    Account
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Full Name">
                        <>
                            <input
                                value={draft.full_name}
                                onChange={(e) => set("full_name", e.target.value)}
                                className={`${fieldInputClass} ${invalidClass("full_name")}`}
                                disabled={saving}
                            />
                            {fieldError("full_name")}
                        </>
                    </Field>

                    <Field label="Email">
                        <>
                            <input
                                type="email"
                                value={draft.email}
                                onChange={(e) => set("email", e.target.value)}
                                disabled={!isNew || saving}
                                title={!isNew ? "Email cannot be changed after creation" : undefined}
                                className={`${fieldInputClass} ${invalidClass("email")} disabled:opacity-60`}
                            />
                            {fieldError("email")}
                        </>
                    </Field>

                    {isNew && (
                        <Field label="Initial Password">
                            <>
                                <div className="relative">
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        value={draft.password}
                                        onChange={(e) => set("password", e.target.value)}
                                        autoComplete="new-password"
                                        placeholder="At least 8 characters"
                                        disabled={saving}
                                        className={`${fieldInputClass} pr-10 ${invalidClass("password")}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                                    >
                                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                                {fieldError("password")}
                            </>
                        </Field>
                    )}

                    <Field label="Status">
                        <div className="relative">
                            <select
                                value={draft.status}
                                onChange={(e) =>
                                    set("status", e.target.value as CompanyUser["status"])
                                }
                                disabled={isNew || statusLocked || saving}
                                title={
                                    statusLocked
                                        ? "Can't change status for this account"
                                        : undefined
                                }
                                className={`${fieldSelectClass} disabled:opacity-50`}
                            >
                                <option>Active</option>
                                <option>Inactive</option>
                            </select>
                            <ChevronDown
                                size={14}
                                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                            />
                        </div>
                    </Field>
                </div>
            </div>

            {/* Role + access */}
            <div className="border-t border-[var(--color-border)] pt-5">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--color-text-muted)]">
                    Role
                </p>

                <div className="grid items-end gap-4 sm:grid-cols-2">
                    <Field label="Assigned Role">
                        <div className="relative">
                            <select
                                value={draft.role}
                                onChange={(e) => {
                                    const role = e.target.value as RoleId;
                                    setDraft((prev) => ({
                                        ...prev,
                                        role,
                                        access: accessFor(role),
                                    }));
                                }}
                                disabled={lockedAdmin || saving}
                                title={
                                    lockedAdmin
                                        ? "Last active administrator — assign another first"
                                        : undefined
                                }
                                className={`${fieldSelectClass} disabled:opacity-50`}
                            >
                                {ROLE_IDS.map((id) => (
                                    <option key={id} value={id}>
                                        {ROLES[id].label}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown
                                size={14}
                                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                            />
                        </div>
                    </Field>

                    <p className="pb-2.5 text-xs text-[var(--color-text-secondary)]">
                        {ROLES[draft.role].summary}
                    </p>
                </div>

                <div className="mt-5 rounded-xl border border-[var(--color-border)]">
                    <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                                Module Access
                            </span>
                            {isCustom && (
                                <span className="rounded-full bg-[var(--color-warning)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--color-warning)]">
                                    Custom
                                </span>
                            )}
                        </div>
                        {isCustom && (
                            <button
                                type="button"
                                onClick={() => set("access", accessFor(draft.role))}
                                className="text-xs font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-brand)]"
                            >
                                Reset to role
                            </button>
                        )}
                    </div>

                    <div className="divide-y divide-[var(--color-border)]">
                        {MODULES.map((mod) => (
                            <div
                                key={mod.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                            >
                                <span className="text-xs font-medium text-[var(--color-text)]">
                                    {mod.label}
                                </span>
                                <div
                                    role="group"
                                    aria-label={`${mod.label} access`}
                                    className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-0.5"
                                >
                                    {LEVELS.map((level) => {
                                        const active = draft.access[mod.id] === level.value;
                                        return (
                                            <button
                                                key={level.value}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() =>
                                                    set("access", {
                                                        ...draft.access,
                                                        [mod.id]: level.value,
                                                    })
                                                }
                                                className={`rounded-md px-3 py-1 text-[11px] font-medium transition-colors ${
                                                    active
                                                        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                                                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                                                }`}
                                            >
                                                {level.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Security — only shown when editing an existing user */}
            {!isNew && (
                <div className="border-t border-[var(--color-border)] pt-5">
                    <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--color-text-muted)]">
                        Security
                    </p>

                    {resetSent ? (
                        <p className="flex items-center gap-2 text-xs text-[var(--color-success)]">
                            <Mail size={14} />
                            Password reset email sent to {editingUser?.email}
                        </p>
                    ) : (
                        <button
                            type="button"
                            onClick={handleResetPassword}
                            disabled={resetting}
                            className="flex items-center gap-2 rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                        >
                            {resetting ? (
                                <Loader2 size={13} className="animate-spin" />
                            ) : (
                                <Mail size={13} />
                            )}
                            Send password reset email
                        </button>
                    )}
                </div>
            )}

            {/* Footer */}
            <div className="flex justify-end gap-3 border-t border-[var(--color-border)] pt-5">
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={saving}
                    className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                >
                    Cancel
                </button>

                <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={saving}
                    className="flex items-center gap-2 rounded-lg bg-[var(--color-brand)] px-4 py-2 text-xs font-semibold text-[var(--color-bg)] transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                    {saving && <Loader2 size={13} className="animate-spin" />}
                    {isNew ? "Create User" : "Save Changes"}
                </button>
            </div>
        </div>
    );
}

// ── User List ─────────────────────────────────────────────────────────────────

function UserList({
    users,
    currentUserId,
    getStatusLock,
    togglingId,
    onAdd,
    onEdit,
    onToggleStatus,
}: {
    users: CompanyUser[];
    currentUserId?: string;
    getStatusLock: (user: CompanyUser) => string | null;
    togglingId: string | null;
    onAdd: () => void;
    onEdit: (user: CompanyUser) => void;
    onToggleStatus: (user: CompanyUser) => void;
}) {
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState<"all" | RoleId>("all");

    const filtered = useMemo(() => {
        const q = search.toLowerCase().trim();
        return users.filter((u) => {
            const matchSearch =
                !q ||
                u.full_name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q);
            return matchSearch && (roleFilter === "all" || u.role === roleFilter);
        });
    }, [users, search, roleFilter]);

    const activeCount = users.filter((u) => u.status === "Active").length;

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <div className="relative flex-1">
                    <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search name or email…"
                        className={`${fieldInputClass} pl-10`}
                    />
                </div>

                <div className="relative md:w-48">
                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value as "all" | RoleId)}
                        className={fieldSelectClass}
                    >
                        <option value="all">All roles</option>
                        {ROLE_IDS.map((id) => (
                            <option key={id} value={id}>
                                {ROLES[id].label}
                            </option>
                        ))}
                    </select>
                    <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                </div>

                <button
                    type="button"
                    onClick={onAdd}
                    className="flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand)] px-4 text-xs font-semibold text-[var(--color-bg)] transition-opacity hover:opacity-90"
                >
                    <UserPlus size={15} />
                    Add User
                </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                <div className="min-w-[640px]">
                    <div className="grid grid-cols-[1fr_150px_90px_80px] gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                        <span>User</span>
                        <span>Role</span>
                        <span>Status</span>
                        <span className="text-right">Actions</span>
                    </div>

                    <div className="max-h-[420px] overflow-y-auto">
                        {filtered.map((user) => {
                            const lock = getStatusLock(user);
                            const toggling = togglingId === user.id;

                            return (
                                <div
                                    key={user.id}
                                    className="grid grid-cols-[1fr_150px_90px_80px] items-center gap-3 border-b border-[var(--color-border)] px-4 py-3 last:border-b-0 hover:bg-[var(--color-surface-hover)]"
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[10px] font-bold text-[var(--color-brand)]">
                                            {getInitials(user.full_name)}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-[var(--color-text)]">
                                                {user.full_name}
                                                {user.id === currentUserId && (
                                                    <span className="ml-2 text-[10px] font-normal text-[var(--color-text-muted)]">
                                                        You
                                                    </span>
                                                )}
                                            </p>
                                            <p className="mt-0.5 truncate text-xs text-[var(--color-text-muted)]">
                                                {user.email}
                                            </p>
                                        </div>
                                    </div>

                                    <div>
                                        <RoleBadge role={user.role} />
                                    </div>

                                    <div>
                                        <StatusBadge status={user.status} />
                                    </div>

                                    <div className="flex justify-end gap-1">
                                        <button
                                            type="button"
                                            onClick={() => onEdit(user)}
                                            title="Edit user"
                                            className="rounded-md p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                                        >
                                            <Pencil size={14} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onToggleStatus(user)}
                                            disabled={Boolean(lock) || toggling}
                                            title={
                                                lock ??
                                                (user.status === "Active"
                                                    ? "Deactivate user"
                                                    : "Activate user")
                                            }
                                            className={`rounded-md p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                                                user.status === "Active"
                                                    ? "text-[var(--color-text-muted)] hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)]"
                                                    : "text-[var(--color-text-muted)] hover:bg-[var(--color-success)]/10 hover:text-[var(--color-success)]"
                                            }`}
                                        >
                                            {toggling ? (
                                                <Loader2 size={14} className="animate-spin" />
                                            ) : (
                                                <Power size={14} />
                                            )}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        {filtered.length === 0 && (
                            <div className="p-12 text-center">
                                <Search
                                    size={20}
                                    className="mx-auto text-[var(--color-text-muted)]"
                                />
                                <p className="mt-3 text-sm text-[var(--color-text)]">
                                    No users found
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <p className="text-xs text-[var(--color-text-muted)]">
                {users.length} users · {activeCount} active
            </p>
        </div>
    );
}

// ── Root modal ────────────────────────────────────────────────────────────────

interface SystemUsersModalProps {
    currentUserId?: string;
    onClose: () => void;
}

export function SystemUsersModal({ currentUserId, onClose }: SystemUsersModalProps) {
    const [users, setUsers] = useState<CompanyUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [editing, setEditing] = useState<string | null>(null);   // null = list, "new" = create form, userId = edit form
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    // ── Load / reload ─────────────────────────────────────────────────────────
    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setLoadError(null);
            const { data, error } = await fetchCompanyUsers();
            if (cancelled) return;
            if (error || !data) {
                setLoadError(error ?? "Failed to load users");
            } else {
                setUsers(data);
            }
            setLoading(false);
        }

        load();
        return () => { cancelled = true; };
    }, [refreshKey]);

    // ── Lock helpers ──────────────────────────────────────────────────────────
    const activeAdminCount = users.filter(
        (u) => u.role === "administrator" && u.status === "Active",
    ).length;

    const isLastActiveAdmin = (u: CompanyUser) =>
        u.role === "administrator" && u.status === "Active" && activeAdminCount === 1;

    const getStatusLock = (u: CompanyUser): string | null => {
        if (u.id === currentUserId) return "You can't deactivate yourself";
        if (isLastActiveAdmin(u)) return "Last active administrator";
        return null;
    };

    // ── Toggle status ─────────────────────────────────────────────────────────
    const handleToggleStatus = async (user: CompanyUser) => {
        if (getStatusLock(user)) return;
        setTogglingId(user.id);
        const newStatus = user.status === "Active" ? "Inactive" : "Active";
        const result = await callManageUser({
            action: "update",
            user_id: user.id,
            status: newStatus,
        });
        setTogglingId(null);
        if (result.ok) {
            // Optimistic update: flip locally without full reload
            setUsers((prev) =>
                prev.map((u) => (u.id === user.id ? { ...u, status: newStatus } : u)),
            );
        }
    };

    // ── After create / update: go back to list and reload ────────────────────
    const handleSaved = () => {
        setEditing(null);
        setRefreshKey(k => k + 1);
    };

    const editingUser = editing && editing !== "new"
        ? (users.find((u) => u.id === editing) ?? null)
        : null;

    const lockedAdmin = Boolean(editingUser && isLastActiveAdmin(editingUser));

    return (
        <ModalShell
            title={
                editing === null
                    ? "System Users"
                    : editing === "new"
                    ? "Add User"
                    : "Edit User"
            }
            onClose={onClose}
            maxWidth="max-w-4xl"
        >
            {/* Loading state */}
            {loading && editing === null && (
                <div className="flex items-center justify-center py-20">
                    <Loader2 size={24} className="animate-spin text-[var(--color-text-muted)]" />
                </div>
            )}

            {/* Load error */}
            {!loading && loadError && editing === null && (
                <div className="space-y-4 py-10 text-center">
                    <AlertCircle
                        size={24}
                        className="mx-auto text-[var(--color-danger)]"
                    />
                    <p className="text-sm text-[var(--color-text)]">{loadError}</p>
                    <button
                        type="button"
                        onClick={() => setRefreshKey(k => k + 1)}
                        className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)]"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* User list */}
            {!loading && !loadError && editing === null && (
                <UserList
                    users={users}
                    currentUserId={currentUserId}
                    getStatusLock={getStatusLock}
                    togglingId={togglingId}
                    onAdd={() => setEditing("new")}
                    onEdit={(u) => setEditing(u.id)}
                    onToggleStatus={handleToggleStatus}
                />
            )}

            {/* Create / Edit form */}
            {editing !== null && (
                <UserForm
                    key={editing}
                    users={users}
                    editingUser={editingUser}
                    currentUserId={currentUserId}
                    lockedAdmin={lockedAdmin}
                    onCancel={() => setEditing(null)}
                    onSaved={handleSaved}
                />
            )}
        </ModalShell>
    );
}
