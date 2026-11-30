import { supabase } from "../lib/supabase";

// ── Types ────────────────────────────────────────────────────

export interface CompanyRow {
  id: string;
  code: string;
  name: string;
  registration_number: string | null;
  tin_number: string | null;
  wcf_number: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
}

export interface LookupRow {
  id: string;
  company_id: string;
  name: string;
  created_at: string;
}

export type CompanyPatch = Omit<CompanyRow, "id" | "code">;

// ── Company ──────────────────────────────────────────────────

/** Fetch the currently signed-in user's company row. */
export async function fetchMyCompany(companyId: string): Promise<CompanyRow> {
  const { data, error } = await supabase
    .from("companies")
    .select("id, code, name, registration_number, tin_number, wcf_number, phone, email, city, address")
    .eq("id", companyId)
    .single();

  if (error) throw new Error(error.message);
  return data as CompanyRow;
}

/**
 * Update the current user's company.
 * RLS ensures only admins can do this.
 */
export async function updateCompany(id: string, patch: CompanyPatch): Promise<void> {
  const { error } = await supabase
    .from("companies")
    .update({
      name:                patch.name,
      registration_number: patch.registration_number,
      tin_number:          patch.tin_number,
      wcf_number:          patch.wcf_number,
      phone:               patch.phone,
      email:               patch.email,
      city:                patch.city,
      address:             patch.address,
    })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

// ── Departments ──────────────────────────────────────────────

export async function fetchDepartments(companyId: string): Promise<LookupRow[]> {
  const { data, error } = await supabase
    .from("departments")
    .select("id, company_id, name, created_at")
    .eq("company_id", companyId)
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []) as LookupRow[];
}

export async function addDepartment(companyId: string, name: string): Promise<LookupRow> {
  const { data, error } = await supabase
    .from("departments")
    .insert({ company_id: companyId, name: name.trim() })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as LookupRow;
}

export async function updateDepartment(id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from("departments")
    .update({ name: name.trim() })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function deleteDepartment(id: string): Promise<void> {
  const { error } = await supabase
    .from("departments")
    .delete()
    .eq("id", id);

  if (error) throw new Error(error.message);
}

// ── Job Titles ───────────────────────────────────────────────

export async function fetchJobTitles(companyId: string): Promise<LookupRow[]> {
  const { data, error } = await supabase
    .from("job_titles")
    .select("id, company_id, name, created_at")
    .eq("company_id", companyId)
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []) as LookupRow[];
}

export async function addJobTitle(companyId: string, name: string): Promise<LookupRow> {
  const { data, error } = await supabase
    .from("job_titles")
    .insert({ company_id: companyId, name: name.trim() })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as LookupRow;
}

export async function updateJobTitle(id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from("job_titles")
    .update({ name: name.trim() })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function deleteJobTitle(id: string): Promise<void> {
  const { error } = await supabase
    .from("job_titles")
    .delete()
    .eq("id", id);

  if (error) throw new Error(error.message);
}

// ── Employment Types ─────────────────────────────────────────

export async function fetchEmploymentTypes(companyId: string): Promise<LookupRow[]> {
  const { data, error } = await supabase
    .from("employment_types")
    .select("id, company_id, name, created_at")
    .eq("company_id", companyId)
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []) as LookupRow[];
}

export async function addEmploymentType(companyId: string, name: string): Promise<LookupRow> {
  const { data, error } = await supabase
    .from("employment_types")
    .insert({ company_id: companyId, name: name.trim() })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as LookupRow;
}

export async function updateEmploymentType(id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from("employment_types")
    .update({ name: name.trim() })
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function deleteEmploymentType(id: string): Promise<void> {
  const { error } = await supabase
    .from("employment_types")
    .delete()
    .eq("id", id);

  if (error) throw new Error(error.message);
}
