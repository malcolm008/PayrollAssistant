import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  Employee,
  EmployeeAllowance,
  EmployeeStatus,
  Gender,
} from "../types/employees";

interface EmployeeRow {
  id: string;
  employee_number: string;
  surname: string;
  name: string;
  gender: Gender;
  date_of_birth: string | null;
  employment_type: string;
  employment_date: string | null;
  department: string;
  cost_code: string;
  job_title: string;
  currency: string;
  salary: number | string;
  allowances: EmployeeAllowance[] | null;
  paid_overtime: boolean;
  email: string;
  phone: string;
  wcf_number: string;
  national_id_number: string;
  tin_number: string;
  sdl_exemption: boolean;
  residence: string;
  company_house: boolean;
  rented_house_rent_amount: number | string;
  leave_days_entitled: number;
  status: EmployeeStatus;
}

const COLUMNS = [
  "id",
  "employee_number",
  "surname",
  "name",
  "gender",
  "date_of_birth",
  "employment_type",
  "employment_date",
  "department",
  "cost_code",
  "job_title",
  "currency",
  "salary",
  "allowances",
  "paid_overtime",
  "email",
  "phone",
  "wcf_number",
  "national_id_number",
  "tin_number",
  "sdl_exemption",
  "residence",
  "company_house",
  "rented_house_rent_amount",
  "leave_days_entitled",
  "status",
].join(", ");

function mapRow(row: EmployeeRow): Employee {
  return {
    id:                    row.id,
    employeeNumber:        row.employee_number,
    surname:               row.surname,
    name:                  row.name,
    gender:                row.gender,
    dateOfBirth:           row.date_of_birth ?? "",
    employmentType:        row.employment_type ?? "Full Time",
    employmentDate:        row.employment_date ?? "",
    department:            row.department ?? "",
    costCode:              row.cost_code ?? "",
    jobTitle:              row.job_title ?? "",
    currency:              row.currency ?? "TZS",
    salary:                Number(row.salary ?? 0),
    allowances:            Array.isArray(row.allowances) ? row.allowances : [],
    paidOvertime:          Boolean(row.paid_overtime),
    email:                 row.email ?? "",
    phone:                 row.phone ?? "",
    wcfNumber:             row.wcf_number ?? "",
    nationalIdNumber:      row.national_id_number ?? "",
    tinNumber:             row.tin_number ?? "",
    sdlExemption:          Boolean(row.sdl_exemption),
    residence:             row.residence ?? "",
    companyHouse:          Boolean(row.company_house),
    rentedHouseRentAmount: Number(row.rented_house_rent_amount ?? 0),
    leaveDaysEntitled:     Number(row.leave_days_entitled ?? 28),
    status:                row.status,
  };
}

function toPayload(employee: Omit<Employee, "id">) {
  return {
    employee_number:          employee.employeeNumber.trim(),
    surname:                  employee.surname.trim(),
    name:                     employee.name.trim(),
    gender:                   employee.gender,
    date_of_birth:            employee.dateOfBirth.trim() || null,
    employment_type:          employee.employmentType.trim() || "Full Time",
    employment_date:          employee.employmentDate?.trim() || null,
    department:               employee.department.trim(),
    cost_code:                employee.costCode.trim(),
    job_title:                employee.jobTitle.trim(),
    currency:                 employee.currency || "TZS",
    salary:                   Number(employee.salary || 0),
    allowances:               employee.allowances ?? [],
    paid_overtime:            Boolean(employee.paidOvertime),
    email:                    employee.email.trim(),
    phone:                    employee.phone.trim(),
    wcf_number:               employee.wcfNumber.trim(),
    national_id_number:       employee.nationalIdNumber.trim(),
    tin_number:               employee.tinNumber.trim(),
    sdl_exemption:            Boolean(employee.sdlExemption),
    residence:                employee.residence.trim(),
    company_house:            Boolean(employee.companyHouse),
    rented_house_rent_amount: employee.companyHouse
      ? 0
      : Number(employee.rentedHouseRentAmount || 0),
    leave_days_entitled:      Math.max(0, Math.round(Number(employee.leaveDaysEntitled || 0))),
    status:                   employee.status,
  };
}

function raiseError(error: { message: string; code?: string } | null): never | void {
  if (!error) return;
  if (error.code === "23505") {
    throw new Error("An employee with this employee number already exists.");
  }
  throw new Error(error.message);
}

export async function fetchEmployees(companyId: string): Promise<Employee[]> {
  const { data, error } = await supabase
    .from("employees")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("surname", { ascending: true })
    .order("name", { ascending: true });

  raiseError(error);
  return ((data ?? []) as unknown as EmployeeRow[]).map(mapRow);
}

export async function createEmployeeRow(
  companyId: string,
  employee: Omit<Employee, "id">,
): Promise<Employee> {
  const { data, error } = await supabase
    .from("employees")
    .insert({
      company_id: companyId,
      ...toPayload(employee),
    })
    .select(COLUMNS)
    .single();

  raiseError(error);
  const created = mapRow(data as unknown as EmployeeRow);
  void logSystemNotification({
    companyId,
    category: "employee",
    severity: "success",
    title: "New Employee Added",
    message: `${created.name} ${created.surname} (${created.employeeNumber}) — ${created.department || "No department"}.`,
    actionPath: "/employees",
  });
  return created;
}

export async function updateEmployeeRow(
  companyId: string,
  employee: Employee,
): Promise<Employee> {
  const { data, error } = await supabase
    .from("employees")
    .update({
      ...toPayload(employee),
      updated_at: new Date().toISOString(),
    })
    .eq("id", employee.id)
    .eq("company_id", companyId)
    .select(COLUMNS)
    .single();

  raiseError(error);
  const updated = mapRow(data as unknown as EmployeeRow);
  void logSystemNotification({
    companyId,
    category: "employee",
    severity: "info",
    title: "Employee Profile Updated",
    message: `${updated.name} ${updated.surname} (${updated.employeeNumber}) record was updated.`,
    actionPath: "/employees",
  });
  return updated;
}

export async function deleteEmployeeRow(
  companyId: string,
  employeeId: string,
): Promise<void> {
  const { error } = await supabase
    .from("employees")
    .delete()
    .eq("id", employeeId)
    .eq("company_id", companyId);

  raiseError(error);
  void logSystemNotification({
    companyId,
    category: "employee",
    severity: "warning",
    title: "Employee Record Removed",
    message: "An employee record was permanently deleted from the directory.",
    actionPath: "/employees",
  });
}
