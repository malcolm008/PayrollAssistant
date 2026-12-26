import {
  AlertTriangle,
  Award,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  FileText,
  Landmark,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  WalletCards,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "../../hooks/useAuth";
import { useEmployees } from "../../hooks/useEmployees";
import { useTerminalBenefits, type TerminalBenefit } from "../../hooks/useTerminalBenefits";
import { useTerminations } from "../../hooks/useTerminations";
import { calculatePayeFromBands, round2 } from "../../lib/payrollCalculator";
import { canApproveTask } from "../../lib/permissions";
import { fetchAdvances } from "../../services/advances";
import { fetchIncomeTaxBands, resolveTaxBandsForPeriod } from "../../services/incomeTax";
import { fetchLoans } from "../../services/loans";
import { fetchPayrollInputsSnapshot } from "../../services/payrollInput";
import { fetchCompanyStatutorySettings } from "../../services/payrollRuns";
import type { Employee } from "../../types/employees";
import {
  DEFAULT_STATUTORY_SETTINGS,
  type CompanyStatutorySettings,
} from "../../types/payrollCalculation";
import type { TaxBand } from "../../types/taxBand";
import type {
  EmployeeTermination,
  TerminalBenefitCalculationMethod,
  TerminalBenefitSettlementItem,
  TerminationSettlement,
} from "../../types/termination";

const TERMINATION_REASONS = [
  "Resignation",
  "Retirement",
  "Redundancy",
  "Dismissal",
  "End of Contract",
  "Death",
  "Mutual Agreement",
  "Other",
];

interface SettlementForm {
  noticePayment: number;

  normalOtHours: number;
  normalOtAmount: number;

  sundayPublicOtHours: number;
  sundayPublicOtAmount: number;

  outstandingLeaveDays: number;
  leavePay: number;
  leaveAllowance: number;

  basicPay: number;
  houseAllowance: number;
  responsibilityAllowance: number;
  utilityAllowance: number;

  otherNonTaxableAllowance: number;
  arrears: number;
  bonus: number;

  pension: number;
  paye: number;

  salaryAdvance: number;
  outstandingLoans: number;
  otherDeduction: number;

  exchangeRate: number;
  pensionType: string;
}

const EMPTY_SETTLEMENT: SettlementForm = {
  noticePayment: 0,

  normalOtHours: 0,
  normalOtAmount: 0,

  sundayPublicOtHours: 0,
  sundayPublicOtAmount: 0,

  outstandingLeaveDays: 0,
  leavePay: 0,
  leaveAllowance: 0,

  basicPay: 0,
  houseAllowance: 0,
  responsibilityAllowance: 0,
  utilityAllowance: 0,

  otherNonTaxableAllowance: 0,
  arrears: 0,
  bonus: 0,

  pension: 0,
  paye: 0,

  salaryAdvance: 0,
  outstandingLoans: 0,
  otherDeduction: 0,

  exchangeRate: 1,
  pensionType: "",
};

function formatCurrency(amount: number, currency = "TZS") {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${currency} ${(amount || 0).toLocaleString()}`;
  }
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function getEmployeeFullName(employee: Employee) {
  return `${employee.name} ${employee.surname}`.trim();
}

function getEmploymentDate(employee: Employee) {
  const employeeWithDate = employee as Employee & {
    employmentDate?: string;
  };
  return employeeWithDate.employmentDate || "";
}

function calculateYearsOfService(
  employmentDate: string,
  terminationDate: string,
): number {
  if (!employmentDate || !terminationDate) return 0;
  const start = new Date(employmentDate).getTime();
  const end = new Date(terminationDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  return round2((end - start) / (365.25 * 24 * 60 * 60 * 1000));
}

function formatBenefitMethodBadge(
  method: TerminalBenefitCalculationMethod,
  defaultValue: number,
  currency: string,
): string {
  switch (method) {
    case "fixed":
      return `Fixed ${formatCurrency(defaultValue, currency)}`;
    case "percent_basic":
      return `${defaultValue}% of Basic`;
    case "days_basic":
      return `${defaultValue} days basic`;
    case "years_of_service":
      return `${formatCurrency(defaultValue, currency)} / yr`;
    default:
      return "Manual";
  }
}

function computeTerminalBenefitAmount(
  benefit: TerminalBenefit,
  basicPay: number,
  yearsOfService: number,
): number {
  const val = Number(benefit.defaultValue || 0);
  switch (benefit.calculationMethod) {
    case "fixed":
      return round2(Math.max(0, val));
    case "percent_basic":
      return round2(Math.max(0, basicPay * (val / 100)));
    case "days_basic":
      return round2(Math.max(0, (basicPay / 26) * val));
    case "years_of_service":
      return round2(Math.max(0, val * yearsOfService));
    default:
      return round2(Math.max(0, val));
  }
}

function buildBenefitItemsFromCatalog(
  activeBenefits: TerminalBenefit[],
  basicPay: number,
  yearsOfService: number,
  decisions: Record<string, { included?: boolean; amount?: number }>,
): TerminalBenefitSettlementItem[] {
  return activeBenefits.map((benefit) => {
    const decision = decisions[benefit.id];
    const computed = computeTerminalBenefitAmount(
      benefit,
      basicPay,
      yearsOfService,
    );

    return {
      benefitId:         benefit.id,
      picklistItemId:    benefit.picklistItemId,
      name:              benefit.name,
      description:       benefit.description,
      calculationMethod: benefit.calculationMethod,
      defaultValue:      benefit.defaultValue,
      taxable:           benefit.taxable,
      pensionable:       benefit.pensionable,
      included:          decision?.included ?? true,
      amount:            decision?.amount !== undefined ? decision.amount : computed,
    };
  });
}

function resolveEmployeePensionRate(
  scheme: string,
  statutory: CompanyStatutorySettings,
): number {
  switch (scheme.trim().toUpperCase()) {
    case "NSSF":
      return statutory.nssfEmployeePercent;
    case "PSSSF":
      return statutory.psssfEmployeePercent;
    case "ZSSF":
      return statutory.zssfEmployeePercent;
    default:
      return statutory.otherEmployeePercent;
  }
}

function getInitialSettlement(employee: Employee): SettlementForm {
  return {
    ...EMPTY_SETTLEMENT,
    basicPay: employee.salary || 0,
  };
}

function SectionHeader({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
          {icon}
        </div>

        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text)]">
            {title}
          </h2>

          {description && (
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              {description}
            </p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

function FieldLabel({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
      {children}

      {required && <span className="ml-1 text-[var(--color-danger)]">*</span>}
    </label>
  );
}

function ReadonlyField({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>

      <div className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 text-sm text-[var(--color-text)]">
        {icon && (
          <span className="text-[var(--color-text-muted)]">{icon}</span>
        )}

        <span className={value ? "" : "text-[var(--color-text-muted)]"}>
          {value || "—"}
        </span>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  prefix,
  step = "0.01",
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  step?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>

      <div className="flex overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] transition-colors focus-within:border-[var(--color-brand)]">
        {prefix && (
          <span className="flex items-center border-r border-[var(--color-border)] px-3 text-xs text-[var(--color-text-muted)]">
            {prefix}
          </span>
        )}

        <input
          type="number"
          min="0"
          step={step}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value) || 0)}
          className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-[var(--color-text)] outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>

      <div className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-10 w-full appearance-none rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 pr-9 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
        >
          {placeholder && <option value="">{placeholder}</option>}

          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
        />
      </div>
    </div>
  );
}

function SummaryMetric({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        emphasis
          ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]"
          : "border-[var(--color-border)] bg-[var(--color-surface-raised)]"
      }`}
    >
      <p className="text-xs text-[var(--color-text-muted)]">{label}</p>

      <p
        className={`mt-1.5 text-lg font-semibold ${
          emphasis ? "text-[var(--color-brand)]" : "text-[var(--color-text)]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function SlipRow({
  label,
  value,
  currency,
  strong = false,
  tag,
}: {
  label: string;
  value: number;
  currency: string;
  strong?: boolean;
  tag?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span
        className={
          strong
            ? "font-semibold text-[var(--color-text)]"
            : "text-[var(--color-text-secondary)]"
        }
      >
        {label}
        {tag && (
          <span className="ml-2 rounded bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)]">
            {tag}
          </span>
        )}
      </span>

      <span
        className={
          strong
            ? "font-semibold text-[var(--color-text)]"
            : "text-[var(--color-text)]"
        }
      >
        {formatCurrency(value, currency)}
      </span>
    </div>
  );
}

function TerminalSlipModal({
  employeeNumber,
  employeeName,
  department,
  terminationDate,
  yearsOfService,
  reason,
  settlement,
  terminalBenefits,
  currency,
  onClose,
}: {
  employeeNumber: string;
  employeeName: string;
  department: string;
  terminationDate: string;
  yearsOfService: number;
  reason: string;
  settlement: SettlementForm;
  terminalBenefits: TerminalBenefitSettlementItem[];
  currency: string;
  onClose: () => void;
}) {
  const includedBenefits = terminalBenefits.filter((b) => b.included);
  const terminalBenefitsTotal = includedBenefits.reduce(
    (sum, b) => sum + Number(b.amount || 0),
    0,
  );
  const taxableTerminalBenefits = includedBenefits.reduce(
    (sum, b) => sum + (b.taxable ? Number(b.amount || 0) : 0),
    0,
  );

  const grossPay =
    settlement.basicPay +
    settlement.houseAllowance +
    settlement.responsibilityAllowance +
    settlement.utilityAllowance +
    settlement.noticePayment +
    settlement.normalOtAmount +
    settlement.sundayPublicOtAmount +
    settlement.leavePay +
    settlement.leaveAllowance +
    settlement.otherNonTaxableAllowance +
    settlement.arrears +
    settlement.bonus +
    terminalBenefitsTotal;

  const taxableGross =
    settlement.basicPay +
    settlement.houseAllowance +
    settlement.responsibilityAllowance +
    settlement.utilityAllowance +
    settlement.noticePayment +
    settlement.normalOtAmount +
    settlement.sundayPublicOtAmount +
    settlement.leavePay +
    settlement.arrears +
    settlement.bonus +
    taxableTerminalBenefits;

  const totalDeduction =
    settlement.pension +
    settlement.paye +
    settlement.salaryAdvance +
    settlement.outstandingLoans +
    settlement.otherDeduction;

  const takeHome = grossPay - totalDeduction;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text)]">
              Terminal Benefit Slip
            </h2>

            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Preview of the employee&apos;s final settlement including configured
              terminal benefits
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={19} />
          </button>
        </div>

        <div className="max-h-[calc(92vh-75px)] overflow-y-auto p-6">
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)]">
            <div className="border-b border-[var(--color-border)] p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-brand)]">
                Payroll Assistant
              </p>

              <h1 className="mt-2 text-xl font-semibold text-[var(--color-text)]">
                Terminal Benefit Statement
              </h1>

              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                Employee termination settlement
              </p>
            </div>

            <div className="grid gap-4 border-b border-[var(--color-border)] p-6 sm:grid-cols-2 lg:grid-cols-5">
              <ReadonlyField label="Employee Number" value={employeeNumber} />
              <ReadonlyField label="Employee Name" value={employeeName} />
              <ReadonlyField label="Department" value={department} />
              <ReadonlyField label="Termination Date" value={terminationDate} />
              <ReadonlyField
                label="Service Length"
                value={`${yearsOfService.toFixed(2)} yrs`}
              />
            </div>

            <div className="grid gap-6 p-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
                  Earnings &amp; Terminal Benefits
                </h3>

                <div className="space-y-2">
                  <SlipRow
                    label="Basic Pay"
                    value={settlement.basicPay}
                    currency={currency}
                  />
                  <SlipRow
                    label="House Allowance"
                    value={settlement.houseAllowance}
                    currency={currency}
                  />
                  <SlipRow
                    label="Responsibility"
                    value={settlement.responsibilityAllowance}
                    currency={currency}
                  />
                  <SlipRow
                    label="Utility"
                    value={settlement.utilityAllowance}
                    currency={currency}
                  />
                  <SlipRow
                    label="Notice Payment"
                    value={settlement.noticePayment}
                    currency={currency}
                  />
                  <SlipRow
                    label="Normal Overtime"
                    value={settlement.normalOtAmount}
                    currency={currency}
                  />
                  <SlipRow
                    label="Public Holiday Overtime"
                    value={settlement.sundayPublicOtAmount}
                    currency={currency}
                  />
                  <SlipRow
                    label="Leave Pay"
                    value={settlement.leavePay}
                    currency={currency}
                  />
                  <SlipRow
                    label="Leave Allowance"
                    value={settlement.leaveAllowance}
                    currency={currency}
                  />
                  <SlipRow
                    label="Arrears"
                    value={settlement.arrears}
                    currency={currency}
                  />
                  <SlipRow
                    label="Bonus"
                    value={settlement.bonus}
                    currency={currency}
                  />
                  <SlipRow
                    label="Other Non-Taxable Payment"
                    value={settlement.otherNonTaxableAllowance}
                    currency={currency}
                  />

                  {includedBenefits.length > 0 && (
                    <div className="mt-3 border-t border-[var(--color-border)] pt-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-brand)]">
                        Dashboard Terminal Benefits
                      </p>
                      <div className="space-y-1.5">
                        {includedBenefits.map((benefit) => (
                          <SlipRow
                            key={benefit.benefitId}
                            label={benefit.name}
                            value={benefit.amount}
                            currency={currency}
                            tag={benefit.taxable ? "Taxable" : "Non-Taxable"}
                          />
                        ))}
                      </div>
                      <div className="mt-2 border-t border-[var(--color-border)]/60 pt-2">
                        <SlipRow
                          label="Terminal Benefits Subtotal"
                          value={terminalBenefitsTotal}
                          currency={currency}
                          strong
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
                  Deductions
                </h3>

                <div className="space-y-2">
                  <SlipRow
                    label="Pension"
                    value={settlement.pension}
                    currency={currency}
                  />
                  <SlipRow
                    label="PAYE"
                    value={settlement.paye}
                    currency={currency}
                  />
                  <SlipRow
                    label="Salary Advance"
                    value={settlement.salaryAdvance}
                    currency={currency}
                  />
                  <SlipRow
                    label="Outstanding Loans"
                    value={settlement.outstandingLoans}
                    currency={currency}
                  />
                  <SlipRow
                    label="Other Deduction"
                    value={settlement.otherDeduction}
                    currency={currency}
                  />

                  <div className="mt-4 border-t border-[var(--color-border)] pt-3">
                    <SlipRow
                      label="Total Deduction"
                      value={totalDeduction}
                      currency={currency}
                      strong
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-3 border-t border-[var(--color-border)] bg-[var(--color-brand-soft)] p-6 sm:grid-cols-3">
              <SummaryMetric
                label="Gross Pay"
                value={formatCurrency(grossPay, currency)}
              />
              <SummaryMetric
                label="Taxable Gross"
                value={formatCurrency(taxableGross, currency)}
              />
              <SummaryMetric
                label="Take Home"
                value={formatCurrency(takeHome, currency)}
                emphasis
              />
            </div>

            <div className="border-t border-[var(--color-border)] p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Termination Reason
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--color-text)]">
                    {reason || "—"}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Pension Type
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--color-text)]">
                    {settlement.pensionType || "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface-hover)]"
            >
              <FileText size={16} />
              Print Slip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function EmployeeTerminationPage() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;
  const canApproveTermination = canApproveTask(user, "termination");

  const { employees, updateEmployee } = useEmployees();
  const {
    benefits: dashboardTerminalBenefits,
    loading: loadingBenefits,
  } = useTerminalBenefits();
  const {
    terminations,
    addTermination,
    approveTermination,
    rejectTermination,
    getTermination,
    deleteTermination,
  } = useTerminations();

  const [statutorySettings, setStatutorySettings] =
    useState<CompanyStatutorySettings>(DEFAULT_STATUTORY_SETTINGS);
  const [taxBands, setTaxBands] = useState<TaxBand[]>([]);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;

    async function loadRules() {
      const [statRes, taxRes] = await Promise.allSettled([
        fetchCompanyStatutorySettings(companyId!),
        fetchIncomeTaxBands(companyId!),
      ]);

      if (cancelled) return;
      if (statRes.status === "fulfilled") {
        setStatutorySettings(statRes.value);
      }
      if (taxRes.status === "fulfilled") {
        setTaxBands(resolveTaxBandsForPeriod(taxRes.value, null).bands);
      }
    }

    void loadRules();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const activeCatalogBenefits = useMemo(
    () => dashboardTerminalBenefits.filter((b) => b.active),
    [dashboardTerminalBenefits],
  );

  const [search, setSearch] = useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [terminationDate, setTerminationDate] = useState(getToday());
  const [reason, setReason] = useState("");
  const [settlement, setSettlement] = useState<SettlementForm>(EMPTY_SETTLEMENT);
  const [benefitDecisions, setBenefitDecisions] = useState<
    Record<string, { included?: boolean; amount?: number }>
  >({});

  const [showEmployeeList, setShowEmployeeList] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [historySlip, setHistorySlip] = useState<EmployeeTermination | null>(
    null,
  );
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selectedEmployee = useMemo(
    () =>
      employees.find((employee) => employee.id === selectedEmployeeId) ?? null,
    [employees, selectedEmployeeId],
  );

  const yearsOfService = useMemo(
    () =>
      selectedEmployee
        ? calculateYearsOfService(
            getEmploymentDate(selectedEmployee),
            terminationDate,
          )
        : 0,
    [selectedEmployee, terminationDate],
  );

  const benefitItems = useMemo(
    () =>
      selectedEmployee
        ? buildBenefitItemsFromCatalog(
            activeCatalogBenefits,
            settlement.basicPay,
            yearsOfService,
            benefitDecisions,
          )
        : [],
    [
      selectedEmployee,
      activeCatalogBenefits,
      settlement.basicPay,
      yearsOfService,
      benefitDecisions,
    ],
  );

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return employees.filter((employee) => employee.status === "Active");
    }

    return employees.filter((employee) => {
      if (employee.status !== "Active") return false;
      const fullName = getEmployeeFullName(employee).toLowerCase();
      return (
        fullName.includes(query) ||
        employee.employeeNumber.toLowerCase().includes(query) ||
        employee.department.toLowerCase().includes(query) ||
        employee.costCode.toLowerCase().includes(query) ||
        employee.jobTitle.toLowerCase().includes(query)
      );
    });
  }, [employees, search]);

  const currency = selectedEmployee?.currency || "TZS";

  const includedBenefits = useMemo(
    () => benefitItems.filter((item) => item.included),
    [benefitItems],
  );

  const terminalBenefitsTotal = useMemo(
    () =>
      round2(
        includedBenefits.reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0,
        ),
      ),
    [includedBenefits],
  );

  const taxableTerminalBenefitsTotal = useMemo(
    () =>
      round2(
        includedBenefits.reduce(
          (sum, item) => sum + (item.taxable ? Number(item.amount || 0) : 0),
          0,
        ),
      ),
    [includedBenefits],
  );

  const pensionableTerminalBenefitsTotal = useMemo(
    () =>
      round2(
        includedBenefits.reduce(
          (sum, item) =>
            sum + (item.pensionable ? Number(item.amount || 0) : 0),
          0,
        ),
      ),
    [includedBenefits],
  );

  const grossPay = round2(
    settlement.basicPay +
      settlement.houseAllowance +
      settlement.responsibilityAllowance +
      settlement.utilityAllowance +
      settlement.noticePayment +
      settlement.normalOtAmount +
      settlement.sundayPublicOtAmount +
      settlement.leavePay +
      settlement.leaveAllowance +
      settlement.otherNonTaxableAllowance +
      settlement.arrears +
      settlement.bonus +
      terminalBenefitsTotal,
  );

  const taxableGross = round2(
    settlement.basicPay +
      settlement.houseAllowance +
      settlement.responsibilityAllowance +
      settlement.utilityAllowance +
      settlement.noticePayment +
      settlement.normalOtAmount +
      settlement.sundayPublicOtAmount +
      settlement.leavePay +
      settlement.arrears +
      settlement.bonus +
      taxableTerminalBenefitsTotal,
  );

  const totalDeduction = round2(
    settlement.pension +
      settlement.paye +
      settlement.salaryAdvance +
      settlement.outstandingLoans +
      settlement.otherDeduction,
  );

  const takeHome = round2(grossPay - totalDeduction);

  const updateSettlement = (
    field: keyof SettlementForm,
    value: number | string,
  ) => {
    setSettlement((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const toggleBenefitIncluded = (benefitId: string) => {
    setBenefitDecisions((current) => {
      const existing = current[benefitId];
      const currentIncluded = existing?.included ?? true;
      return {
        ...current,
        [benefitId]: {
          ...existing,
          included: !currentIncluded,
        },
      };
    });
  };

  const updateBenefitAmount = (benefitId: string, amount: number) => {
    setBenefitDecisions((current) => ({
      ...current,
      [benefitId]: {
        ...current[benefitId],
        amount: Math.max(0, amount),
      },
    }));
  };

  const recalculateFromDashboardRules = () => {
    if (!selectedEmployee) return;
    setBenefitDecisions((current) => {
      const next: Record<string, { included?: boolean; amount?: number }> = {};
      for (const [id, entry] of Object.entries(current)) {
        next[id] = { included: entry.included };
      }
      return next;
    });
  };

  const autoCalculateStatutoryDeductions = () => {
    const scheme = settlement.pensionType || "NSSF";
    const pensionRate = resolveEmployeePensionRate(scheme, statutorySettings);
    const pensionBase = Math.max(
      0,
      settlement.basicPay + pensionableTerminalBenefitsTotal,
    );
    const pension = settlement.pensionType
      ? round2(pensionBase * (pensionRate / 100))
      : 0;
    const chargeableIncome = Math.max(0, taxableGross - pension);
    const paye = calculatePayeFromBands(chargeableIncome, taxBands).tax;

    setSettlement((current) => ({
      ...current,
      pension,
      paye,
    }));
  };

  const selectEmployee = async (employee: Employee) => {
    setSelectedEmployeeId(employee.id);
    setSearch(getEmployeeFullName(employee));
    const initial = getInitialSettlement(employee);
    setSettlement(initial);
    setBenefitDecisions({});
    setReason("");
    setError("");
    setMessage("");
    setShowEmployeeList(false);

    if (!companyId) return;

    const [inputsRes, loansRes, advancesRes] = await Promise.allSettled([
      fetchPayrollInputsSnapshot(companyId, null),
      fetchLoans(companyId),
      fetchAdvances(companyId),
    ]);

    let nextBasic = initial.basicPay;
    let nextPensionType = "";
    let nextLoans = 0;
    let nextAdvances = 0;

    if (inputsRes.status === "fulfilled") {
      const profile = inputsRes.value.profiles.find(
        (p) => p.employeeId === employee.id,
      );
      if (profile) {
        if (profile.basicSalary > 0) nextBasic = profile.basicSalary;
        if (profile.pensionMember && profile.pensionScheme) {
          nextPensionType = profile.pensionScheme;
        }
      }
    }

    if (loansRes.status === "fulfilled") {
      nextLoans = loansRes.value
        .filter(
          (l) =>
            (l.employeeId === employee.id ||
              l.employeeNumber === employee.employeeNumber) &&
            (l.status === "Active" || l.status === "Approved") &&
            l.totalRepayable > l.recoveredAmount,
        )
        .reduce((sum, l) => sum + Math.max(0, l.totalRepayable - l.recoveredAmount), 0);
    }

    if (advancesRes.status === "fulfilled") {
      nextAdvances = advancesRes.value
        .filter(
          (a) =>
            a.employeeNumber === employee.employeeNumber &&
            (a.status === "Approved" || a.status === "Paid") &&
            a.amount > a.recovered,
        )
        .reduce((sum, a) => sum + Math.max(0, a.amount - a.recovered), 0);
    }

    setSettlement((curr) => ({
      ...curr,
      basicPay:         nextBasic,
      pensionType:      nextPensionType || curr.pensionType,
      outstandingLoans: round2(nextLoans),
      salaryAdvance:    round2(nextAdvances),
    }));
  };

  const clearEmployee = () => {
    setSelectedEmployeeId("");
    setSearch("");
    setSettlement(EMPTY_SETTLEMENT);
    setBenefitDecisions({});
    setReason("");
    setError("");
    setMessage("");
  };

  const validateTermination = () => {
    if (!selectedEmployee) {
      setError("Please select an employee first.");
      return false;
    }

    if (selectedEmployee.status !== "Active") {
      setError(
        "This employee is already inactive and cannot be terminated again.",
      );
      return false;
    }

    if (!terminationDate) {
      setError("Please enter a termination date.");
      return false;
    }

    if (!reason) {
      setError("Please select a termination reason.");
      return false;
    }

    if (terminationDate < getEmploymentDate(selectedEmployee)) {
      setError(
        "Termination date cannot be earlier than the employment date.",
      );
      return false;
    }

    return true;
  };

  const handlePreview = () => {
    setError("");
    setMessage("");
    if (!validateTermination()) return;
    setShowPreview(true);
  };

  const handlePerformTermination = () => {
    setError("");
    setMessage("");
    if (!validateTermination() || !selectedEmployee) return;

    const existingTermination = getTermination(selectedEmployee.id);
    if (existingTermination) {
      setError(
        `A termination record (${existingTermination.status ?? "Completed"}) already exists for this employee.`,
      );
      return;
    }

    setShowConfirmation(true);
  };

  const confirmTermination = async () => {
    const employee = selectedEmployee;
    if (!employee || submitting) return;

    setSubmitting(true);
    setError("");
    try {
      const settlementRecord: TerminationSettlement = {
        ...settlement,
        terminalBenefits: benefitItems,
        terminalBenefitsTotal,
        grossPay,
        taxableGross,
        totalDeduction,
        takeHome,
      };

      const nowIso = new Date().toISOString();
      const status = canApproveTermination ? "Completed" : "Pending Approval";

      const termination: EmployeeTermination = {
        id:              crypto.randomUUID(),
        companyId:       companyId ?? undefined,
        employeeId:      employee.id,
        employeeNumber:  employee.employeeNumber,
        employeeName:    getEmployeeFullName(employee),
        department:      employee.department,
        costCode:        employee.costCode,
        employmentDate:  getEmploymentDate(employee),
        terminationDate,
        yearsOfService,
        reason,
        status,
        submittedBy:     user?.name,
        approvedBy:      canApproveTermination ? user?.name : undefined,
        approvedAt:      canApproveTermination ? nowIso : undefined,
        settlement:      settlementRecord,
        terminatedAt:    nowIso,
      };

      await addTermination(termination);

      if (canApproveTermination) {
        updateEmployee({
          ...employee,
          status: "Inactive",
        });
      }

      setShowConfirmation(false);
      setMessage(
        canApproveTermination
          ? `${getEmployeeFullName(employee)} has been terminated with ${includedBenefits.length} terminal benefit item(s).`
          : `${getEmployeeFullName(employee)}'s termination settlement was submitted for approval.`,
      );
      clearEmployee();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save termination.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveRecord = async (record: EmployeeTermination) => {
    setError("");
    setMessage("");
    try {
      await approveTermination(record.id, user?.name);
      const emp = employees.find((e) => e.id === record.employeeId);
      if (emp && emp.status !== "Inactive") {
        updateEmployee({ ...emp, status: "Inactive" });
      }
      setMessage(`Termination for ${record.employeeName} approved.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve termination.",
      );
    }
  };

  const handleRejectRecord = async (record: EmployeeTermination) => {
    setError("");
    setMessage("");
    try {
      await rejectTermination(
        record.id,
        "Rejected during review.",
        user?.name,
      );
      setMessage(`Termination request for ${record.employeeName} rejected.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reject termination.",
      );
    }
  };

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text)]">
      <div className="mx-auto max-w-[1600px] space-y-5 p-5 lg:p-6">
        {/* Page Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <BriefcaseBusiness size={21} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text)]">
                  Employee Termination
                </h1>

                <span className="rounded-full border border-[var(--color-border)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Terminal Settlement
                </span>

                <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                  {loadingBenefits
                    ? "Syncing benefits..."
                    : `${activeCatalogBenefits.length} Terminal Benefit Rule(s)`}
                </span>
              </div>
            </div>
          </div>

          {selectedEmployee && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
              <span className="text-xs text-[var(--color-text-muted)]">
                Employee
              </span>
              <span className="text-sm font-semibold text-[var(--color-brand)]">
                {selectedEmployee.employeeNumber}
              </span>
            </div>
          )}
        </div>

        {/* Alerts */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3">
            <AlertTriangle
              size={18}
              className="mt-0.5 shrink-0 text-[var(--color-danger)]"
            />
            <p className="text-sm text-[var(--color-text)]">{error}</p>
            <button
              type="button"
              onClick={() => setError("")}
              className="ml-auto text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {message && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3">
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0 text-[var(--color-success)]"
            />
            <p className="text-sm text-[var(--color-text)]">{message}</p>
            <button
              type="button"
              onClick={() => setMessage("")}
              className="ml-auto text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Employee Search */}
        <section className="overflow-visible rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
          <SectionHeader icon={<Search size={18} />} title="Find Employee" />

          <div className="relative p-5">
            <div className="relative max-w-2xl">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />

              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setShowEmployeeList(true);

                  if (!event.target.value) {
                    setSelectedEmployeeId("");
                    setSettlement(EMPTY_SETTLEMENT);
                    setBenefitDecisions({});
                  }
                }}
                onFocus={() => setShowEmployeeList(true)}
                placeholder="Search employee number, name, department, cost code..."
                className="h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] pl-10 pr-10 text-sm text-[var(--color-text)] outline-none placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)]"
              />

              {search && (
                <button
                  type="button"
                  onClick={clearEmployee}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                >
                  <X size={17} />
                </button>
              )}

              {showEmployeeList && (
                <>
                  <button
                    type="button"
                    aria-label="Close employee results"
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setShowEmployeeList(false)}
                  />

                  <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 max-h-80 overflow-y-auto rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-1 shadow-2xl">
                    {filteredEmployees.length === 0 ? (
                      <div className="px-4 py-8 text-center">
                        <UserRound
                          size={24}
                          className="mx-auto text-[var(--color-text-muted)]"
                        />
                        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                          No active employees found.
                        </p>
                      </div>
                    ) : (
                      filteredEmployees.map((employee) => (
                        <button
                          key={employee.id}
                          type="button"
                          onClick={() => void selectEmployee(employee)}
                          className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-[var(--color-surface-hover)]"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-xs font-semibold text-[var(--color-brand)]">
                            {employee.name.charAt(0).toUpperCase()}
                            {employee.surname.charAt(0).toUpperCase()}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium text-[var(--color-text)]">
                                {getEmployeeFullName(employee)}
                              </p>
                              <span className="text-xs text-[var(--color-brand)]">
                                {employee.employeeNumber}
                              </span>
                            </div>

                            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                              {employee.department} • {employee.jobTitle} •{" "}
                              {employee.costCode}
                            </p>
                          </div>

                          <ChevronDown
                            size={15}
                            className="-rotate-90 text-[var(--color-text-muted)]"
                          />
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {selectedEmployee ? (
          <>
            {/* Employee Information */}
            <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <SectionHeader
                icon={<UserRound size={18} />}
                title="Employee Information"
                description="Employee details retrieved from the employee register."
              />

              <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <ReadonlyField
                  label="Payroll Number"
                  value={selectedEmployee.employeeNumber}
                />
                <ReadonlyField label="First Name" value={selectedEmployee.name} />
                <ReadonlyField
                  label="Last Name"
                  value={selectedEmployee.surname}
                />
                <ReadonlyField
                  label="Department"
                  value={selectedEmployee.department}
                />
                <ReadonlyField
                  label="Cost Code"
                  value={selectedEmployee.costCode}
                />
                <ReadonlyField
                  label="Job Title"
                  value={selectedEmployee.jobTitle}
                />
                <ReadonlyField
                  label="Employment Date"
                  value={getEmploymentDate(selectedEmployee)}
                  icon={<CalendarDays size={15} />}
                />
                <ReadonlyField
                  label="Completed Service"
                  value={`${yearsOfService.toFixed(2)} years`}
                  icon={<Clock3 size={15} />}
                />
              </div>
            </section>

            {/* Termination Details */}
            <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <SectionHeader
                icon={<CalendarDays size={18} />}
                title="Termination Details"
                description="Enter the information that triggers the final settlement."
              />

              <div className="grid gap-4 p-5 md:grid-cols-3">
                <div>
                  <FieldLabel required>Termination Date</FieldLabel>

                  <input
                    type="date"
                    value={terminationDate}
                    min={getEmploymentDate(selectedEmployee)}
                    onChange={(event) => setTerminationDate(event.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />
                </div>

                <SelectField
                  label="Reason"
                  value={reason}
                  onChange={setReason}
                  options={TERMINATION_REASONS}
                  placeholder="Select termination reason"
                />

                <SelectField
                  label="Pension Type"
                  value={settlement.pensionType}
                  onChange={(value) => updateSettlement("pensionType", value)}
                  options={["NSSF", "PSSSF", "ZSSF", "Other"]}
                  placeholder="Select pension type"
                />
              </div>
            </section>

            {/* Terminal Benefits from Dashboard System Administration */}
            <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <SectionHeader
                icon={<Award size={18} />}
                title="Terminal Benefits (System Administration)"
                description="Active terminal benefits configured in Dashboard are calculated using each rule and added to the final settlement."
                action={
                  <button
                    type="button"
                    onClick={recalculateFromDashboardRules}
                    disabled={benefitItems.length === 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)] disabled:opacity-50"
                  >
                    <RefreshCw size={13} />
                    Recalculate Rules
                  </button>
                }
              />

              {benefitItems.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-[var(--color-text-muted)]">
                  No active Terminal Benefits configured in{" "}
                  <strong className="text-[var(--color-text-secondary)]">
                    Dashboard → System Administration → Terminal Benefits
                  </strong>
                  . Any benefits added there will appear here automatically.
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-border)]">
                  {benefitItems.map((item) => (
                    <div
                      key={item.benefitId}
                      className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                        !item.included ? "opacity-55" : ""
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={item.included}
                          onChange={() => toggleBenefitIncluded(item.benefitId)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-brand)]"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-[var(--color-text)]">
                              {item.name}
                            </span>

                            <span className="rounded bg-[var(--color-surface-raised)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-secondary)]">
                              {formatBenefitMethodBadge(
                                item.calculationMethod,
                                item.defaultValue,
                                currency,
                              )}
                            </span>

                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                                item.taxable
                                  ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                                  : "bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]"
                              }`}
                            >
                              {item.taxable ? "Taxable" : "Non-Taxable"}
                            </span>

                            {item.pensionable && (
                              <span className="rounded bg-[var(--color-info)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--color-info)]">
                                Pensionable
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </label>

                      <div className="w-full sm:w-56">
                        <div className="flex overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] focus-within:border-[var(--color-brand)]">
                          <span className="flex items-center border-r border-[var(--color-border)] px-3 text-xs text-[var(--color-text-muted)]">
                            {currency}
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={!item.included}
                            value={item.amount}
                            onChange={(event) =>
                              updateBenefitAmount(
                                item.benefitId,
                                Number(event.target.value) || 0,
                              )
                            }
                            className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-[var(--color-text)] outline-none disabled:cursor-not-allowed"
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between bg-[var(--color-surface-raised)] px-5 py-3 text-sm">
                    <span className="font-medium text-[var(--color-text-secondary)]">
                      Total Terminal Benefits ({includedBenefits.length} included)
                    </span>
                    <span className="font-semibold text-[var(--color-brand)]">
                      {formatCurrency(terminalBenefitsTotal, currency)}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Settlement */}
            <div className="grid gap-5 xl:grid-cols-2">
              {/* Earnings */}
              <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                <SectionHeader
                  icon={<WalletCards size={18} />}
                  title="Terminal Earnings"
                  description="Salary, notice, leave, overtime, and allowances in final settlement."
                />

                <div className="grid gap-4 p-5 sm:grid-cols-2">
                  <NumberField
                    label="Basic Pay"
                    value={settlement.basicPay}
                    onChange={(value) => updateSettlement("basicPay", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="1 Month Notice Payment"
                    value={settlement.noticePayment}
                    onChange={(value) => updateSettlement("noticePayment", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="Normal OT Hours"
                    value={settlement.normalOtHours}
                    onChange={(value) => updateSettlement("normalOtHours", value)}
                    step="0.5"
                  />
                  <NumberField
                    label="Normal OT Amount"
                    value={settlement.normalOtAmount}
                    onChange={(value) =>
                      updateSettlement("normalOtAmount", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Sundays / Public Holiday OT Hours"
                    value={settlement.sundayPublicOtHours}
                    onChange={(value) =>
                      updateSettlement("sundayPublicOtHours", value)
                    }
                    step="0.5"
                  />
                  <NumberField
                    label="Public OT Amount"
                    value={settlement.sundayPublicOtAmount}
                    onChange={(value) =>
                      updateSettlement("sundayPublicOtAmount", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Outstanding Leave Days"
                    value={settlement.outstandingLeaveDays}
                    onChange={(value) =>
                      updateSettlement("outstandingLeaveDays", value)
                    }
                    step="0.5"
                  />
                  <NumberField
                    label="Leave Pay"
                    value={settlement.leavePay}
                    onChange={(value) => updateSettlement("leavePay", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="Leave Allowance"
                    value={settlement.leaveAllowance}
                    onChange={(value) =>
                      updateSettlement("leaveAllowance", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="House Allowance"
                    value={settlement.houseAllowance}
                    onChange={(value) =>
                      updateSettlement("houseAllowance", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Responsibility Allowance"
                    value={settlement.responsibilityAllowance}
                    onChange={(value) =>
                      updateSettlement("responsibilityAllowance", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Utility Allowance"
                    value={settlement.utilityAllowance}
                    onChange={(value) =>
                      updateSettlement("utilityAllowance", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Other Non-Taxable Payment"
                    value={settlement.otherNonTaxableAllowance}
                    onChange={(value) =>
                      updateSettlement("otherNonTaxableAllowance", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Arrears"
                    value={settlement.arrears}
                    onChange={(value) => updateSettlement("arrears", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="Bonus"
                    value={settlement.bonus}
                    onChange={(value) => updateSettlement("bonus", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="Exchange Rate"
                    value={settlement.exchangeRate}
                    onChange={(value) => updateSettlement("exchangeRate", value)}
                  />
                </div>
              </section>

              {/* Deductions */}
              <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                <SectionHeader
                  icon={<Landmark size={18} />}
                  title="Terminal Deductions"
                  description="Statutory and outstanding balance deductions."
                  action={
                    <button
                      type="button"
                      onClick={autoCalculateStatutoryDeductions}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-brand)] transition-colors hover:bg-[var(--color-brand-soft)]"
                    >
                      <Calculator size={13} />
                      Calculate Pension &amp; PAYE
                    </button>
                  }
                />

                <div className="grid gap-4 p-5 sm:grid-cols-2">
                  <NumberField
                    label="Pension"
                    value={settlement.pension}
                    onChange={(value) => updateSettlement("pension", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="PAYE"
                    value={settlement.paye}
                    onChange={(value) => updateSettlement("paye", value)}
                    prefix={currency}
                  />
                  <NumberField
                    label="Salary Advance"
                    value={settlement.salaryAdvance}
                    onChange={(value) =>
                      updateSettlement("salaryAdvance", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Outstanding Loans"
                    value={settlement.outstandingLoans}
                    onChange={(value) =>
                      updateSettlement("outstandingLoans", value)
                    }
                    prefix={currency}
                  />
                  <NumberField
                    label="Any Other Deduction"
                    value={settlement.otherDeduction}
                    onChange={(value) =>
                      updateSettlement("otherDeduction", value)
                    }
                    prefix={currency}
                  />
                </div>

                {/* Deduction summary */}
                <div className="mx-5 mb-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-[var(--color-text-secondary)]">
                      Total Deduction
                    </span>

                    <span className="text-base font-semibold text-[var(--color-danger)]">
                      {formatCurrency(totalDeduction, currency)}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            {/* Settlement Summary */}
            <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <SectionHeader
                icon={<CircleDollarSign size={18} />}
                title="Final Settlement"
                description="Combined summary of salary earnings, Dashboard terminal benefits, and deductions."
              />

              <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-5">
                <SummaryMetric
                  label="Terminal Benefits"
                  value={formatCurrency(terminalBenefitsTotal, currency)}
                />
                <SummaryMetric
                  label="Gross Pay"
                  value={formatCurrency(grossPay, currency)}
                />
                <SummaryMetric
                  label="Taxable Gross"
                  value={formatCurrency(taxableGross, currency)}
                />
                <SummaryMetric
                  label="Total Deduction"
                  value={formatCurrency(totalDeduction, currency)}
                />
                <SummaryMetric
                  label="Take Home"
                  value={formatCurrency(takeHome, currency)}
                  emphasis
                />
              </div>

              <div className="border-t border-[var(--color-border)] px-5 py-4">
                <div className="flex flex-col gap-2 text-xs text-[var(--color-text-muted)] sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    {selectedEmployee.employeeNumber} •{" "}
                    {getEmployeeFullName(selectedEmployee)}
                  </span>

                  <span className="flex items-center gap-1.5">
                    <Clock3 size={13} />
                    {canApproveTermination
                      ? "Direct termination completion enabled"
                      : "Submission will route to Termination Approver"}
                  </span>
                </div>
              </div>
            </section>

            {/* Actions */}
            <div className="sticky bottom-0 z-10 -mx-5 flex flex-col gap-3 border-t border-[var(--color-border)] bg-[var(--color-bg)]/95 px-5 py-4 backdrop-blur sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <button
                type="button"
                onClick={clearEmployee}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
              >
                Clear
              </button>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handlePreview}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-semibold text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface-hover)]"
                >
                  <FileText size={16} />
                  Preview Terminal Slip
                </button>

                <button
                  type="button"
                  onClick={handlePerformTermination}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--color-brand)] px-5 text-sm font-semibold text-black transition-colors hover:bg-[var(--color-brand-hover)]"
                >
                  <CheckCircle2 size={16} />
                  {canApproveTermination
                    ? "Perform Termination"
                    : "Submit Termination for Approval"}
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Empty state */
          <section className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <UserRound size={25} />
            </div>

            <h2 className="mt-4 text-base font-semibold text-[var(--color-text)]">
              Select an employee to begin
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--color-text-secondary)]">
              Search for an active employee above. Configured terminal benefits
              from System Administration, outstanding loans/advances, and final
              pay fields will load automatically.
            </p>
          </section>
        )}

        {/* Saved & Pending Terminations History */}
        {terminations.length > 0 && (
          <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <SectionHeader
              icon={<FileText size={18} />}
              title="Termination Register & Approvals"
              description={`${terminations.length} recorded termination settlement(s)`}
            />

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-4 py-3 font-medium">Date &amp; Reason</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Terminal Benefits
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      Take Home
                    </th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {terminations.map((record) => {
                    const benefitsSum =
                      record.settlement.terminalBenefitsTotal ?? 0;
                    const status = record.status ?? "Completed";

                    return (
                      <tr
                        key={record.id}
                        className="hover:bg-[var(--color-surface-hover)]/50"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--color-text)]">
                            {record.employeeName}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">
                            {record.employeeNumber} • {record.department}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-[var(--color-text)]">
                            {record.terminationDate}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">
                            {record.reason}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-[var(--color-text)]">
                          {formatCurrency(benefitsSum)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[var(--color-brand)]">
                          {formatCurrency(record.settlement.takeHome)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              status === "Completed" || status === "Approved"
                                ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
                                : status === "Pending Approval"
                                  ? "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
                                  : "bg-[var(--color-danger)]/15 text-[var(--color-danger)]"
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHistorySlip(record)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-border-strong)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                            >
                              <FileText size={12} />
                              Slip
                            </button>

                            {status === "Pending Approval" &&
                              canApproveTermination && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleApproveRecord(record)
                                    }
                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--color-brand)] px-2 text-[11px] font-semibold text-black hover:bg-[var(--color-brand-hover)]"
                                  >
                                    <CheckCircle2 size={12} />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleRejectRecord(record)
                                    }
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--color-danger)]/40 px-2 text-[11px] font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10"
                                  >
                                    <XCircle size={12} />
                                    Reject
                                  </button>
                                </>
                              )}

                            {canApproveTermination && (
                              <button
                                type="button"
                                onClick={() => void deleteTermination(record.id)}
                                title="Delete record"
                                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)]"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Confirmation Modal */}
      {showConfirmation && selectedEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowConfirmation(false);
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            <div className="border-b border-[var(--color-border)] p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-warning)]/10 text-[var(--color-warning)]">
                  <AlertTriangle size={20} />
                </div>

                <div>
                  <h2 className="text-base font-semibold text-[var(--color-text)]">
                    {canApproveTermination
                      ? "Confirm Termination"
                      : "Submit Termination Settlement"}
                  </h2>

                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    {canApproveTermination
                      ? "This action will finalize the settlement and mark the employee as inactive."
                      : "This will submit the settlement to an authorized Termination Approver."}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3 p-5">
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
                <p className="text-xs text-[var(--color-text-muted)]">
                  Employee
                </p>

                <p className="mt-1 font-medium text-[var(--color-text)]">
                  {getEmployeeFullName(selectedEmployee)}
                </p>

                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  {selectedEmployee.employeeNumber} •{" "}
                  {selectedEmployee.department}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Termination Date
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--color-text)]">
                    {terminationDate}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Terminal Benefits
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--color-text)]">
                    {formatCurrency(terminalBenefitsTotal, currency)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Take Home
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--color-brand)]">
                    {formatCurrency(takeHome, currency)}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--color-warning)]/20 bg-[var(--color-warning)]/5 p-3">
                <p className="text-xs leading-5 text-[var(--color-text-secondary)]">
                  {canApproveTermination
                    ? "The employee will remain in the system for historical and reporting purposes, but their status will change from Active to Inactive."
                    : "The employee remains Active until an authorized Approving Manager approves this termination."}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--color-border)] p-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmation(false)}
                className="h-10 rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void confirmTermination()}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--color-brand)] px-5 text-sm font-semibold text-black hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
              >
                <CheckCircle2 size={16} />
                {submitting
                  ? "Saving..."
                  : canApproveTermination
                    ? "Confirm Termination"
                    : "Submit for Approval"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {showPreview && selectedEmployee && (
        <TerminalSlipModal
          employeeNumber={selectedEmployee.employeeNumber}
          employeeName={getEmployeeFullName(selectedEmployee)}
          department={selectedEmployee.department}
          terminationDate={terminationDate}
          yearsOfService={yearsOfService}
          reason={reason}
          settlement={settlement}
          terminalBenefits={benefitItems}
          currency={currency}
          onClose={() => setShowPreview(false)}
        />
      )}

      {/* Saved History Slip Modal */}
      {historySlip && (
        <TerminalSlipModal
          employeeNumber={historySlip.employeeNumber}
          employeeName={historySlip.employeeName}
          department={historySlip.department}
          terminationDate={historySlip.terminationDate}
          yearsOfService={historySlip.yearsOfService ?? 0}
          reason={historySlip.reason}
          settlement={historySlip.settlement}
          terminalBenefits={historySlip.settlement.terminalBenefits ?? []}
          currency="TZS"
          onClose={() => setHistorySlip(null)}
        />
      )}
    </div>
  );
}