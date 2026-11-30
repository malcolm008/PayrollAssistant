import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ── Types ────────────────────────────────────────────────────────────────────

type Action = "create" | "update" | "reset_password";

interface RequestPayload {
    action: Action;
    // create
    full_name?: string;
    email?: string;
    role?: string;
    // update / reset_password
    user_id?: string;      // profiles.id (= auth.users.id)
    status?: string;
}

// ── Handler ──────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        // ── 1. Build two clients ─────────────────────────────────────────────
        // "caller" client — uses the JWT from the request so RLS applies
        const authHeader = req.headers.get("Authorization");
        if (!authHeader) {
            return json({ ok: false, error: "Missing Authorization header" }, 401);
        }

        const supabaseUrl  = Deno.env.get("SUPABASE_URL")!;
        const serviceKey   = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const anonKey      = Deno.env.get("SUPABASE_ANON_KEY")!;

        // Caller client — respects RLS; used to verify the caller's identity
        const callerClient = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: authHeader } },
            auth: { persistSession: false, autoRefreshToken: false },
        });

        // Admin client — bypasses RLS; used only after identity is confirmed
        const adminClient = createClient(supabaseUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        // ── 2. Verify caller is an active administrator ──────────────────────
        const token = authHeader.replace(/^Bearer\s+/i, "");
        const { data: { user: callerAuthUser }, error: callerErr } =
            await callerClient.auth.getUser(token);

        if (callerErr || !callerAuthUser) {
            return json({ ok: false, error: callerErr?.message ?? "Unauthorized" }, 401);
        }

        const { data: callerProfile, error: profileErr } = await callerClient
            .from("profiles")
            .select("company_id, role, status")
            .eq("id", callerAuthUser.id)
            .single();

        if (profileErr || !callerProfile) {
            return json({ ok: false, error: "Could not load your profile" }, 403);
        }

        if (callerProfile.role !== "administrator" || callerProfile.status !== "Active") {
            return json({ ok: false, error: "Only active administrators can manage users" }, 403);
        }

        const companyId = callerProfile.company_id as string;

        // ── 3. Parse request body ────────────────────────────────────────────
        const payload: RequestPayload = await req.json();
        const { action } = payload;

        // ── 4. Dispatch ──────────────────────────────────────────────────────
        if (action === "create") {
            return await handleCreate(adminClient, companyId, payload);
        }

        if (action === "update") {
            return await handleUpdate(adminClient, companyId, payload);
        }

        if (action === "reset_password") {
            return await handleResetPassword(adminClient, companyId, payload);
        }

        return json({ ok: false, error: `Unknown action: ${action}` }, 400);

    } catch (err) {
        console.error("manage-user error:", err);
        return json({ ok: false, error: "Internal server error" }, 500);
    }
});

// ── Action handlers ───────────────────────────────────────────────────────────

async function handleCreate(
    admin: ReturnType<typeof createClient>,
    companyId: string,
    payload: RequestPayload,
) {
    const { full_name, email, role } = payload;

    if (!full_name?.trim() || !email?.trim() || !role) {
        return json({ ok: false, error: "full_name, email and role are required" }, 400);
    }

    // Check email not already used in this company
    const { data: existing } = await admin
        .from("profiles")
        .select("id")
        .eq("email", email.trim().toLowerCase())
        .eq("company_id", companyId)
        .maybeSingle();

    if (existing) {
        return json({ ok: false, error: "A user with that email already exists in this company" }, 409);
    }

    const siteUrl = Deno.env.get("SITE_URL")?.replace(/\/+$/, "");

    // Create the auth user and send an invite email (user sets their own password)
    const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
        email.trim().toLowerCase(),
        {
            data: { full_name: full_name.trim() },
            ...(siteUrl ? { redirectTo: `${siteUrl}/reset-password` } : {}),
        },
    );

    if (inviteErr || !invited.user) {
        console.error("inviteUserByEmail error:", inviteErr);
        return json({ ok: false, error: inviteErr?.message ?? "Failed to create auth user" }, 500);
    }

    // Insert the profile row
    const { error: insertErr } = await admin.from("profiles").insert({
        id: invited.user.id,
        company_id: companyId,
        full_name: full_name.trim(),
        email: email.trim().toLowerCase(),
        role,
        status: "Active",
    });

    if (insertErr) {
        console.error("profiles insert error:", insertErr);
        // Best-effort: delete the orphaned auth user
        await admin.auth.admin.deleteUser(invited.user.id);
        return json({ ok: false, error: "Failed to create user profile" }, 500);
    }

    return json({ ok: true, user_id: invited.user.id });
}

async function handleUpdate(
    admin: ReturnType<typeof createClient>,
    companyId: string,
    payload: RequestPayload,
) {
    const { user_id, full_name, role, status } = payload;

    if (!user_id) {
        return json({ ok: false, error: "user_id is required" }, 400);
    }

    // Guard: target user must be in the same company
    const { data: target, error: targetErr } = await admin
        .from("profiles")
        .select("company_id")
        .eq("id", user_id)
        .single();

    if (targetErr || !target) {
        return json({ ok: false, error: "User not found" }, 404);
    }

    if (target.company_id !== companyId) {
        return json({ ok: false, error: "Cannot manage users from another company" }, 403);
    }

    // Build the update patch — only include fields that were actually sent
    const patch: Record<string, unknown> = {};
    if (full_name !== undefined) patch.full_name = full_name.trim();
    if (role      !== undefined) patch.role      = role;
    if (status    !== undefined) patch.status    = status;

    if (Object.keys(patch).length === 0) {
        return json({ ok: false, error: "No fields to update" }, 400);
    }

    const { error: updateErr } = await admin
        .from("profiles")
        .update(patch)
        .eq("id", user_id);

    if (updateErr) {
        console.error("profiles update error:", updateErr);
        return json({ ok: false, error: updateErr.message }, 500);
    }

    return json({ ok: true });
}

async function handleResetPassword(
    admin: ReturnType<typeof createClient>,
    companyId: string,
    payload: RequestPayload,
) {
    const { user_id } = payload;

    if (!user_id) {
        return json({ ok: false, error: "user_id is required" }, 400);
    }

    // Guard: target user must be in the same company
    const { data: target, error: targetErr } = await admin
        .from("profiles")
        .select("email, company_id")
        .eq("id", user_id)
        .single();

    if (targetErr || !target) {
        return json({ ok: false, error: "User not found" }, 404);
    }

    if (target.company_id !== companyId) {
        return json({ ok: false, error: "Cannot manage users from another company" }, 403);
    }

    const siteUrl = Deno.env.get("SITE_URL")?.replace(/\/+$/, "");

    const { error: resetErr } = await admin.auth.resetPasswordForEmail(
        target.email,
        siteUrl ? { redirectTo: `${siteUrl}/reset-password` } : undefined,
    );

    if (resetErr) {
        console.error("resetPasswordForEmail error:", resetErr);
        return json({ ok: false, error: resetErr.message }, 500);
    }

    return json({ ok: true });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}
