import { supabase } from "../lib/supabase";
import type { Company, User } from "../types/authTypes";
import type { RoleId } from "../types/systemUser";
import { fetchUserApprovalTasks } from "./approvingManagers";

interface ProfileRow {
  id: string;
  company_id: string;
  full_name: string;
  email: string;
  role: RoleId;
  status: "Active" | "Inactive";
  companies: Company | Company[] | null;
}

export async function fetchCompanies(): Promise<Company[]> {
  const { data, error } = await supabase
    .from("companies")
    .select("id, code, name")
    .order("name");

  if (error) throw error;
  return data ?? [];
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) throw error;
}

export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) throw error;
}

export async function fetchUserProfile(
  userId: string,
): Promise<{ user: User; company: Company } | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, company_id, full_name, email, role, status, companies(id, code, name)")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (error) throw error;
  if (!data) return null;

  const company = Array.isArray(data.companies)
    ? data.companies[0]
    : data.companies;

  if (!company) return null;

  const approvingTasks = await fetchUserApprovalTasks(data.id, data.company_id);

  return {
    user: {
      id: data.id,
      companyId: data.company_id,
      name: data.full_name,
      email: data.email,
      role: data.role,
      status: data.status,
      approvingTasks,
    },
    company,
  };
}
