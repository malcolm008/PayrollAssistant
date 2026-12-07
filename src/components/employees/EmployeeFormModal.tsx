import {
  BriefcaseBusiness,
  Check,
  ClockFading,
  Home,
  IdCard,
  Loader2,
  Phone,
  User,
  UserPen,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import type { Employee, Gender } from "../../types/employees";

interface EmployeeFormModalProps {
  employee?: Employee | null;
  nextEmployeeNumber?: string;
  onClose: () => void;
  onSubmit: (employee: Employee) => Promise<void> | void;
}

interface FormState {
  employeeNumber: string;

  surname: string;
  name: string;
  gender: Gender;
  dateOfBirth: string;

  employmentType: string;
  employmentDate: string;
  department: string;
  costCode: string;
  jobTitle: string;

  email: string;
  phone: string;

  wcfNumber: string;
  nationalIdNumber: string;
  tinNumber: string;
  sdlExemption: boolean;

  residence: string;
  companyHouse: boolean;
  rentedHouseRentAmount: string;

  leaveDaysEntitled: string;

  status: "Active" | "Inactive";
}

function createEmptyForm(employeeNumber: string): FormState {
  return {
    employeeNumber,

    surname: "",
    name: "",
    gender: "Male",
    dateOfBirth: "",

    employmentType: "Full Time",
    employmentDate: "",
    department: "",
    costCode: "",
    jobTitle: "",

    email: "",
    phone: "",

    wcfNumber: "",
    nationalIdNumber: "",
    tinNumber: "",
    sdlExemption: false,

    residence: "",
    companyHouse: false,
    rentedHouseRentAmount: "",

    leaveDaysEntitled: "28",

    status: "Active",
  };
}

function employeeToForm(employee: Employee): FormState {
  return {
    employeeNumber: employee.employeeNumber,

    surname: employee.surname,
    name: employee.name,
    gender: employee.gender,
    dateOfBirth: employee.dateOfBirth,

    employmentType: employee.employmentType,
    employmentDate: employee.employmentDate ?? "",
    department: employee.department,
    costCode: employee.costCode,
    jobTitle: employee.jobTitle,

    email: employee.email,
    phone: employee.phone,

    wcfNumber: employee.wcfNumber,
    nationalIdNumber: employee.nationalIdNumber,
    tinNumber: employee.tinNumber,
    sdlExemption: employee.sdlExemption,

    residence: employee.residence,
    companyHouse: employee.companyHouse,
    rentedHouseRentAmount: String(employee.rentedHouseRentAmount ?? ""),

    leaveDaysEntitled: String(employee.leaveDaysEntitled ?? 28),

    status: employee.status,
  };
}

export default function EmployeeFormModal({
  employee,
  nextEmployeeNumber,
  onClose,
  onSubmit,
}: EmployeeFormModalProps) {
  const isEditing = Boolean(employee);

  const [form, setForm] = useState<FormState>(() =>
    employee
      ? employeeToForm(employee)
      : createEmptyForm(nextEmployeeNumber ?? ""),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = <K extends keyof FormState>(
    field: K,
    value: FormState[K],
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    if (!form.employeeNumber.trim()) {
      setError("Employee number is required.");
      return;
    }

    if (!form.surname.trim()) {
      setError("Surname is required.");
      return;
    }

    if (!form.name.trim()) {
      setError("Name is required.");
      return;
    }

    if (!form.department.trim()) {
      setError("Department is required.");
      return;
    }

    if (!form.jobTitle.trim()) {
      setError("Job title is required.");
      return;
    }

    const result: Employee = {
      id: employee?.id ?? crypto.randomUUID(),

      employeeNumber: form.employeeNumber.trim(),

      surname: form.surname.trim(),
      name: form.name.trim(),
      gender: form.gender,
      dateOfBirth: form.dateOfBirth,

      employmentType: form.employmentType,
      employmentDate: form.employmentDate,
      department: form.department.trim(),
      costCode: form.costCode.trim(),
      jobTitle: form.jobTitle.trim(),

      // Payroll fields are configured outside this form; preserve existing values or defaults
      currency: employee?.currency ?? "TZS",
      salary: employee?.salary ?? 0,
      paidOvertime: employee?.paidOvertime ?? true,
      allowances: employee?.allowances ?? [],

      email: form.email.trim(),
      phone: form.phone.trim(),

      wcfNumber: form.wcfNumber.trim(),
      nationalIdNumber: form.nationalIdNumber.trim(),
      tinNumber: form.tinNumber.trim(),
      sdlExemption: form.sdlExemption,

      residence: form.residence.trim(),
      companyHouse: form.companyHouse,
      rentedHouseRentAmount: form.companyHouse
        ? 0
        : Number(form.rentedHouseRentAmount) || 0,

      leaveDaysEntitled: Number(form.leaveDaysEntitled) || 0,

      status: form.status,
    };

    setSaving(true);
    setError("");
    try {
      await onSubmit(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save employee record.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] px-6 py-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
                <User size={17} />
              </div>

              <div>
                <h2 className="text-base font-semibold text-[var(--color-text)]">
                  {isEditing ? "Edit Employee" : "Add Employee"}
                </h2>

                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  {isEditing
                    ? "Update the employee's workforce, contact, and statutory information."
                    : "Create a new employee profile."}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)] disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="space-y-8 p-6">
            {error && (
              <div className="rounded-lg border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-sm text-[var(--color-danger)]">
                {error}
              </div>
            )}

            {/* PERSONAL INFORMATION */}
            <FormSection
              icon={<UserPen size={16} />}
              title="Personal Information"
            >
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Employee Number" required>
                  <input
                    value={form.employeeNumber}
                    onChange={(e) => update("employeeNumber", e.target.value)}
                    className={inputClass}
                    disabled={isEditing || saving}
                  />
                </Field>

                <Field label="Surname" required>
                  <input
                    value={form.surname}
                    onChange={(e) => update("surname", e.target.value)}
                    placeholder=""
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="Name" required>
                  <input
                    value={form.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder=""
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="Gender" required>
                  <select
                    value={form.gender}
                    onChange={(e) => update("gender", e.target.value as Gender)}
                    className={inputClass}
                    disabled={saving}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </Field>

                <Field label="Date of Birth">
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => update("dateOfBirth", e.target.value)}
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
              </div>
            </FormSection>

            {/* EMPLOYMENT */}
            <FormSection
              icon={<BriefcaseBusiness size={16} />}
              title="Employment"
            >
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Field label="Employment Type" required>
                  <select
                    value={form.employmentType}
                    onChange={(e) => update("employmentType", e.target.value)}
                    className={inputClass}
                    disabled={saving}
                  >
                    <option>Full Time</option>
                    <option>Part Time</option>
                    <option>Contract</option>
                    <option>Temporary</option>
                  </select>
                </Field>

                <Field label="Employment Date">
                  <input
                    type="date"
                    value={form.employmentDate}
                    onChange={(e) => update("employmentDate", e.target.value)}
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="Department" required>
                  <input
                    value={form.department}
                    onChange={(e) => update("department", e.target.value)}
                    placeholder=""
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="Cost Code">
                  <input
                    value={form.costCode}
                    onChange={(e) => update("costCode", e.target.value)}
                    placeholder=""
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="Job Title" required>
                  <input
                    value={form.jobTitle}
                    onChange={(e) => update("jobTitle", e.target.value)}
                    placeholder=""
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
              </div>
            </FormSection>

            {/* CONTACT */}
            <FormSection
              icon={<Phone size={16} />}
              title="Contact Information"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Email Address">
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => update("email", e.target.value)}
                    placeholder="employee@example.com"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="Phone Number">
                  <input
                    value={form.phone}
                    onChange={(e) => update("phone", e.target.value)}
                    placeholder="+255..."
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
              </div>
            </FormSection>

            {/* STATUTORY */}
            <FormSection
              icon={<IdCard size={16} />}
              title="Statutory Information"
            >
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Field label="WCF Number">
                  <input
                    value={form.wcfNumber}
                    onChange={(e) => update("wcfNumber", e.target.value)}
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="National ID Number">
                  <input
                    value={form.nationalIdNumber}
                    onChange={(e) =>
                      update("nationalIdNumber", e.target.value)
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <Field label="TIN Number">
                  <input
                    value={form.tinNumber}
                    onChange={(e) => update("tinNumber", e.target.value)}
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <div className="flex items-end">
                  <label className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3">
                    <input
                      type="checkbox"
                      checked={form.sdlExemption}
                      onChange={(e) =>
                        update("sdlExemption", e.target.checked)
                      }
                      className="h-4 w-4 accent-[var(--color-brand)]"
                      disabled={saving}
                    />

                    <span className="text-sm text-[var(--color-text-secondary)]">
                      SDL exempt
                    </span>
                  </label>
                </div>
              </div>
            </FormSection>

            {/* HOUSING */}
            <FormSection
              icon={<Home size={16} />}
              title="Residence & Housing"
            >
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Residence">
                  <input
                    value={form.residence}
                    onChange={(e) => update("residence", e.target.value)}
                    placeholder=""
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>

                <div className="flex items-end">
                  <label className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3">
                    <input
                      type="checkbox"
                      checked={form.companyHouse}
                      onChange={(e) =>
                        update("companyHouse", e.target.checked)
                      }
                      className="h-4 w-4 accent-[var(--color-brand)]"
                      disabled={saving}
                    />

                    <span className="text-sm text-[var(--color-text-secondary)]">
                      Stay in company house
                    </span>
                  </label>
                </div>

                {!form.companyHouse && (
                  <Field label="Rented House Rent Amount">
                    <input
                      type="number"
                      min="0"
                      value={form.rentedHouseRentAmount}
                      onChange={(e) =>
                        update("rentedHouseRentAmount", e.target.value)
                      }
                      placeholder="0"
                      className={inputClass}
                      disabled={saving}
                    />
                  </Field>
                )}
              </div>
            </FormSection>

            {/* LEAVE */}
            <FormSection icon={<ClockFading size={16} />} title="Leave">
              <div className="max-w-xs">
                <Field label="Leave Days Entitled">
                  <input
                    type="number"
                    min="0"
                    value={form.leaveDaysEntitled}
                    onChange={(e) =>
                      update("leaveDaysEntitled", e.target.value)
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
              </div>
            </FormSection>

            {/* STATUS */}
            <FormSection icon={<Check size={16} />} title="Employee Status">
              <div className="max-w-xs">
                <Field label="Status">
                  <select
                    value={form.status}
                    onChange={(e) =>
                      update(
                        "status",
                        e.target.value as "Active" | "Inactive",
                      )
                    }
                    className={inputClass}
                    disabled={saving}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </Field>
              </div>
            </FormSection>
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 flex shrink-0 items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-raised)] px-6 py-4">
            <p className="text-xs text-[var(--color-text-muted)]">
              Fields marked with * are required.
            </p>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2.5 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)] disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-lg bg-[var(--color-brand)] px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[var(--color-brand-hover)] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Check size={16} />
                )}

                {isEditing ? "Save Changes" : "Create Employee"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputClass =
  "h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-sm text-[var(--color-text)] outline-none transition-colors placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)] disabled:cursor-not-allowed disabled:opacity-60";

function FormSection({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-[var(--color-brand)] bg-[var(--color-surface-hover)] p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
          {icon}
        </div>

        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            {title}
          </h3>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-hover)] p-5">
        {children}
      </div>
    </section>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-medium text-[var(--color-text-secondary)]">
        {label}

        {required && (
          <span className="ml-1 text-[var(--color-danger)]">*</span>
        )}
      </span>

      {children}
    </label>
  );
}
