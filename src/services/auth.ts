import { supabase } from "../lib/supabase";
import type { Company, SuperAdminUser, User } from "../types/authTypes";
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

interface SuperAdminRow {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  active: boolean;
  created_at: string;
}

export async function fetchCompanies(): Promise<Company[]> {
  const { data, error } = await supabase
    .from("companies")
    .select("id, code, name")
    .order("name");

  if (error) throw error;
  const companies = (data ?? []) as Company[];

  // Best-effort subscription status check (safe prior to migration 028)
  try {
    const { data: subs } = await supabase
      .from("company_subscriptions")
      .select("company_id, status, end_date");

    if (Array.isArray(subs) && subs.length > 0) {
      const subMap = new Map(
        subs.map((s) => [
          String(s.company_id),
          {
            status: s.status as Company["subscriptionStatus"],
            endDate: String(s.end_date ?? ""),
          },
        ]),
      );

      return companies.map((c) => {
        const sub = subMap.get(c.id);
        return sub
          ? {
              ...c,
              subscriptionStatus: sub.status,
              subscriptionEndDate: sub.endDate,
            }
          : c;
      });
    }
  } catch {
    // Ignore before 028 migration
  }

  return companies;
}

export async function fetchCompanySubscriptionAccess(companyId: string): Promise<{
  allowed: boolean;
  status?: "Active" | "Grace Period" | "Expired" | "Suspended";
  endDate?: string;
}> {
  try {
    const { data, error } = await supabase
      .from("company_subscriptions")
      .select("status, end_date")
      .eq("company_id", companyId)
      .maybeSingle();

    if (error || !data) {
      return { allowed: true };
    }

    const status = data.status as "Active" | "Grace Period" | "Expired" | "Suspended";
    const endDate = String(data.end_date ?? "");
    const allowed = status === "Active" || status === "Grace Period";
    return { allowed, status, endDate };
  } catch {
    return { allowed: true };
  }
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

export async function fetchSuperAdminProfile(
  userId: string,
): Promise<SuperAdminUser | null> {
  try {
    const { data, error } = await supabase
      .from("super_admins")
      .select("id, user_id, full_name, email, active, created_at")
      .eq("user_id", userId)
      .maybeSingle<SuperAdminRow>();

    if (error || !data) return null;

    return {
      id: data.id,
      userId: data.user_id,
      fullName: data.full_name,
      email: data.email,
      active: data.active,
      createdAt: data.created_at,
    };
  } catch {
    return null;
  }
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
