import { supabase } from "../lib/supabase";
import type { RoleId } from "../types/systemUser";

// ── Types returned by this service ───────────────────────────────────────────

export interface CompanyUser {
    id: string;           // = auth.users.id
    full_name: string;
    email: string;
    role: RoleId;
    status: "Active" | "Inactive";
    created_at: string;
}

// ── Read ─────────────────────────────────────────────────────────────────────

/**
 * Fetch all users belonging to the signed-in admin's company.
 * RLS on `profiles` already limits the result to the caller's company_id,
 * so we don't need to pass the company_id explicitly here.
 */
export async function fetchCompanyUsers(): Promise<{ data: CompanyUser[] | null; error: string | null }> {
    const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, status, created_at")
        .order("full_name", { ascending: true });

    if (error) {
        console.error("fetchCompanyUsers:", error);
        return { data: null, error: error.message };
    }

    return { data: data as CompanyUser[], error: null };
}

// ── Write (via Edge Function) ────────────────────────────────────────────────

type ManageUserPayload =
    | { action: "create"; full_name: string; email: string; role: RoleId }
    | { action: "update"; user_id: string; full_name?: string; role?: RoleId; status?: "Active" | "Inactive" }
    | { action: "reset_password"; user_id: string };

/**
 * Call the `manage-user` Edge Function.
 * The function runs with the service-role key on the backend — the key is
 * never sent to the browser.
 */
export async function callManageUser(
    payload: ManageUserPayload,
): Promise<{ ok: boolean; user_id?: string; error?: string }> {
    const { data, error } = await supabase.functions.invoke("manage-user", {
        body: payload,
    });

    if (error) {
        // Edge Function transport error (network, CORS, etc.)
        console.error("callManageUser transport error:", error);
        return { ok: false, error: error.message };
    }

    // data is the JSON body returned by the function
    return data as { ok: boolean; user_id?: string; error?: string };
}
