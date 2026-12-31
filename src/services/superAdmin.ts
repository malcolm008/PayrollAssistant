import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type { SuperAdminUser } from "../types/authTypes";
import type { RoleId } from "../types/systemUser";
import type {
  CompanySubscriptionRecord,
  OwnerCompanyAdminRecord,
  OwnerCompanyRecord,
  OwnerEmployeeSummary,
  OwnerOverviewSnapshot,
  PlatformOperatingCost,
  PlatformProjectionSettings,
  SubscriptionPaymentRecord,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
} from "../types/superAdmin";

const DEFAULT_SETTINGS: PlatformProjectionSettings = {
  id: 1,
  defaultAnnualFee: 1_800_000,
  usdExchangeRate: 2_700,
  currency: "TZS",
  expectedNewCompaniesYearly: 6,
  expectedRenewalRatePercent: 92,
  gracePeriodDays: 14,
  updatedAt: new Date().toISOString(),
};

function mapCompany(row: Record<string, unknown>): OwnerCompanyRecord {
  return {
    id:                 String(row.id),
    code:               String(row.code ?? ""),
    name:               String(row.name ?? ""),
    registrationNumber: String(row.registration_number ?? ""),
    tinNumber:          String(row.tin_number ?? ""),
    wcfNumber:          String(row.wcf_number ?? ""),
    phone:              String(row.phone ?? ""),
    email:              String(row.email ?? ""),
    city:               String(row.city ?? ""),
    address:            String(row.address ?? ""),
    createdAt:          String(row.created_at ?? ""),
  };
}

function mapAdmin(row: Record<string, unknown>): OwnerCompanyAdminRecord {
  return {
    id:        String(row.id),
    companyId: String(row.company_id),
    fullName:  String(row.full_name ?? ""),
    email:     String(row.email ?? ""),
    role:      row.role as RoleId,
    status:    (row.status === "Inactive" ? "Inactive" : "Active"),
    createdAt: String(row.created_at ?? ""),
  };
}

function mapSubscription(row: Record<string, unknown>): CompanySubscriptionRecord {
  return {
    id:            String(row.id),
    companyId:     String(row.company_id),
    licenseType:   String(row.license_type ?? "Full System Access"),
    billingCycle:  "yearly",
    annualFee:     Number(row.annual_fee ?? 0),
    currency:      String(row.currency ?? "TZS"),
    status:        (row.status as SubscriptionStatus) ?? "Active",
    startDate:     String(row.start_date ?? ""),
    endDate:       String(row.end_date ?? ""),
    autoRenew:     Boolean(row.auto_renew ?? true),
    contactPerson: String(row.contact_person ?? ""),
    contactEmail:  String(row.contact_email ?? ""),
    contactPhone:  String(row.contact_phone ?? ""),
    notes:         String(row.notes ?? ""),
    createdAt:     String(row.created_at ?? ""),
    updatedAt:     String(row.updated_at ?? ""),
  };
}

function mapPayment(row: Record<string, unknown>): SubscriptionPaymentRecord {
  return {
    id:             String(row.id),
    companyId:      String(row.company_id),
    subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
    invoiceNumber:  String(row.invoice_number ?? ""),
    paymentDate:    String(row.payment_date ?? ""),
    periodStart:    String(row.period_start ?? ""),
    periodEnd:      String(row.period_end ?? ""),
    amount:         Number(row.amount ?? 0),
    currency:       String(row.currency ?? "TZS"),
    paymentMethod:  String(row.payment_method ?? "Bank Transfer"),
    reference:      String(row.reference ?? ""),
    status:         (row.status as SubscriptionPaymentStatus) ?? "Paid",
    notes:          String(row.notes ?? ""),
    recordedBy:     String(row.recorded_by ?? ""),
    createdAt:      String(row.created_at ?? ""),
  };
}

function mapCost(row: Record<string, unknown>): PlatformOperatingCost {
  return {
    id:            String(row.id),
    category:      String(row.category ?? "Other"),
    description:   String(row.description ?? ""),
    monthlyAmount: Number(row.monthly_amount ?? 0),
    active:        Boolean(row.active ?? true),
    createdAt:     String(row.created_at ?? ""),
    updatedAt:     String(row.updated_at ?? ""),
  };
}

function mapAdminMembership(row: Record<string, unknown>): OwnerCompanyAdminRecord {
  return {
    id:        String(row.user_id),
    companyId: String(row.company_id),
    fullName:  String(row.full_name ?? ""),
    email:     String(row.email ?? ""),
    role:      "administrator",
    status:    row.status === "Inactive" ? "Inactive" : "Active",
    createdAt: String(row.created_at ?? ""),
  };
}

function mapSettings(row: Record<string, unknown> | null): PlatformProjectionSettings {
  if (!row) return DEFAULT_SETTINGS;
  return {
    id:                         Number(row.id ?? 1),
    defaultAnnualFee:           Number(row.default_annual_fee ?? 1_800_000),
    usdExchangeRate:            Math.max(100, Number(row.usd_exchange_rate ?? 2_700)),
    currency:                   String(row.currency ?? "TZS"),
    expectedNewCompaniesYearly: Number(row.expected_new_companies_yearly ?? 6),
    expectedRenewalRatePercent: Number(row.expected_renewal_rate_percent ?? 92),
    gracePeriodDays:            Number(row.grace_period_days ?? 14),
    updatedAt:                  String(row.updated_at ?? ""),
  };
}

function mapSuperAdmin(row: Record<string, unknown>): SuperAdminUser {
  return {
    id:        String(row.id),
    userId:    String(row.user_id),
    fullName:  String(row.full_name ?? ""),
    email:     String(row.email ?? ""),
    active:    Boolean(row.active ?? true),
    createdAt: String(row.created_at ?? ""),
  };
}

async function invokeSuperAdminFunction<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("super-admin", {
    body,
  });

  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const parsed = (await error.context.json()) as {
          error?: string;
          message?: string;
        };
        if (parsed?.error || parsed?.message) {
          throw new Error(parsed.error ?? parsed.message);
        }
      } catch (e) {
        if (e instanceof Error && e.message) throw e;
      }
    }
    if (
      error.message.toLowerCase().includes("failed to send a request") ||
      error.message.toLowerCase().includes("err_failed")
    ) {
      throw new Error(
        "The 'super-admin' Edge Function is unreachable or not deployed yet. Run: npx supabase functions deploy super-admin --no-verify-jwt",
      );
    }
    throw new Error(error.message);
  }

  const res = data as { ok?: boolean; error?: string } & T;
  if (res && res.ok === false) {
    throw new Error(res.error || "Operation failed.");
  }
  return res;
}

export async function fetchOwnerOverviewSnapshot(): Promise<OwnerOverviewSnapshot> {
  // Direct RLS-backed query works immediately once migration 028/029 are applied
  const [
    companiesRes,
    profilesRes,
    membershipsRes,
    employeesRes,
    subsRes,
    paymentsRes,
    costsRes,
    settingsRes,
    ownersRes,
  ] = await Promise.all([
    supabase
      .from("companies")
      .select(
        "id, code, name, registration_number, tin_number, wcf_number, phone, email, city, address, created_at",
      )
      .order("name"),
    supabase
      .from("profiles")
      .select("id, company_id, full_name, email, role, status, created_at")
      .order("full_name"),
    supabase
      .from("company_admin_memberships")
      .select("user_id, company_id, full_name, email, role, status, created_at")
      .order("full_name"),
    supabase.from("employees").select("id, company_id, status"),
    supabase.from("company_subscriptions").select("*").order("end_date"),
    supabase
      .from("subscription_payments")
      .select("*")
      .order("payment_date", { ascending: false }),
    supabase.from("platform_operating_costs").select("*").order("category"),
    supabase
      .from("platform_projection_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("super_admins")
      .select("id, user_id, full_name, email, active, created_at")
      .order("created_at"),
  ]);

  if (companiesRes.error) throw new Error(companiesRes.error.message);

  // Merge single-company profile rows + multi-company admin memberships (deduped per user+company)
  const mappedProfiles = ((profilesRes.data ?? []) as Record<string, unknown>[]).map(mapAdmin);
  const mappedMemberships = membershipsRes.error
    ? []
    : ((membershipsRes.data ?? []) as Record<string, unknown>[]).map(mapAdminMembership);

  const mergedAdminsMap = new Map<string, OwnerCompanyAdminRecord>();
  for (const p of mappedProfiles) {
    mergedAdminsMap.set(`${p.id}:${p.companyId}`, p);
  }
  for (const m of mappedMemberships) {
    mergedAdminsMap.set(`${m.id}:${m.companyId}`, m);
  }

  return {
    companies:          ((companiesRes.data ?? []) as Record<string, unknown>[]).map(mapCompany),
    profiles:           Array.from(mergedAdminsMap.values()),
    employees:          ((employeesRes.data ?? []) as { id: string; company_id: string; status: "Active" | "Inactive" }[]).map((e) => ({
      id:        e.id,
      companyId: e.company_id,
      status:    e.status,
    })) as OwnerEmployeeSummary[],
    subscriptions:      ((subsRes.data ?? []) as Record<string, unknown>[]).map(mapSubscription),
    payments:           ((paymentsRes.data ?? []) as Record<string, unknown>[]).map(mapPayment),
    operatingCosts:     ((costsRes.data ?? []) as Record<string, unknown>[]).map(mapCost),
    projectionSettings: mapSettings(settingsRes.data as Record<string, unknown> | null),
    superAdmins:        ((ownersRes.data ?? []) as Record<string, unknown>[]).map(mapSuperAdmin),
  };
}

export async function createCompanyWithAdmin(payload: {
  code: string;
  name: string;
  registrationNumber?: string;
  tinNumber?: string;
  wcfNumber?: string;
  phone?: string;
  email?: string;
  city?: string;
  address?: string;
  annualFee: number;
  startDate: string;
  endDate: string;
  markPaid: boolean;
  paymentMethod?: string;
  paymentReference?: string;
  adminFullName?: string;
  adminEmail?: string;
  adminPassword?: string;
}): Promise<{ warning?: string }> {
  try {
    const res = await invokeSuperAdminFunction<{ warning?: string }>({
      action:              "create_company",
      code:                payload.code,
      name:                payload.name,
      registration_number: payload.registrationNumber,
      tin_number:          payload.tinNumber,
      wcf_number:          payload.wcfNumber,
      phone:               payload.phone,
      email:               payload.email,
      city:                payload.city,
      address:             payload.address,
      annual_fee:          payload.annualFee,
      start_date:          payload.startDate,
      end_date:            payload.endDate,
      mark_paid:           payload.markPaid,
      payment_method:      payload.paymentMethod,
      payment_reference:   payload.paymentReference,
      admin_full_name:     payload.adminFullName,
      admin_email:         payload.adminEmail,
      admin_password:      payload.adminPassword,
    });
    return { warning: res.warning };
  } catch (err) {
    // If provisioning a new auth admin wasn't requested and Edge Function isn't deployed,
    // allow creating the company + yearly subscription directly via RLS.
    const wantsAdmin = Boolean(payload.adminEmail?.trim());
    if (wantsAdmin) {
      throw err;
    }

    const code = payload.code.trim().toUpperCase();
    const { data: created, error: compErr } = await supabase
      .from("companies")
      .insert({
        code,
        name:                payload.name.trim(),
        registration_number: payload.registrationNumber?.trim() || null,
        tin_number:          payload.tinNumber?.trim() || null,
        wcf_number:          payload.wcfNumber?.trim() || null,
        phone:               payload.phone?.trim() || null,
        email:               payload.email?.trim() || null,
        city:                payload.city?.trim() || null,
        address:             payload.address?.trim() || null,
      })
      .select("id")
      .single();

    if (compErr || !created) {
      throw new Error(compErr?.message || "Failed to create company.", { cause: err });
    }

    const { data: sub } = await supabase
      .from("company_subscriptions")
      .insert({
        company_id:     created.id,
        license_type:   "Full System Access",
        billing_cycle:  "yearly",
        annual_fee:     payload.annualFee,
        currency:       "TZS",
        status:         "Active",
        start_date:     payload.startDate,
        end_date:       payload.endDate,
        contact_email:  payload.email?.trim() || "",
        contact_phone:  payload.phone?.trim() || "",
      })
      .select("id")
      .single();

    if (payload.markPaid && payload.annualFee > 0) {
      await supabase.from("subscription_payments").insert({
        company_id:      created.id,
        subscription_id: sub?.id ?? null,
        invoice_number:  `INV-${code}-${new Date().getFullYear()}`,
        payment_date:    payload.startDate,
        period_start:    payload.startDate,
        period_end:      payload.endDate,
        amount:          payload.annualFee,
        currency:        "TZS",
        payment_method:  payload.paymentMethod || "Bank Transfer",
        reference:       payload.paymentReference?.trim() || "Annual License",
        status:          "Paid",
      });
    }

    return {};
  }
}

export async function addCompanyAdministrator(payload: {
  companyId: string;
  fullName: string;
  email: string;
  password?: string;
}): Promise<void> {
  await invokeSuperAdminFunction({
    action:          "add_company_admin",
    company_id:      payload.companyId,
    admin_full_name: payload.fullName,
    admin_email:     payload.email,
    admin_password:  payload.password,
  });
}

export async function toggleCompanyAdminStatus(params: {
  userId: string;
  companyId?: string;
  status: "Active" | "Inactive";
}): Promise<void> {
  await invokeSuperAdminFunction({
    action:     "update_company_admin",
    user_id:    params.userId,
    company_id: params.companyId,
    status:     params.status,
  });
}

export async function sendCompanyAdminPasswordReset(userId: string): Promise<void> {
  await invokeSuperAdminFunction({
    action:  "reset_admin_password",
    user_id: userId,
  });
}

export async function updateCompanySubscription(
  subscriptionId: string,
  patch: Partial<{
    annualFee: number;
    status: SubscriptionStatus;
    startDate: string;
    endDate: string;
    autoRenew: boolean;
    contactPerson: string;
    contactEmail: string;
    contactPhone: string;
    notes: string;
  }>,
): Promise<void> {
  const row: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.annualFee !== undefined) row.annual_fee = patch.annualFee;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.startDate !== undefined) row.start_date = patch.startDate;
  if (patch.endDate !== undefined) row.end_date = patch.endDate;
  if (patch.autoRenew !== undefined) row.auto_renew = patch.autoRenew;
  if (patch.contactPerson !== undefined) row.contact_person = patch.contactPerson;
  if (patch.contactEmail !== undefined) row.contact_email = patch.contactEmail;
  if (patch.contactPhone !== undefined) row.contact_phone = patch.contactPhone;
  if (patch.notes !== undefined) row.notes = patch.notes;

  const { error } = await supabase
    .from("company_subscriptions")
    .update(row)
    .eq("id", subscriptionId);

  if (error) throw new Error(error.message);
}

export async function renewCompanySubscription(params: {
  company: OwnerCompanyRecord;
  subscription: CompanySubscriptionRecord;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  reference: string;
  recordedBy: string;
}): Promise<void> {
  const {
    company,
    subscription,
    amount,
    paymentDate,
    paymentMethod,
    reference,
    recordedBy,
  } = params;

  const today = new Date().toISOString().slice(0, 10);
  const anchorStr = subscription.endDate > today ? subscription.endDate : today;
  const nextEnd = new Date(`${anchorStr}T00:00:00`);
  nextEnd.setFullYear(nextEnd.getFullYear() + 1);
  const nextEndIso = nextEnd.toISOString().slice(0, 10);

  const { error: subErr } = await supabase
    .from("company_subscriptions")
    .update({
      status:     "Active",
      annual_fee: amount,
      end_date:   nextEndIso,
      updated_at: new Date().toISOString(),
    })
    .eq("id", subscription.id);

  if (subErr) throw new Error(subErr.message);

  const invoiceNo = `INV-${company.code}-${nextEndIso.slice(0, 4)}-${Math.floor(100 + Math.random() * 900)}`;
  const { error: payErr } = await supabase.from("subscription_payments").insert({
    company_id:      company.id,
    subscription_id: subscription.id,
    invoice_number:  invoiceNo,
    payment_date:    paymentDate || today,
    period_start:    anchorStr,
    period_end:      nextEndIso,
    amount,
    currency:        subscription.currency || "TZS",
    payment_method:  paymentMethod || "Bank Transfer",
    reference:       reference.trim() || "Annual Renewal",
    status:          "Paid",
    recorded_by:     recordedBy,
  });

  if (payErr) throw new Error(payErr.message);
}

export async function addPlatformOperatingCost(input: {
  category: string;
  description: string;
  monthlyAmount: number;
}): Promise<void> {
  const { error } = await supabase.from("platform_operating_costs").insert({
    category:       input.category,
    description:    input.description.trim(),
    monthly_amount: Number(input.monthlyAmount || 0),
    active:         true,
  });

  if (error) throw new Error(error.message);
}

export async function deletePlatformOperatingCost(id: string): Promise<void> {
  const { error } = await supabase
    .from("platform_operating_costs")
    .delete()
    .eq("id", id);

  if (error) throw new Error(error.message);
}

export async function saveProjectionSettings(
  patch: Partial<PlatformProjectionSettings>,
): Promise<void> {
  const row: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.defaultAnnualFee !== undefined) {
    row.default_annual_fee = Number(patch.defaultAnnualFee || 0);
  }
  if (patch.usdExchangeRate !== undefined) {
    row.usd_exchange_rate = Math.max(100, Number(patch.usdExchangeRate || 2700));
  }
  if (patch.expectedNewCompaniesYearly !== undefined) {
    row.expected_new_companies_yearly = Math.max(
      0,
      Number(patch.expectedNewCompaniesYearly || 0),
    );
  }
  if (patch.expectedRenewalRatePercent !== undefined) {
    row.expected_renewal_rate_percent = Math.max(
      0,
      Math.min(100, Number(patch.expectedRenewalRatePercent || 0)),
    );
  }
  if (patch.gracePeriodDays !== undefined) {
    row.grace_period_days = Math.max(0, Number(patch.gracePeriodDays || 0));
  }

  const { error } = await supabase
    .from("platform_projection_settings")
    .update(row)
    .eq("id", 1);

  if (error) throw new Error(error.message);
}

export async function addPlatformSuperAdmin(payload: {
  fullName: string;
  email: string;
  password?: string;
}): Promise<void> {
  await invokeSuperAdminFunction({
    action:          "add_super_admin",
    admin_full_name: payload.fullName,
    admin_email:     payload.email,
    admin_password:  payload.password,
  });
}
