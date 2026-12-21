import { Printer, X } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { formatMoney } from "../../lib/payrollCalculator";
import type { CompanyRow } from "../../services/company";
import type { CalculatedPayrollEmployee } from "../../types/payrollCalculation";
import type { PayrollPeriod } from "../../types/payrollPeriod";

interface PayrollBreakdownModalProps {
  item: CalculatedPayrollEmployee;
  period: PayrollPeriod | null;
  company: CompanyRow | null;
  broadcastMessage: string;
  initialMode?: "breakdown" | "payslip";
  onClose: () => void;
}

export function PayrollBreakdownModal({
  item,
  period,
  company,
  broadcastMessage,
  initialMode = "payslip",
  onClose,
}: PayrollBreakdownModalProps) {
  const { breakdown } = item;
  const currency = item.currency || "TZS";

  const earningRows: { label: string; amount: number; tag?: string }[] = [
    {
      label: "Basic Salary",
      amount: item.basicSalary,
      tag: breakdown.increment.appliedEffectiveDate
        ? `Incl. increment (+${formatMoney(breakdown.increment.appliedIncreaseAmount ?? 0, currency)})`
        : undefined,
    },
    ...breakdown.permanentEarnings.map((l) => ({
      label: l.label,
      amount: l.amount,
      tag: "Permanent",
    })),
    ...breakdown.temporaryEarnings.map((l) => ({
      label: l.label,
      amount: l.amount,
      tag: "Temporary",
    })),
    ...breakdown.otherTemporaryEarnings.map((l) => ({
      label: l.label,
      amount: l.amount,
      tag:
        l.treatment === "taxable_no_pension"
          ? "Taxable · No Pension"
          : l.treatment === "pension_non_taxable"
            ? "Pension · Non-Taxable"
            : "Exempt",
    })),
  ];

  if (breakdown.attendance.normalOvertimePay > 0) {
    earningRows.push({
      label: `Normal Overtime (${breakdown.attendance.billableNormalOvertimeHours}h)`,
      amount: breakdown.attendance.normalOvertimePay,
      tag: "Taxable",
    });
  }

  if (breakdown.attendance.holidayOvertimePay > 0) {
    earningRows.push({
      label: `Holiday Overtime (${breakdown.attendance.billableHolidayOvertimeHours}h)`,
      amount: breakdown.attendance.holidayOvertimePay,
      tag: "Taxable",
    });
  }

  const deductionRows: { label: string; amount: number; tag?: string }[] = [];
  if (item.paye > 0) {
    deductionRows.push({
      label: `PAYE Income Tax (${breakdown.tax.bandPercent}% band)`,
      amount: item.paye,
      tag: `${breakdown.tax.taxSource} schedule`,
    });
  }
  if (item.pensionEmployee > 0) {
    deductionRows.push({
      label: `Pension (${item.pensionScheme || "Statutory"})`,
      amount: item.pensionEmployee,
      tag: "Tax Relief",
    });
  }
  if (item.pfEmployee > 0) {
    deductionRows.push({
      label: "Company Provident Fund",
      amount: item.pfEmployee,
      tag: breakdown.tax.pfTaxRelief > 0 ? "Tax Relief" : "Employee %",
    });
  }
  if (item.tradeUnionDues > 0) {
    deductionRows.push({
      label: "Trade Union Dues",
      amount: item.tradeUnionDues,
    });
  }
  for (const d of breakdown.deductionItems) {
    deductionRows.push({ label: d.label, amount: d.amount, tag: "Deduction" });
  }
  for (const b of breakdown.billItems) {
    deductionRows.push({ label: b.label, amount: b.amount, tag: "Bill" });
  }
  for (const a of breakdown.advanceInputItems) {
    deductionRows.push({ label: a.label, amount: a.amount, tag: "Advance Input" });
  }
  for (const a of breakdown.advanceLedgerItems) {
    deductionRows.push({
      label: a.label,
      amount: a.amount,
      tag: "Advance Ledger",
    });
  }
  for (const loan of breakdown.loanLedgerItems ?? []) {
    deductionRows.push({
      label: loan.label,
      amount: loan.amount,
      tag:
        loan.category === "government"
          ? "Government Loan"
          : loan.category === "third_party"
            ? "Bank / 3rd Party Loan"
            : "Company Loan",
    });
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm print:static print:bg-white print:p-0"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl print:max-h-none print:border-0 print:shadow-none">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4 print:static">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-brand)]">
              {initialMode === "payslip" ? "Employee Payslip" : "Calculation Breakdown"}
            </p>
            <h2 className="text-base font-semibold text-[var(--color-text)]">
              {item.employeeName} ({item.employeeNumber})
            </h2>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <Button
              variant="secondary"
              className="h-8 px-3 text-xs"
              onClick={() => window.print()}
            >
              <Printer size={14} />
              Print Payslip
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payslip"
              className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6">
          {/* Company & Employee Summary Header */}
          <div className="grid gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-[var(--color-text)]">
                {company?.name ?? "Company Payroll"}
              </p>
              {company?.tin_number && (
                <p className="text-[var(--color-text-muted)]">
                  TIN: {company.tin_number}
                </p>
              )}
              {company?.address && (
                <p className="text-[var(--color-text-muted)]">
                  {company.address}
                </p>
              )}
              <p className="pt-1 text-[var(--color-text-secondary)]">
                Period: <strong>{period?.name ?? "Active Period"}</strong>
                {period?.paymentDate ? ` · Pay Date: ${period.paymentDate}` : ""}
              </p>
            </div>

            <div className="space-y-1 text-xs sm:text-right">
              <p className="font-semibold text-[var(--color-text)]">
                {item.department || "Unassigned"}
                {item.jobTitle ? ` · ${item.jobTitle}` : ""}
              </p>
              {breakdown.banking.paymentMethodName && (
                <p className="text-[var(--color-text-muted)]">
                  Method: {breakdown.banking.paymentMethodName}
                </p>
              )}
              {breakdown.banking.bankName && (
                <p className="text-[var(--color-text-muted)]">
                  {breakdown.banking.bankName}
                </p>
              )}
              {breakdown.banking.bankAccountNumber && (
                <p className="text-[var(--color-text-muted)]">
                  Acct ({breakdown.banking.accountType}):{" "}
                  {breakdown.banking.bankAccountNumber}
                </p>
              )}
              <p className="pt-1">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    item.paymentStatus === "Active"
                      ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                      : "bg-[var(--color-warning)]/15 text-[var(--color-warning)]"
                  }`}
                >
                  Payment: {item.paymentStatus}
                </span>
              </p>
            </div>
          </div>

          {/* Earnings & Deductions Side by Side */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-border)]">
              <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-2.5 text-xs font-semibold text-[var(--color-text)]">
                Earnings
              </div>
              <div className="divide-y divide-[var(--color-border)]">
                {earningRows.map((row, idx) => (
                  <div
                    key={`${row.label}-${idx}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <p className="text-[var(--color-text)]">{row.label}</p>
                      {row.tag && (
                        <p className="text-[10px] text-[var(--color-text-muted)]">
                          {row.tag}
                        </p>
                      )}
                    </div>
                    <span className="font-medium tabular-nums text-[var(--color-text)]">
                      {formatMoney(row.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-3 text-xs font-semibold">
                <span className="text-[var(--color-text)]">Gross Earnings</span>
                <span className="tabular-nums text-[var(--color-text)]">
                  {formatMoney(item.grossPay, currency)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)]">
              <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-2.5 text-xs font-semibold text-[var(--color-text)]">
                Deductions &amp; Statutory
              </div>
              <div className="divide-y divide-[var(--color-border)]">
                {deductionRows.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[var(--color-text-muted)]">
                    No deductions recorded
                  </div>
                ) : (
                  deductionRows.map((row, idx) => (
                    <div
                      key={`${row.label}-${idx}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <div>
                        <p className="text-[var(--color-text)]">{row.label}</p>
                        {row.tag && (
                          <p className="text-[10px] text-[var(--color-text-muted)]">
                            {row.tag}
                          </p>
                        )}
                      </div>
                      <span className="font-medium tabular-nums text-[var(--color-danger)]">
                        -{formatMoney(row.amount, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-3 text-xs font-semibold">
                <span className="text-[var(--color-text)]">
                  Total Deductions
                </span>
                <span className="tabular-nums text-[var(--color-danger)]">
                  -{formatMoney(item.totalDeductions, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Net Pay Hero */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-brand)]">
                Net Take-Home Pay
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                Taxable Gross: {formatMoney(breakdown.tax.taxableGross, currency)} · Pensionable Pay:{" "}
                {formatMoney(item.pensionablePay, currency)} · Chargeable Income:{" "}
                {formatMoney(breakdown.tax.chargeableIncome, currency)}
              </p>
              {breakdown.netPayProtection?.applied && (
                <p className="mt-1 text-[11px] font-medium text-[var(--color-warning)]">
                  Take-Home Protection active:{" "}
                  {formatMoney(breakdown.netPayProtection.deferredAmount, currency)} of
                  scheduled loan/advance deduction deferred to future periods.
                </p>
              )}
            </div>
            <p
              className={`text-2xl font-bold tabular-nums ${
                item.hasNegativeNet
                  ? "text-[var(--color-danger)]"
                  : "text-[var(--color-text)]"
              }`}
            >
              {formatMoney(item.netPay, currency)}
            </p>
          </div>

          {/* Employer Contributions & Attendance Trace */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 text-xs">
              <p className="mb-2 font-semibold text-[var(--color-text)]">
                Employer Contributions (Company Cost)
              </p>
              <div className="space-y-1.5 text-[var(--color-text-secondary)]">
                <div className="flex justify-between">
                  <span>Employer Pension</span>
                  <span className="tabular-nums">
                    {formatMoney(item.pensionEmployer, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Employer Provident Fund</span>
                  <span className="tabular-nums">
                    {formatMoney(item.pfEmployer, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>WCF Contribution</span>
                  <span className="tabular-nums">
                    {formatMoney(item.wcfEmployer, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>SDL {item.sdlExemption ? "(Exempt)" : ""}</span>
                  <span className="tabular-nums">
                    {formatMoney(item.sdlEmployer, currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[var(--color-border)] pt-1.5 font-semibold text-[var(--color-text)]">
                  <span>Total Employer Cost</span>
                  <span className="tabular-nums">
                    {formatMoney(item.totalEmployerCost, currency)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 text-xs">
              <p className="mb-2 font-semibold text-[var(--color-text)]">
                Attendance &amp; Rate Basis
              </p>
              <div className="space-y-1.5 text-[var(--color-text-secondary)]">
                <div className="flex justify-between">
                  <span>Days Basis ({breakdown.attendance.daysBasis})</span>
                  <span className="tabular-nums">
                    {breakdown.attendance.basisDays} days ·{" "}
                    {formatMoney(breakdown.attendance.hourlyRate, currency)}/hr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Worked / Absent / Late / Leave</span>
                  <span className="tabular-nums">
                    {breakdown.attendance.daysWorked} /{" "}
                    {breakdown.attendance.daysAbsent} /{" "}
                    {breakdown.attendance.daysLate} /{" "}
                    {breakdown.attendance.leaveDays} days
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Regular Hours</span>
                  <span className="tabular-nums">
                    {breakdown.attendance.regularHours}h
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Billable Normal / Holiday OT</span>
                  <span className="tabular-nums">
                    {breakdown.attendance.billableNormalOvertimeHours}h /{" "}
                    {breakdown.attendance.billableHolidayOvertimeHours}h
                  </span>
                </div>
              </div>
            </div>
          </div>

          {broadcastMessage && (
            <div className="rounded-xl border border-[var(--color-brand)]/25 bg-[var(--color-surface-raised)] p-4 text-xs">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-brand)]">
                Payslip Broadcast Message
              </p>
              <p className="leading-5 text-[var(--color-text-secondary)]">
                {broadcastMessage}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
