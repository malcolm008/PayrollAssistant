import { supabase } from "../lib/supabase";
import type { AccountAllocation, AllocationType } from "../types/accountAllocation";
import type { CostCenter } from "../types/costCenter";
import type { GLAccount } from "../types/glAccount";
import type { PaymentMethod, PaymentMethodType } from "../types/paymentMethod";

// ── Types ────────────────────────────────────────────────────

export interface CompanyBankAccount {
  id: string;
  accountNumber: string;
  bankName: string;
  branch: string;
  address: string;
  accountName: string;
  currency: string;
}

export type CompanyBankAccountInput = Omit<CompanyBankAccount, "id">;
export type CostCenterInput = Omit<CostCenter, "id">;
export type PaymentMethodInput = Omit<PaymentMethod, "id">;
export type GLAccountInput = Omit<GLAccount, "id">;
export type AccountAllocationInput = Omit<AccountAllocation, "id">;

// ── Internal DB row shapes & helpers ─────────────────────────

interface BankAccountRow {
  id: string;
  account_number: string;
  bank_name: string;
  branch: string;
  address: string;
  account_name: string;
  currency: string;
}

interface CostCenterRow {
  id: string;
  code: string;
  name: string;
  description: string;
  active: boolean;
}

interface PaymentMethodRow {
  id: string;
  code: string;
  name: string;
  type: PaymentMethodType;
  description: string;
  active: boolean;
}

interface GLAccountRow {
  id: string;
  account_number: string;
  description: string;
  debit: number | string;
  credit: number | string;
  active: boolean;
}

interface AccountAllocationRow {
  id: string;
  code: string;
  description: string;
  allocation_type: AllocationType;
  cost_center_id: string;
  debit_gl_account_id: string;
  credit_gl_account_id: string;
  active: boolean;
}

type FinanceTable =
  | "company_bank_accounts"
  | "cost_centers"
  | "payment_methods"
  | "gl_accounts"
  | "account_allocations";

function raiseError(
  error: { message: string; code?: string } | null,
  duplicateMessage?: string,
): never | void {
  if (!error) return;
  if (error.code === "23505" && duplicateMessage) {
    throw new Error(duplicateMessage);
  }
  throw new Error(error.message);
}

async function listRows<Row>(
  table: FinanceTable,
  columns: string,
  companyId: string,
  orderBy: string,
): Promise<Row[]> {
  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .eq("company_id", companyId)
    .order(orderBy);

  raiseError(error);
  return (data ?? []) as unknown as Row[];
}

async function removeRow(table: FinanceTable, id: string): Promise<void> {
  const { error } = await supabase.from(table).delete().eq("id", id);
  raiseError(error);
}

// ── Mappers ──────────────────────────────────────────────────

const mapBankAccount = (row: BankAccountRow): CompanyBankAccount => ({
  id:            row.id,
  accountNumber: row.account_number,
  bankName:      row.bank_name,
  branch:        row.branch ?? "",
  address:       row.address ?? "",
  accountName:   row.account_name,
  currency:      row.currency,
});

const mapCostCenter = (row: CostCenterRow): CostCenter => ({
  id:          row.id,
  code:        row.code,
  name:        row.name,
  description: row.description ?? "",
  active:      row.active,
});

const mapPaymentMethod = (row: PaymentMethodRow): PaymentMethod => ({
  id:          row.id,
  code:        row.code ?? "",
  name:        row.name,
  type:        row.type ?? "other",
  description: row.description ?? "",
  active:      row.active,
});

const mapGLAccount = (row: GLAccountRow): GLAccount => ({
  id:            row.id,
  accountNumber: row.account_number,
  description:   row.description,
  debit:         Number(row.debit ?? 0),
  credit:        Number(row.credit ?? 0),
  active:        row.active,
});

const mapAccountAllocation = (row: AccountAllocationRow): AccountAllocation => ({
  id:                row.id,
  code:              row.code,
  description:       row.description,
  allocationType:    row.allocation_type,
  costCenterId:      row.cost_center_id,
  debitGLAccountId:  row.debit_gl_account_id,
  creditGLAccountId: row.credit_gl_account_id,
  active:            row.active,
});

// ── Company Bank Accounts ────────────────────────────────────

const BANK_COLUMNS = "id, account_number, bank_name, branch, address, account_name, currency";

export async function fetchCompanyBankAccounts(companyId: string): Promise<CompanyBankAccount[]> {
  const rows = await listRows<BankAccountRow>(
    "company_bank_accounts",
    BANK_COLUMNS,
    companyId,
    "bank_name",
  );
  return rows.map(mapBankAccount);
}

export async function createCompanyBankAccount(
  companyId: string,
  input: CompanyBankAccountInput,
): Promise<CompanyBankAccount> {
  const payload = {
    company_id:     companyId,
    account_number: input.accountNumber.trim(),
    bank_name:      input.bankName.trim(),
    branch:         input.branch.trim(),
    address:        input.address.trim(),
    account_name:   input.accountName.trim(),
    currency:       input.currency,
  };

  const { data, error } = await supabase
    .from("company_bank_accounts")
    .insert(payload)
    .select(BANK_COLUMNS)
    .single();

  raiseError(
    error,
    `Account ${payload.account_number} at ${payload.bank_name} is already recorded.`,
  );
  return mapBankAccount(data as BankAccountRow);
}

export async function updateCompanyBankAccount(
  id: string,
  input: CompanyBankAccountInput,
): Promise<CompanyBankAccount> {
  const payload = {
    account_number: input.accountNumber.trim(),
    bank_name:      input.bankName.trim(),
    branch:         input.branch.trim(),
    address:        input.address.trim(),
    account_name:   input.accountName.trim(),
    currency:       input.currency,
  };

  const { data, error } = await supabase
    .from("company_bank_accounts")
    .update(payload)
    .eq("id", id)
    .select(BANK_COLUMNS)
    .single();

  raiseError(
    error,
    `Account ${payload.account_number} at ${payload.bank_name} is already recorded.`,
  );
  return mapBankAccount(data as BankAccountRow);
}

export const deleteCompanyBankAccount = (id: string) =>
  removeRow("company_bank_accounts", id);

// ── Cost Centers ─────────────────────────────────────────────

const COST_CENTER_COLUMNS = "id, code, name, description, active";

export async function fetchCostCenters(companyId: string): Promise<CostCenter[]> {
  const rows = await listRows<CostCenterRow>(
    "cost_centers",
    COST_CENTER_COLUMNS,
    companyId,
    "code",
  );
  return rows.map(mapCostCenter);
}

export async function createCostCenter(
  companyId: string,
  input: CostCenterInput,
): Promise<CostCenter> {
  const payload = {
    company_id:  companyId,
    code:        input.code.trim(),
    name:        input.name.trim(),
    description: input.description.trim(),
    active:      input.active,
  };

  const { data, error } = await supabase
    .from("cost_centers")
    .insert(payload)
    .select(COST_CENTER_COLUMNS)
    .single();

  raiseError(error, "A cost center with this code already exists.");
  return mapCostCenter(data as CostCenterRow);
}

export async function updateCostCenterRow(
  id: string,
  input: Partial<CostCenterInput>,
): Promise<CostCenter> {
  const patch: Record<string, unknown> = {};
  if (input.code !== undefined) patch.code = input.code.trim();
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.description !== undefined) patch.description = input.description.trim();
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("cost_centers")
    .update(patch)
    .eq("id", id)
    .select(COST_CENTER_COLUMNS)
    .single();

  raiseError(error, "A cost center with this code already exists.");
  return mapCostCenter(data as CostCenterRow);
}

export const deleteCostCenterRow = (id: string) =>
  removeRow("cost_centers", id);

// ── Payment Methods ──────────────────────────────────────────

const PAYMENT_METHOD_COLUMNS = "id, code, name, type, description, active";

export async function fetchPaymentMethods(companyId: string): Promise<PaymentMethod[]> {
  const rows = await listRows<PaymentMethodRow>(
    "payment_methods",
    PAYMENT_METHOD_COLUMNS,
    companyId,
    "name",
  );
  return rows.map(mapPaymentMethod);
}

export async function createPaymentMethod(
  companyId: string,
  input: PaymentMethodInput,
): Promise<PaymentMethod> {
  const payload = {
    company_id:  companyId,
    code:        input.code.trim(),
    name:        input.name.trim(),
    type:        input.type,
    description: input.description.trim(),
    active:      input.active,
  };

  const { data, error } = await supabase
    .from("payment_methods")
    .insert(payload)
    .select(PAYMENT_METHOD_COLUMNS)
    .single();

  raiseError(error, `"${payload.name}" already exists.`);
  return mapPaymentMethod(data as PaymentMethodRow);
}

export async function updatePaymentMethodRow(
  id: string,
  input: Partial<PaymentMethodInput>,
): Promise<PaymentMethod> {
  const patch: Record<string, unknown> = {};
  if (input.code !== undefined) patch.code = input.code.trim();
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.type !== undefined) patch.type = input.type;
  if (input.description !== undefined) patch.description = input.description.trim();
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("payment_methods")
    .update(patch)
    .eq("id", id)
    .select(PAYMENT_METHOD_COLUMNS)
    .single();

  raiseError(error, "A payment method with this name already exists.");
  return mapPaymentMethod(data as PaymentMethodRow);
}

export const deletePaymentMethodRow = (id: string) =>
  removeRow("payment_methods", id);

// ── GL Accounts ──────────────────────────────────────────────

const GL_ACCOUNT_COLUMNS = "id, account_number, description, debit, credit, active";

export async function fetchGLAccounts(companyId: string): Promise<GLAccount[]> {
  const rows = await listRows<GLAccountRow>(
    "gl_accounts",
    GL_ACCOUNT_COLUMNS,
    companyId,
    "account_number",
  );
  return rows.map(mapGLAccount);
}

export async function createGLAccount(
  companyId: string,
  input: GLAccountInput,
): Promise<GLAccount> {
  const payload = {
    company_id:     companyId,
    account_number: input.accountNumber.trim(),
    description:    input.description.trim(),
    debit:          Number(input.debit || 0),
    credit:         Number(input.credit || 0),
    active:         input.active,
  };

  const { data, error } = await supabase
    .from("gl_accounts")
    .insert(payload)
    .select(GL_ACCOUNT_COLUMNS)
    .single();

  raiseError(error, "A GL account with this number already exists.");
  return mapGLAccount(data as GLAccountRow);
}

export async function updateGLAccountRow(
  id: string,
  input: Partial<GLAccountInput>,
): Promise<GLAccount> {
  const patch: Record<string, unknown> = {};
  if (input.accountNumber !== undefined) patch.account_number = input.accountNumber.trim();
  if (input.description !== undefined) patch.description = input.description.trim();
  if (input.debit !== undefined) patch.debit = Number(input.debit || 0);
  if (input.credit !== undefined) patch.credit = Number(input.credit || 0);
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("gl_accounts")
    .update(patch)
    .eq("id", id)
    .select(GL_ACCOUNT_COLUMNS)
    .single();

  raiseError(error, "A GL account with this number already exists.");
  return mapGLAccount(data as GLAccountRow);
}

export const deleteGLAccountRow = (id: string) =>
  removeRow("gl_accounts", id);

// ── Account Allocations ──────────────────────────────────────

const ALLOCATION_COLUMNS =
  "id, code, description, allocation_type, cost_center_id, debit_gl_account_id, credit_gl_account_id, active";

export async function fetchAccountAllocations(
  companyId: string,
): Promise<AccountAllocation[]> {
  const rows = await listRows<AccountAllocationRow>(
    "account_allocations",
    ALLOCATION_COLUMNS,
    companyId,
    "code",
  );
  return rows.map(mapAccountAllocation);
}

export async function createAccountAllocation(
  companyId: string,
  input: AccountAllocationInput,
): Promise<AccountAllocation> {
  const payload = {
    company_id:           companyId,
    code:                 input.code.trim(),
    description:          input.description.trim(),
    allocation_type:      input.allocationType,
    cost_center_id:       input.costCenterId,
    debit_gl_account_id:  input.debitGLAccountId,
    credit_gl_account_id: input.creditGLAccountId,
    active:               input.active,
  };

  const { data, error } = await supabase
    .from("account_allocations")
    .insert(payload)
    .select(ALLOCATION_COLUMNS)
    .single();

  raiseError(error, "An allocation with this code already exists.");
  return mapAccountAllocation(data as AccountAllocationRow);
}

export async function updateAccountAllocationRow(
  id: string,
  input: Partial<AccountAllocationInput>,
): Promise<AccountAllocation> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (input.code !== undefined) patch.code = input.code.trim();
  if (input.description !== undefined) patch.description = input.description.trim();
  if (input.allocationType !== undefined) patch.allocation_type = input.allocationType;
  if (input.costCenterId !== undefined) patch.cost_center_id = input.costCenterId;
  if (input.debitGLAccountId !== undefined) patch.debit_gl_account_id = input.debitGLAccountId;
  if (input.creditGLAccountId !== undefined) patch.credit_gl_account_id = input.creditGLAccountId;
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("account_allocations")
    .update(patch)
    .eq("id", id)
    .select(ALLOCATION_COLUMNS)
    .single();

  raiseError(error, "An allocation with this code already exists.");
  return mapAccountAllocation(data as AccountAllocationRow);
}

export const deleteAccountAllocationRow = (id: string) =>
  removeRow("account_allocations", id);
