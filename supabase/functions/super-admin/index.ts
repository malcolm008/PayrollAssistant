import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Action =
  | "overview"
  | "create_company"
  | "update_company"
  | "add_company_admin"
  | "update_company_admin"
  | "reset_admin_password"
  | "add_super_admin";

interface Payload {
  action: Action;
  // Company create/update
  company_id?: string;
  code?: string;
  name?: string;
  registration_number?: string | null;
  tin_number?: string | null;
  wcf_number?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  address?: string | null;
  // Yearly subscription initialization
  annual_fee?: number;
  start_date?: string;
  end_date?: string;
  mark_paid?: boolean;
  payment_method?: string;
  payment_reference?: string;
  // Initial or additional company admin / super admin
  admin_full_name?: string;
  admin_email?: string;
  admin_password?: string;
  // Admin update
  user_id?: string;
  full_name?: string;
  status?: "Active" | "Inactive";
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ ok: false, error: "Missing Authorization header" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const token = authHeader.replace(/^Bearer\s+/i, "");
    const {
      data: { user: callerUser },
      error: callerErr,
    } = await callerClient.auth.getUser(token);

    if (callerErr || !callerUser) {
      return json({ ok: false, error: callerErr?.message ?? "Unauthorized" }, 401);
    }

    const { data: ownerRow, error: ownerErr } = await adminClient
      .from("super_admins")
      .select("id, full_name, email, active")
      .eq("user_id", callerUser.id)
      .eq("active", true)
      .maybeSingle();

    if (ownerErr || !ownerRow) {
      return json(
        { ok: false, error: "Access denied: active system owner account required." },
        403,
      );
    }

    const payload = (await req.json()) as Payload;
    const { action } = payload;

    if (action === "overview") {
      const [
        companiesRes,
        profilesRes,
        membershipsRes,
        employeesRes,
        subsRes,
        paymentsRes,
        costsRes,
        settingsRes,
        superAdminsRes,
      ] = await Promise.all([
        adminClient
          .from("companies")
          .select("id, code, name, registration_number, tin_number, wcf_number, phone, email, city, address, created_at")
          .order("name"),
        adminClient
          .from("profiles")
          .select("id, company_id, full_name, email, role, status, created_at")
          .order("full_name"),
        adminClient
          .from("company_admin_memberships")
          .select("id, user_id, company_id, full_name, email, role, status, created_at")
          .order("full_name"),
        adminClient
          .from("employees")
          .select("id, company_id, status"),
        adminClient
          .from("company_subscriptions")
          .select("*")
          .order("end_date"),
        adminClient
          .from("subscription_payments")
          .select("*")
          .order("payment_date", { ascending: false }),
        adminClient
          .from("platform_operating_costs")
          .select("*")
          .order("category"),
        adminClient
          .from("platform_projection_settings")
          .select("*")
          .eq("id", 1)
          .maybeSingle(),
        adminClient
          .from("super_admins")
          .select("id, user_id, full_name, email, active, created_at")
          .order("created_at"),
      ]);

      return json({
        ok: true,
        companies: companiesRes.data ?? [],
        profiles: profilesRes.data ?? [],
        adminMemberships: membershipsRes.data ?? [],
        employees: employeesRes.data ?? [],
        subscriptions: subsRes.data ?? [],
        payments: paymentsRes.data ?? [],
        operatingCosts: costsRes.data ?? [],
        projectionSettings: settingsRes.data ?? null,
        superAdmins: superAdminsRes.data ?? [],
      });
    }

    if (action === "create_company") {
      const code = payload.code?.trim().toUpperCase() ?? "";
      const name = payload.name?.trim() ?? "";
      if (!code || !name) {
        return json({ ok: false, error: "Company code and name are required." }, 400);
      }

      const { data: company, error: compErr } = await adminClient
        .from("companies")
        .insert({
          code,
          name,
          registration_number: payload.registration_number?.trim() || null,
          tin_number: payload.tin_number?.trim() || null,
          wcf_number: payload.wcf_number?.trim() || null,
          phone: payload.phone?.trim() || null,
          email: payload.email?.trim() || null,
          city: payload.city?.trim() || null,
          address: payload.address?.trim() || null,
        })
        .select("*")
        .single();

      if (compErr || !company) {
        const msg =
          compErr?.code === "23505"
            ? `Company code "${code}" already exists.`
            : compErr?.message ?? "Failed to create company.";
        return json({ ok: false, error: msg }, 400);
      }

      const startDate = payload.start_date || new Date().toISOString().slice(0, 10);
      const endDate =
        payload.end_date ||
        new Date(new Date(startDate).setFullYear(new Date(startDate).getFullYear() + 1))
          .toISOString()
          .slice(0, 10);
      const annualFee = Number(payload.annual_fee ?? 1200000);

      const { data: subscription } = await adminClient
        .from("company_subscriptions")
        .insert({
          company_id: company.id,
          license_type: "Full System Access",
          billing_cycle: "yearly",
          annual_fee: annualFee,
          currency: "TZS",
          status: "Active",
          start_date: startDate,
          end_date: endDate,
          contact_person: payload.admin_full_name?.trim() ?? "",
          contact_email: payload.admin_email?.trim().toLowerCase() ?? payload.email?.trim() ?? "",
          contact_phone: payload.phone?.trim() ?? "",
        })
        .select("*")
        .single();

      if (payload.mark_paid !== false && annualFee > 0) {
        const invoiceNo = `INV-${code}-${new Date().getFullYear()}`;
        await adminClient.from("subscription_payments").insert({
          company_id: company.id,
          subscription_id: subscription?.id ?? null,
          invoice_number: invoiceNo,
          payment_date: startDate,
          period_start: startDate,
          period_end: endDate,
          amount: annualFee,
          currency: "TZS",
          payment_method: payload.payment_method || "Bank Transfer",
          reference: payload.payment_reference?.trim() || "Initial Annual License",
          status: "Paid",
          recorded_by: ownerRow.full_name,
        });
      }

      let adminUserId: string | undefined;
      const targetAdminEmail = (payload.admin_email || ownerRow.email).trim().toLowerCase();
      const targetAdminName = (payload.admin_full_name || ownerRow.full_name).trim();

      if (targetAdminEmail) {
        const createdAdmin = await provisionCompanyAdmin(adminClient, {
          supabaseUrl,
          anonKey,
          companyId: company.id,
          fullName: targetAdminName,
          email: targetAdminEmail,
          password: payload.admin_password,
          verifyExistingPassword: true,
        });
        if (!createdAdmin.ok) {
          return json({
            ok: true,
            company,
            subscription,
            warning: `Company created, but initial admin link failed: ${createdAdmin.error}`,
          });
        }
        adminUserId = createdAdmin.userId;
      }

      return json({
        ok: true,
        company,
        subscription,
        admin_user_id: adminUserId,
      });
    }

    if (action === "update_company") {
      if (!payload.company_id) {
        return json({ ok: false, error: "company_id is required." }, 400);
      }

      const patch: Record<string, unknown> = {};
      if (payload.name !== undefined) patch.name = payload.name.trim();
      if (payload.code !== undefined) patch.code = payload.code.trim().toUpperCase();
      if (payload.registration_number !== undefined) patch.registration_number = payload.registration_number;
      if (payload.tin_number !== undefined) patch.tin_number = payload.tin_number;
      if (payload.wcf_number !== undefined) patch.wcf_number = payload.wcf_number;
      if (payload.phone !== undefined) patch.phone = payload.phone;
      if (payload.email !== undefined) patch.email = payload.email;
      if (payload.city !== undefined) patch.city = payload.city;
      if (payload.address !== undefined) patch.address = payload.address;

      const { error } = await adminClient
        .from("companies")
        .update(patch)
        .eq("id", payload.company_id);

      if (error) return json({ ok: false, error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "add_company_admin") {
      if (
        !payload.company_id ||
        !payload.admin_full_name?.trim() ||
        !payload.admin_email?.trim()
      ) {
        return json(
          { ok: false, error: "company_id, admin_full_name, and admin_email are required." },
          400,
        );
      }

      const res = await provisionCompanyAdmin(adminClient, {
        supabaseUrl,
        anonKey,
        companyId: payload.company_id,
        fullName: payload.admin_full_name,
        email: payload.admin_email,
        password: payload.admin_password,
      });

      if (!res.ok) return json({ ok: false, error: res.error }, res.status ?? 400);
      return json({ ok: true, user_id: res.userId });
    }

    if (action === "update_company_admin") {
      if (!payload.user_id) {
        return json({ ok: false, error: "user_id is required." }, 400);
      }

      const patch: Record<string, unknown> = {};
      if (payload.full_name !== undefined) patch.full_name = payload.full_name.trim();
      if (payload.status !== undefined) patch.status = payload.status;

      if (payload.company_id) {
        await adminClient
          .from("company_admin_memberships")
          .update(patch)
          .eq("user_id", payload.user_id)
          .eq("company_id", payload.company_id);

        const { data: prof } = await adminClient
          .from("profiles")
          .select("company_id")
          .eq("id", payload.user_id)
          .maybeSingle();

        if (prof?.company_id === payload.company_id) {
          await adminClient
            .from("profiles")
            .update(patch)
            .eq("id", payload.user_id);
        }
        return json({ ok: true });
      }

      const { error } = await adminClient
        .from("profiles")
        .update(patch)
        .eq("id", payload.user_id);

      if (error) return json({ ok: false, error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "reset_admin_password") {
      if (!payload.user_id) {
        return json({ ok: false, error: "user_id is required." }, 400);
      }

      const { data: target, error: targetErr } = await adminClient
        .from("profiles")
        .select("email")
        .eq("id", payload.user_id)
        .single();

      if (targetErr || !target) {
        return json({ ok: false, error: "Administrator profile not found." }, 404);
      }

      const siteUrl = Deno.env.get("SITE_URL")?.replace(/\/+$/, "");
      const { error: resetErr } = await adminClient.auth.resetPasswordForEmail(
        target.email,
        siteUrl ? { redirectTo: `${siteUrl}/reset-password` } : undefined,
      );

      if (resetErr) return json({ ok: false, error: resetErr.message }, 500);
      return json({ ok: true });
    }

    if (action === "add_super_admin") {
      const fullName = payload.admin_full_name?.trim() ?? "";
      const email = payload.admin_email?.trim().toLowerCase() ?? "";
      if (!fullName || !email) {
        return json({ ok: false, error: "full_name and email are required." }, 400);
      }

      const { data: existingOwner } = await adminClient
        .from("super_admins")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (existingOwner) {
        return json({ ok: false, error: "A system owner with that email already exists." }, 409);
      }

      let userId = "";
      const { data: existingList } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const existingAuth = existingList?.users?.find(
        (u) => u.email?.toLowerCase() === email,
      );

      if (existingAuth) {
        userId = existingAuth.id;
      } else if (payload.admin_password && payload.admin_password.length >= 8) {
        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email,
          password: payload.admin_password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (createErr || !created.user) {
          return json({ ok: false, error: createErr?.message ?? "Failed to create owner user." }, 500);
        }
        userId = created.user.id;
      } else {
        const siteUrl = Deno.env.get("SITE_URL")?.replace(/\/+$/, "");
        const { data: invited, error: inviteErr } =
          await adminClient.auth.admin.inviteUserByEmail(email, {
            data: { full_name: fullName },
            ...(siteUrl ? { redirectTo: `${siteUrl}/reset-password` } : {}),
          });
        if (inviteErr || !invited.user) {
          return json({ ok: false, error: inviteErr?.message ?? "Failed to invite owner." }, 500);
        }
        userId = invited.user.id;
      }

      const { error: insErr } = await adminClient.from("super_admins").insert({
        user_id: userId,
        full_name: fullName,
        email,
        active: true,
      });

      if (insErr) return json({ ok: false, error: insErr.message }, 500);
      return json({ ok: true, user_id: userId });
    }

    return json({ ok: false, error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    console.error("super-admin function error:", err);
    return json(
      { ok: false, error: err instanceof Error ? err.message : "Internal server error" },
      500,
    );
  }
});

async function provisionCompanyAdmin(
  admin: ReturnType<typeof createClient>,
  params: {
    supabaseUrl: string;
    anonKey: string;
    companyId: string;
    fullName: string;
    email: string;
    password?: string;
    verifyExistingPassword?: boolean;
  },
): Promise<{ ok: boolean; userId?: string; error?: string; status?: number }> {
  const email = params.email.trim().toLowerCase();
  const fullName = params.fullName.trim();

  if (params.password !== undefined && params.password.length > 0 && params.password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters.", status: 400 };
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id, full_name, company_id")
    .eq("email", email)
    .maybeSingle();

  if (existingProfile) {
    // Allow an existing administrator / owner account to be linked cleanly to an additional company
    if (params.verifyExistingPassword) {
      if (!params.password) {
        return {
          ok: false,
          error: "Enter your account password to authorize linking this company administrator.",
          status: 400,
        };
      }

      const verifyClient = createClient(params.supabaseUrl, params.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: signInErr } = await verifyClient.auth.signInWithPassword({
        email,
        password: params.password,
      });

      if (signInErr) {
        return {
          ok: false,
          error: "Entered password did not match this administrator account.",
          status: 401,
        };
      }
    }

    const { error: membershipErr } = await admin
      .from("company_admin_memberships")
      .upsert(
        {
          user_id: existingProfile.id,
          company_id: params.companyId,
          full_name: fullName || existingProfile.full_name,
          email,
          role: "administrator",
          status: "Active",
        },
        { onConflict: "user_id,company_id" },
      );

    if (membershipErr) {
      return { ok: false, error: membershipErr.message, status: 500 };
    }

    return { ok: true, userId: existingProfile.id };
  }

  const siteUrl = Deno.env.get("SITE_URL")?.replace(/\/+$/, "");
  let userId: string;

  if (params.password && params.password.length >= 6) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password: params.password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createErr || !created.user) {
      return {
        ok: false,
        error: createErr?.message ?? "Failed to create company admin auth user.",
        status: 500,
      };
    }
    userId = created.user.id;
  } else {
    const { data: invited, error: inviteErr } =
      await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
        ...(siteUrl ? { redirectTo: `${siteUrl}/reset-password` } : {}),
      });
    if (inviteErr || !invited.user) {
      return {
        ok: false,
        error: inviteErr?.message ?? "Failed to invite company admin.",
        status: 500,
      };
    }
    userId = invited.user.id;
  }

  const { error: insertErr } = await admin.from("profiles").insert({
    id: userId,
    company_id: params.companyId,
    full_name: fullName,
    email,
    role: "administrator",
    status: "Active",
  });

  if (insertErr) {
    await admin.auth.admin.deleteUser(userId);
    return { ok: false, error: insertErr.message, status: 500 };
  }

  await admin.from("company_admin_memberships").upsert(
    {
      user_id: userId,
      company_id: params.companyId,
      full_name: fullName,
      email,
      role: "administrator",
      status: "Active",
    },
    { onConflict: "user_id,company_id" },
  );

  return { ok: true, userId };
}
