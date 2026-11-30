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
    password?: string;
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
        const message = err instanceof Error ? err.message : "Internal server error";
        return json({ ok: false, error: message }, 500);
    }
});

// ── Action handlers ───────────────────────────────────────────────────────────

async function handleCreate(
    admin: ReturnType<typeof createClient>,
    companyId: string,
    payload: RequestPayload,
) {
    const { full_name, email, role, password } = payload;

    if (!full_name?.trim() || !email?.trim() || !role) {
        return json({ ok: false, error: "full_name, email and role are required" }, 400);
    }

    if (password !== undefined && password.length < 8) {
        return json({ ok: false, error: "Password must be at least 8 characters" }, 400);
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check email not already used (profiles.email is globally unique)
    const { data: existing, error: existingErr } = await admin
        .from("profiles")
        .select("id")
        .eq("email", normalizedEmail)
        .maybeSingle();

    if (existingErr) {
        console.error("profiles lookup error:", existingErr);
        return json({
            ok: false,
            error: `Database check failed: ${existingErr.message} (${existingErr.code ?? "unknown"})`,
        }, 500);
    }

    if (existing) {
        return json({ ok: false, error: "A user with that email already exists" }, 409);
    }

    const siteUrl = Deno.env.get("SITE_URL")?.replace(/\/+$/, "");

    // If an initial password is provided, create the confirmed user directly (no email sent).
    // Otherwise fall back to inviteUserByEmail so the user sets their own password.
    let createdUserId: string;

    if (password) {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
            email: normalizedEmail,
            password,
            email_confirm: true,
            user_metadata: { full_name: full_name.trim() },
        });

        if (createErr || !created.user) {
            console.error("createUser error:", createErr);
            return json({ ok: false, error: createErr?.message ?? "Failed to create auth user" }, 500);
        }

        createdUserId = created.user.id;
    } else {
        const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
            normalizedEmail,
            {
                data: { full_name: full_name.trim() },
                ...(siteUrl ? { redirectTo: `${siteUrl}/reset-password` } : {}),
            },
        );

        if (inviteErr || !invited.user) {
            console.error("inviteUserByEmail error:", inviteErr);
            return json({ ok: false, error: inviteErr?.message ?? "Failed to invite auth user" }, 500);
        }

        createdUserId = invited.user.id;
    }

    // Insert the profile row
    const { error: insertErr } = await admin.from("profiles").insert({
        id: createdUserId,
        company_id: companyId,
        full_name: full_name.trim(),
        email: normalizedEmail,
        role,
        status: "Active",
    });

    if (insertErr) {
        console.error("profiles insert error:", insertErr);
        // Best-effort: delete the orphaned auth user
        await admin.auth.admin.deleteUser(createdUserId);
        return json({
            ok: false,
            error: `Failed to create user profile: ${insertErr.message} (${insertErr.code ?? "unknown"})`,
        }, 500);
    }

    return json({ ok: true, user_id: createdUserId });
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
