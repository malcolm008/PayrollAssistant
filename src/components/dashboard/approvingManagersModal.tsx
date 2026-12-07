import {
  AlertCircle,
  Check,
  Loader2,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ROLES } from "../../data/roles";
import { useAuth } from "../../hooks/useAuth";
import {
  fetchApprovingManagers,
  upsertApprovingManager,
} from "../../services/approvingManagers";
import { fetchCompanyUsers, type CompanyUser } from "../../services/users";
import {
  APPROVAL_TASKS,
  APPROVAL_TASK_MAP,
  type ApprovalTaskType,
  type ApprovingManagerRecord,
} from "../../types/approvingManager";
import { ModalShell, fieldInputClass } from "../ui/ModalShell";

type ViewMode = "by_task" | "by_user";

interface ApprovingManagersModalProps {
  currentUserId?: string;
  onClose: () => void;
}

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function ApprovingManagersModal({
  currentUserId,
  onClose,
}: ApprovingManagersModalProps) {
  const { user, refreshApprovalTasks } = useAuth();
  const companyId = user?.companyId ?? "";

  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [assignments, setAssignments] = useState<ApprovingManagerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [viewMode, setViewMode] = useState<ViewMode>("by_task");
  const [selectedTask, setSelectedTask] = useState<ApprovalTaskType>("leave");
  const [search, setSearch] = useState("");
  const [onlyAuthorized, setOnlyAuthorized] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!companyId) {
        setLoadError("No active company selected.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError(null);

      try {
        const [usersRes, managersData] = await Promise.all([
          fetchCompanyUsers(),
          fetchApprovingManagers(companyId),
        ]);

        if (cancelled) return;

        if (usersRes.error || !usersRes.data) {
          setLoadError(usersRes.error ?? "Failed to load company users.");
        } else {
          setUsers(usersRes.data);
          setAssignments(managersData);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load approving managers.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, refreshKey]);

  const assignmentMap = useMemo(() => {
    const map = new Map<string, ApprovingManagerRecord>();
    for (const row of assignments) {
      map.set(`${row.userId}:${row.taskType}`, row);
    }
    return map;
  }, [assignments]);

  const getAssignment = useCallback(
    (userId: string, taskType: ApprovalTaskType) =>
      assignmentMap.get(`${userId}:${taskType}`),
    [assignmentMap],
  );

  const visibleUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const hasAnyActiveAssignment = APPROVAL_TASKS.some(
        (task) => getAssignment(u.id, task.id)?.active,
      );
      if (u.status !== "Active" && !hasAnyActiveAssignment) return false;

      if (onlyAuthorized && viewMode === "by_task") {
        if (!getAssignment(u.id, selectedTask)?.active) return false;
      }

      if (!q) return true;
      const roleLabel = ROLES[u.role]?.label.toLowerCase() ?? "";
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [users, search, onlyAuthorized, viewMode, selectedTask, getAssignment]);

  const activeCountByTask = useMemo(() => {
    const counts: Record<ApprovalTaskType, number> = {
      leave: 0,
      advance: 0,
      loan: 0,
      payroll: 0,
      increment: 0,
      termination: 0,
    };
    const activeUserIds = new Set(
      users.filter((u) => u.status === "Active").map((u) => u.id),
    );
    for (const row of assignments) {
      if (row.active && activeUserIds.has(row.userId)) {
        counts[row.taskType] += 1;
      }
    }
    return counts;
  }, [assignments, users]);

  const handleToggle = async (
    targetUser: CompanyUser,
    taskType: ApprovalTaskType,
  ) => {
    if (!companyId) return;
    const key = `${targetUser.id}:${taskType}`;
    if (busyKey === key) return;

    const existing = assignmentMap.get(key);
    const nextActive = !(existing?.active ?? false);

    setBusyKey(key);
    setActionError(null);

    try {
      const saved = await upsertApprovingManager(companyId, {
        userId: targetUser.id,
        taskType,
        active: nextActive,
        notes: existing?.notes ?? "",
        assignedBy: currentUserId,
      });

      setAssignments((current) => {
        const filtered = current.filter(
          (row) => !(row.userId === targetUser.id && row.taskType === taskType),
        );
        return [...filtered, saved];
      });

      if (targetUser.id === currentUserId) {
        await refreshApprovalTasks();
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to update approving manager.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveNote = async (
    targetUser: CompanyUser,
    taskType: ApprovalTaskType,
  ) => {
    if (!companyId) return;
    const key = `${targetUser.id}:${taskType}`;
    const existing = assignmentMap.get(key);

    setBusyKey(key);
    setActionError(null);

    try {
      const saved = await upsertApprovingManager(companyId, {
        userId: targetUser.id,
        taskType,
        active: existing?.active ?? true,
        notes: noteDraft,
        assignedBy: currentUserId,
      });

      setAssignments((current) => {
        const filtered = current.filter(
          (row) => !(row.userId === targetUser.id && row.taskType === taskType),
        );
        return [...filtered, saved];
      });
      setEditingNoteKey(null);
      setNoteDraft("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to save note.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const currentTaskMeta = APPROVAL_TASK_MAP[selectedTask];

  return (
    <ModalShell
      title="Approving Managers"
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2
            size={24}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      )}

      {!loading && loadError && (
        <div className="space-y-4 py-10 text-center">
          <AlertCircle
            size={24}
            className="mx-auto text-[var(--color-danger)]"
          />
          <p className="text-sm text-[var(--color-text)]">{loadError}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)]"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="space-y-5">
          {/* Header summary & view switcher */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--color-text-secondary)]">
              Authorize specific users to approve or reject requests across
              company workflows. System Administrators retain approval authority
              by default.
            </p>

            <div className="inline-flex shrink-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-1">
              <button
                type="button"
                onClick={() => setViewMode("by_task")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "by_task"
                    ? "bg-[var(--color-brand)] text-[var(--color-bg)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                }`}
              >
                By Task
              </button>
              <button
                type="button"
                onClick={() => setViewMode("by_user")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "by_user"
                    ? "bg-[var(--color-brand)] text-[var(--color-bg)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                }`}
              >
                By User
              </button>
            </div>
          </div>

          {actionError && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/5 px-4 py-3 text-xs text-[var(--color-danger)]">
              <AlertCircle size={14} className="shrink-0" />
              {actionError}
            </div>
          )}

          {viewMode === "by_task" ? (
            <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
              {/* Left: Approval task categories */}
              <nav
                aria-label="Approval tasks"
                className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
              >
                {APPROVAL_TASKS.map((task) => {
                  const isSelected = task.id === selectedTask;
                  const count = activeCountByTask[task.id];

                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => {
                        setSelectedTask(task.id);
                        setEditingNoteKey(null);
                      }}
                      className={`flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        isSelected
                          ? "border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] text-[var(--color-text)]"
                          : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                      }`}
                    >
                      <span className="text-xs font-medium">{task.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          count > 0
                            ? "bg-[var(--color-brand)]/15 text-[var(--color-brand)]"
                            : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </nav>

              {/* Right: Users for selected task */}
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      size={16}
                      className="text-[var(--color-brand)]"
                    />
                    <h3 className="text-sm font-semibold text-[var(--color-text)]">
                      {currentTaskMeta.label}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {currentTaskMeta.description}
                  </p>
                </div>

                {/* Search & filter */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search users by name, email, or role…"
                      className={`${fieldInputClass} pl-10`}
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={onlyAuthorized}
                      onChange={(e) => setOnlyAuthorized(e.target.checked)}
                      className="h-4 w-4 accent-[var(--color-brand)]"
                    />
                    Authorized only
                  </label>
                </div>

                {/* User list */}
                <div className="max-h-[380px] divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)]">
                  {visibleUsers.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[var(--color-text-muted)]">
                      No matching users found.
                    </div>
                  ) : (
                    visibleUsers.map((companyUser) => {
                      const row = getAssignment(companyUser.id, selectedTask);
                      const isAuthorized = Boolean(row?.active);
                      const key = `${companyUser.id}:${selectedTask}`;
                      const isBusy = busyKey === key;
                      const isEditingNote = editingNoteKey === key;

                      return (
                        <div
                          key={companyUser.id}
                          className="space-y-2.5 px-4 py-3 hover:bg-[var(--color-surface-hover)]/50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[10px] font-bold text-[var(--color-brand)]">
                                {getInitials(companyUser.full_name)}
                              </div>

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="truncate text-sm font-medium text-[var(--color-text)]">
                                    {companyUser.full_name}
                                  </p>
                                  {companyUser.id === currentUserId && (
                                    <span className="text-[10px] text-[var(--color-text-muted)]">
                                      (You)
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${ROLES[companyUser.role].badge}`}
                                  >
                                    {ROLES[companyUser.role].label}
                                  </span>
                                  {companyUser.status !== "Active" && (
                                    <span className="rounded bg-[var(--color-danger)]/10 px-2 py-0.5 text-[10px] text-[var(--color-danger)]">
                                      Inactive
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-xs text-[var(--color-text-muted)]">
                                  {companyUser.email}
                                  {row?.notes ? ` · ${row.notes}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {isAuthorized && !isEditingNote && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteKey(key);
                                    setNoteDraft(row?.notes ?? "");
                                  }}
                                  className="rounded-md px-2 py-1 text-[11px] text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                                >
                                  {row?.notes ? "Edit note" : "Add note"}
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleToggle(companyUser, selectedTask)
                                }
                                className={`inline-flex min-w-[116px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                                  isAuthorized
                                    ? "border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                                    : "border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : isAuthorized ? (
                                  <>
                                    <Check size={13} />
                                    Authorized
                                  </>
                                ) : (
                                  "Authorize"
                                )}
                              </button>
                            </div>
                          </div>

                          {isEditingNote && (
                            <div className="flex items-center gap-2 pl-12">
                              <input
                                value={noteDraft}
                                onChange={(e) => setNoteDraft(e.target.value)}
                                placeholder="Optional scope or note (e.g. Primary branch approver)"
                                className="h-8 flex-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleSaveNote(companyUser, selectedTask)
                                }
                                className="h-8 rounded-md bg-[var(--color-brand)] px-3 text-xs font-semibold text-[var(--color-bg)] hover:opacity-90 disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteKey(null);
                                  setNoteDraft("");
                                }}
                                className="h-8 rounded-md border border-[var(--color-border)] px-2.5 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* By User Matrix */
            <div className="space-y-4">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search users by name, email, or role…"
                  className={`${fieldInputClass} pl-10`}
                />
              </div>

              <div className="max-h-[430px] divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)]">
                {visibleUsers.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--color-text-muted)]">
                    No matching users found.
                  </div>
                ) : (
                  visibleUsers.map((companyUser) => (
                    <div
                      key={companyUser.id}
                      className="space-y-3 px-4 py-4 hover:bg-[var(--color-surface-hover)]/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[10px] font-bold text-[var(--color-brand)]">
                            {getInitials(companyUser.full_name)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[var(--color-text)]">
                                {companyUser.full_name}
                              </span>
                              <span
                                className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${ROLES[companyUser.role].badge}`}
                              >
                                {ROLES[companyUser.role].label}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--color-text-muted)]">
                              {companyUser.email}
                            </p>
                          </div>
                        </div>

                        <span className="flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
                          <UserCheck size={13} />
                          {
                            APPROVAL_TASKS.filter(
                              (t) => getAssignment(companyUser.id, t.id)?.active,
                            ).length
                          }{" "}
                          of {APPROVAL_TASKS.length} tasks
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pl-12">
                        {APPROVAL_TASKS.map((task) => {
                          const isAuthorized = Boolean(
                            getAssignment(companyUser.id, task.id)?.active,
                          );
                          const key = `${companyUser.id}:${task.id}`;
                          const isBusy = busyKey === key;

                          return (
                            <button
                              key={task.id}
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggle(companyUser, task.id)
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                                isAuthorized
                                  ? "border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                                  : "border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]"
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : isAuthorized ? (
                                <Check size={12} />
                              ) : null}
                              {task.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
