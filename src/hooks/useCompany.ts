import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import {
  fetchMyCompany,
  updateCompany as updateCompanySvc,
  fetchDepartments,
  addDepartment as addDepartmentSvc,
  updateDepartment as updateDepartmentSvc,
  deleteDepartment as deleteDepartmentSvc,
  fetchJobTitles,
  addJobTitle as addJobTitleSvc,
  updateJobTitle as updateJobTitleSvc,
  deleteJobTitle as deleteJobTitleSvc,
  fetchEmploymentTypes,
  addEmploymentType as addEmploymentTypeSvc,
  updateEmploymentType as updateEmploymentTypeSvc,
  deleteEmploymentType as deleteEmploymentTypeSvc,
  type CompanyRow,
  type LookupRow,
  type CompanyPatch,
} from "../services/company";

// Re-export types so the modal can import from one place
export type { CompanyRow, LookupRow, CompanyPatch };

// ── Hook return type ─────────────────────────────────────────

export interface UseCompanyResult {
  company: CompanyRow | null;
  departments: LookupRow[];
  jobTitles: LookupRow[];
  employmentTypes: LookupRow[];
  loading: boolean;
  error: string;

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
}

// ── Helpers ──────────────────────────────────────────────────

/** Sort LookupRows alphabetically by name after mutating local state. */
const byName = (a: LookupRow, b: LookupRow) => a.name.localeCompare(b.name);

// ── Hook ─────────────────────────────────────────────────────

export function useCompany(): UseCompanyResult {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [company, setCompany] = useState<CompanyRow | null>(null);
  const [departments, setDepartments] = useState<LookupRow[]>([]);
  const [jobTitles, setJobTitles] = useState<LookupRow[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<LookupRow[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  // Load all company data once we have a companyId
  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const [co, depts, jobs, types] = await Promise.all([
          fetchMyCompany(companyId!),
          fetchDepartments(companyId!),
          fetchJobTitles(companyId!),
          fetchEmploymentTypes(companyId!),
        ]);

        if (!cancelled) {
          setCompany(co);
          setDepartments(depts);
          setJobTitles(jobs);
          setEmploymentTypes(types);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load company data.");
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [companyId]);

  // ── Company info ─────────────────────────────────────────

  const updateCompany = useCallback(async (patch: CompanyPatch) => {
    if (!company) throw new Error("Company not loaded.");
    await updateCompanySvc(company.id, patch);
    // Optimistic: update local state immediately after DB write succeeds
    setCompany((prev) => prev ? { ...prev, ...patch } : prev);
  }, [company]);

  // ── Departments ──────────────────────────────────────────

  const addDepartment = useCallback(async (name: string) => {
    if (!companyId) return;
    const row = await addDepartmentSvc(companyId, name);
    setDepartments((prev) => [...prev, row].sort(byName));
  }, [companyId]);

  const renameDepartment = useCallback(async (id: string, name: string) => {
    await updateDepartmentSvc(id, name);
    setDepartments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, name } : d)).sort(byName)
    );
  }, []);

  const deleteDepartment = useCallback(async (id: string) => {
    await deleteDepartmentSvc(id);
    setDepartments((prev) => prev.filter((d) => d.id !== id));
  }, []);

  // ── Job Titles ───────────────────────────────────────────

  const addJobTitle = useCallback(async (name: string) => {
    if (!companyId) return;
    const row = await addJobTitleSvc(companyId, name);
    setJobTitles((prev) => [...prev, row].sort(byName));
  }, [companyId]);

  const renameJobTitle = useCallback(async (id: string, name: string) => {
    await updateJobTitleSvc(id, name);
    setJobTitles((prev) =>
      prev.map((j) => (j.id === id ? { ...j, name } : j)).sort(byName)
    );
  }, []);

  const deleteJobTitle = useCallback(async (id: string) => {
    await deleteJobTitleSvc(id);
    setJobTitles((prev) => prev.filter((j) => j.id !== id));
  }, []);

  // ── Employment Types ─────────────────────────────────────

  const addEmploymentType = useCallback(async (name: string) => {
    if (!companyId) return;
    const row = await addEmploymentTypeSvc(companyId, name);
    setEmploymentTypes((prev) => [...prev, row].sort(byName));
  }, [companyId]);

  const renameEmploymentType = useCallback(async (id: string, name: string) => {
    await updateEmploymentTypeSvc(id, name);
    setEmploymentTypes((prev) =>
      prev.map((e) => (e.id === id ? { ...e, name } : e)).sort(byName)
    );
  }, []);

  const deleteEmploymentType = useCallback(async (id: string) => {
    await deleteEmploymentTypeSvc(id);
    setEmploymentTypes((prev) => prev.filter((e) => e.id !== id));
  }, []);

  return {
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
  };
}