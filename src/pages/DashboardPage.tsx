import {
  Clock3,
  Percent,
  Plus,
  Users,
  WalletCards,
  FileText,
  MessageSquareText,
  Calculator,
  Settings2,
  HatGlasses,
  HousePlus,
  ChartNetwork,
  RotateCwFadingClock,
  Landmark,
  Clock,
  UserRoundX,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  GlobalIncrementModal,
  type IncrementEmployee,
} from "../features/modals/GlobalincrementModal";
import { IndividualIncrementModal } from "../features/modals/IndividualincrementModal";
import DashboardLeaveWorkspace from "../components/dashboard/dashboardLeaveWorkspace";
import { PensionReceiptsModal } from "../features/modals/PensionReceiptsModal";
import { PayslipBroadcastModal } from "../features/modals/PayslipBroadcastModal";
import { IncomeTaxParametersModal } from "../components/dashboard/incomeTaxParametersModal";
import { SystemUsersModal } from "../components/dashboard/systemUsersModal";
import { ApprovingManagersModal } from "../components/dashboard/approvingManagersModal";
import { PayrollConfigPanel } from "../components/dashboard/payrollConfigPanel";
import { PaymentVariablesModal } from "../components/dashboard/PaymentVariablesModal";
import { CostCentersModal } from "../components/dashboard/costCenterModal";
import { AccountAllocationModal } from "../components/dashboard/accountAllocationModal";
import { GLAccountsModal } from "../components/dashboard/glAccountsModal";
import { DeductionsBillsAdvancesModal } from "../components/dashboard/deductionsBillsAdvancesModal";
import { CompanyBankAccountsModal } from "../components/dashboard/companyBankAccountModal";
import { PaymentMethodsModal } from "../components/dashboard/paymentMethodModal";
import { CompanyConfigurationModal } from "../components/dashboard/companyConfigurationModal";
import { TimeSettingsModal } from "../components/dashboard/TimeSettingsModal";
import { TerminalBenefitsModal } from "../components/dashboard/TerminalBenefitsModal";
import { useAuth } from "../hooks/useAuth";
import { useEmployees } from "../hooks/useEmployees";
import { usePayrollPeriod } from "../hooks/usePayrollPeriod";
import {
  canApproveTask,
  hasModuleAccess,
  isSystemAdmin,
} from "../lib/permissions";
import {
  approveSalaryIncrementBatch,
  fetchEmployeeBasicSalaryMap,
  fetchSalaryIncrementBatches,
  rejectSalaryIncrementBatch,
  submitSalaryIncrementBatch,
} from "../services/increments";
import type {
  SalaryIncrementBatch,
  SubmitGlobalIncrementPayload,
  SubmitIndividualIncrementPayload,
} from "../types/increment";
import type { BroadcastEmployee } from "../types/payslipBroadcast";

interface OperationTileProps {
  title: string;
  icon: React.ElementType;
  onClick?: () => void;
  accent?: "blueGreen";
}

function OperationTile({
  title,
  icon: Icon,
  onClick,
  accent = "blueGreen",
}: OperationTileProps) {
  const accentClasses = {
    blueGreen: {
      icon: "text-[color-mix(in_srgb,var(--color-success)_60%,var(--color-info))]",
      iconBg: "bg-[color-mix(in_srgb,var(--color-success)_60%,var(--color-info))]/10",
      hover: "group-hover:border-[color-mix(in_srgb,var(--color-success)_60%,var(--color-info))]/40",
    },
  };

  const styles = accentClasses[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex min-h-[128px] w-full flex-col justify-between rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--color-surface-hover)] hover:shadow-lg ${styles.hover}`}
    >
      <div className="flex items-start justify-between">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${styles.iconBg}`}
        >
          <Icon size={19} className={styles.icon} strokeWidth={1.8} />
        </div>
      </div>

      <div className="mt-3">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          {title}
        </h3>
      </div>
    </button>
  );
}

interface SectionHeaderProps {
  title: string;
  count?: number;
  action?: { label: string; onClick: () => void };
}

function SectionHeader({ title, count, action }: SectionHeaderProps) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold text-[var(--color-text)]">
          {title}
        </h2>

        {count !== undefined && (
          <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
            {count}
          </span>
        )}
      </div>

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="text-xs font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-brand)]"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const canAdmin = isSystemAdmin(user);
  const canManageIncrements =
    canAdmin || hasModuleAccess(user, "increments", 2);
  const canApproveIncrements = canApproveTask(user, "increment");
  const companyId = user?.companyId ?? null;

  const { employees, refreshEmployees } = useEmployees();
  const [salaryMap, setSalaryMap] = useState<
    Map<string, { basicSalary: number; currency: string }>
  >(() => new Map());
  const [incrementBatches, setIncrementBatches] = useState<
    SalaryIncrementBatch[]
  >([]);
  const [loadedIncrementsCompanyId, setLoadedIncrementsCompanyId] = useState<
    string | null
  >(null);

  const incrementsLoading =
    Boolean(companyId) && loadedIncrementsCompanyId !== companyId;

  const [showGlobalIncrement, setShowGlobalIncrement] = useState(false);
  const [showIndividualIncrement, setShowIndividualIncrement] = useState(false);
  const [showLeaveWorkspace, setShowLeaveWorkspace] = useState(false);
  const [showPensionReceipts, setShowPensionReceipts] = useState(false);
  const [showPayslipBroadcast, setShowPayslipBroadcast] = useState(false);
  const [showIncomeTax, setShowIncomeTax] = useState(false);
  const [showSystemUsers, setShowSystemUsers] = useState(false);
  const [showApprovingManagers, setShowApprovingManagers] = useState(false);
  const [showPayrollConfig, setShowPayrollConfig] = useState(false);
  const [showPaymentVariable, setShowPaymentVariable] = useState(false)
  const [showCostCenters, setShowCostCenters] = useState(false);
  const [showGLAccounts, setShowGLAccounts] = useState(false);
  const [showAccountAllocation, setShowAccountAllocation] = useState(false);
  const [showVariables, setShowVariables] = useState(false);
  const [showCompanyBankAccounts, setShowCompanyBankAccounts] = useState(false);
  const [showPaymentMethods, setShowPaymentMethods] = useState(false);
  const [showCompanyConfig, setShowCompanyConfig] = useState(false);
  const [showTimeConfig, setShowTimeConfig] = useState(false);
  const [showTerminalConfig, setShowTerminalConfig] = useState(false);

  const { activePeriod } = usePayrollPeriod();
  const activePeriodName = activePeriod?.name ?? null;

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const target = searchParams.get("open");
    if(!target) return;

    const openers: Record<string, () => void> = {
      "cost-centers": () => setShowCostCenters(true),
      "gl-accounts": () => setShowGLAccounts(true),
      "account-allocation": () => setShowAccountAllocation(true),
      "leave-workspace": () => setShowLeaveWorkspace(true),
      "payroll-config": () => setShowPayrollConfig(true),
      "global-increment": () => setShowGlobalIncrement(true),
      "individual-increment": () => setShowIndividualIncrement(true),
      "pension-receipts": () => setShowPensionReceipts(true),
      "payslip-broadcast": () => setShowPayslipBroadcast(true),
      "payment-variables": () => setShowPaymentVariable(true),
      "deduction-variables": () => setShowVariables(true),
      "time-config": () => setShowTimeConfig(true),
      "terminal-benefits": () => setShowTerminalConfig(true),
      "company-config": () => setShowCompanyConfig(true),
      "company-bank-accounts": () => setShowCompanyBankAccounts(true),
      "payment-methods": () => setShowPaymentMethods(true),
      "income-tax": () => setShowIncomeTax(true),
      "system-users": () => setShowSystemUsers(true),
      "approving-managers": () => setShowApprovingManagers(true),
    };

    openers[target]?.();
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function loadIncrementData() {
      try {
        const [salaries, batches] = await Promise.all([
          fetchEmployeeBasicSalaryMap(companyId as string),
          fetchSalaryIncrementBatches(companyId as string),
        ]);
        if (!cancelled) {
          setSalaryMap(salaries);
          setIncrementBatches(batches);
        }
      } catch (err) {
        console.error("Failed to load increment workspace data:", err);
      } finally {
        if (!cancelled) {
          setLoadedIncrementsCompanyId(companyId);
        }
      }
    }

    loadIncrementData();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const incrementEmployees = useMemo<IncrementEmployee[]>(
    () =>
      employees
        .map((emp) => {
          const profileSalary = salaryMap.get(emp.id);
          return {
            id: emp.id,
            employeeNumber: emp.employeeNumber,
            name: `${emp.name} ${emp.surname}`.trim(),
            department: emp.department || "Unassigned",
            status: emp.status,
            basicSalary:
              profileSalary !== undefined
                ? profileSalary.basicSalary
                : Number(emp.salary || 0),
            currency: profileSalary?.currency || emp.currency || "TZS",
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [employees, salaryMap],
  );

  const broadcastEmployees = useMemo<BroadcastEmployee[]>(
    () =>
      employees.map((emp) => ({
        id: emp.id,
        name: `${emp.name} ${emp.surname}`.trim(),
        status: emp.status,
      })),
    [employees],
  );

  const syncUpdatedSalaries = useCallback(async () => {
    if (!companyId) return;
    const [salaries] = await Promise.all([
      fetchEmployeeBasicSalaryMap(companyId),
      refreshEmployees(),
    ]);
    setSalaryMap(salaries);
  }, [companyId, refreshEmployees]);

  const handleApplyGlobal = async (
    payload: SubmitGlobalIncrementPayload,
  ): Promise<SalaryIncrementBatch> => {
    if (!companyId) throw new Error("No active company selected.");
    const created = await submitSalaryIncrementBatch({
      companyId,
      kind: "global",
      method: payload.method,
      value: payload.value,
      effectiveDate: payload.effectiveDate,
      applyTo: payload.applyTo,
      department: payload.applyTo === "department" ? payload.department : "",
      employeeStatus: payload.employeeStatus,
      reason: payload.reason,
      employees: payload.affectedEmployees,
      submittedByName: user?.name,
      applyImmediately: canApproveIncrements,
    });
    setIncrementBatches((current) => [created, ...current]);
    if (created.status === "Applied") {
      await syncUpdatedSalaries();
    }
    return created;
  };

  const handleApplyIndividual = async (
    payload: SubmitIndividualIncrementPayload,
  ): Promise<SalaryIncrementBatch> => {
    if (!companyId) throw new Error("No active company selected.");
    const created = await submitSalaryIncrementBatch({
      companyId,
      kind: "individual",
      method: payload.method,
      value: payload.value,
      effectiveDate: payload.effectiveDate,
      applyTo: "individual",
      department: payload.employee.department,
      employeeStatus: "Individual",
      reason: payload.reason,
      employees: [payload.employee],
      submittedByName: user?.name,
      applyImmediately: canApproveIncrements,
    });
    setIncrementBatches((current) => [created, ...current]);
    if (created.status === "Applied") {
      await syncUpdatedSalaries();
    }
    return created;
  };

  const handleApproveBatch = async (batch: SalaryIncrementBatch) => {
    const updated = await approveSalaryIncrementBatch(
      batch.id,
      user?.name,
      batch.items,
    );
    setIncrementBatches((current) =>
      current.map((b) => (b.id === updated.id ? updated : b)),
    );
    await syncUpdatedSalaries();
  };

  const handleRejectBatch = async (
    batch: SalaryIncrementBatch,
    reason?: string,
  ) => {
    const updated = await rejectSalaryIncrementBatch(
      batch.id,
      reason,
      user?.name,
      batch.items,
    );
    setIncrementBatches((current) =>
      current.map((b) => (b.id === updated.id ? updated : b)),
    );
  };
  

  return (
    <div className="min-h-full bg-[var(--color-bg)]">
      <div className="mx-auto w-full max-w-[1800px] px-4 py-6 sm:px-6 lg:px-8">
        {/* =========================================================
            PAGE HEADER
        ========================================================= */}
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <button
            type="button"
            onClick={() => navigate("/payroll/period")}
            className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 transition-colors hover:border-[var(--color-brand)]/40 hover:bg-[var(--color-surface-hover)]"
          >
            <Clock3 size={15} className="text-[var(--color-brand)]" />
            <span className="text-xs text-[var(--color-text-secondary)]">
              Payroll Period
            </span>
            <span className="text-xs font-semibold text-[var(--color-text)]">
              {activePeriodName ?? "Not set"}
            </span>
          </button>
        </div>

        {/* =========================================================
            MAIN GRID: Operations (left) + Increments (right rail)
        ========================================================= */}
        <div className="grid grid-cols-1 gap-10 xl:grid-cols-[1fr_320px]">
          <div>
            {/* Input Operations */}
            <section className="mb-10">
              <SectionHeader title="Input Operations" count={5} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <OperationTile
                  title="Cost Centers"
                  icon={HatGlasses}
                  onClick={() => setShowCostCenters(true)}
                  accent="blueGreen"
                />
                <OperationTile
                  title="GL Accounts"
                  icon={HousePlus}
                  onClick={() => setShowGLAccounts(true)}
                  accent="blueGreen"
                />
                <OperationTile
                  title="Account Allocation"
                  icon={ChartNetwork}
                  onClick={() => setShowAccountAllocation(true)}
                  accent="blueGreen"
                />
                <OperationTile
                  title="Leave"
                  icon={RotateCwFadingClock}
                  onClick={() =>
                    setShowLeaveWorkspace((current) => !current)
                  }
                  accent="blueGreen"
                />
                <OperationTile
                  title="Payroll Configuration"
                  icon={Settings2}
                  onClick={() => setShowPayrollConfig((current) => !current)}
                  accent="blueGreen"
                />                
              </div>
            </section>
            {showLeaveWorkspace && (
              <DashboardLeaveWorkspace companyId={companyId} />
            )}
            {showPayrollConfig && (
              <PayrollConfigPanel onClose={() => setShowPayrollConfig(false)} />
            )}
            {canAdmin && showPaymentVariable && (
              <PaymentVariablesModal onClose={() => setShowPaymentVariable(false)} />
            )}
            {showCostCenters && (
              <CostCentersModal onClose={() => setShowCostCenters(false)} />
            )}

            {showGLAccounts && (
              <GLAccountsModal onClose={() => setShowGLAccounts(false)} />
            )}

            {showAccountAllocation && (
              <AccountAllocationModal onClose={() => setShowAccountAllocation(false)} />
            )}
            {canAdmin && showVariables && (
              <DeductionsBillsAdvancesModal onClose={() => setShowVariables(false)} />
            )}
            {canAdmin && showTimeConfig && (
              <TimeSettingsModal onClose={() => setShowTimeConfig(false)} />
            )}
            {canAdmin && showTerminalConfig && (
              <TerminalBenefitsModal onClose={() => setShowTerminalConfig(false)} />
            )}
            {canAdmin && showCompanyConfig && (
              <CompanyConfigurationModal
                onClose={() => setShowCompanyConfig(false)}
              />
            )}
            {/* System Administration (System Administrator only) */}
            {canAdmin && (
              <section>
                <SectionHeader title="System Administration" count={10}/>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <OperationTile
                      title="Income Tax Parameters"
                      icon={Calculator}
                      onClick={() => setShowIncomeTax(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="System Users"
                      icon={Users}
                      onClick={() => setShowSystemUsers(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Approving Managers"
                      icon={ShieldCheck}
                      onClick={() => setShowApprovingManagers(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Payment Variables"
                      icon={WalletCards}
                      onClick={() => setShowPaymentVariable(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Deductions Variables"
                      icon={WalletCards}
                      onClick={() => setShowVariables(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Company Bank Accounts"
                      icon={Landmark}
                      onClick={() => setShowCompanyBankAccounts(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Payment Methods"
                      icon={Landmark}
                      onClick={() => setShowPaymentMethods(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Company Configurations"
                      icon={Landmark}
                      onClick={() => setShowCompanyConfig(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Time Configurations"
                      icon={Clock}
                      onClick={() => setShowTimeConfig(true)}
                      accent="blueGreen"
                    />
                    <OperationTile
                      title="Terminal Benefits"
                      icon={UserRoundX}
                      onClick={() => setShowTerminalConfig(true)}
                      accent="blueGreen"
                    />                  
                  </div>
              </section>
            )}
          </div>

          {/* Right rail: Global Operations */}
          <aside>
            <SectionHeader title="Payroll Operations" count={4} />

            <div className="grid grid-cols-2 sm:grid-cols-1 flex flex-col gap-3">
            <OperationTile
              title="Global Increment"
              icon={Percent}
              onClick={() => setShowGlobalIncrement(true)}
              accent="blueGreen"
            />

            <OperationTile
              title="Individual Increment"
              icon={Plus}
              onClick={() => setShowIndividualIncrement(true)}
              accent="blueGreen"
            />

            <OperationTile
              title="Pension Receipts"
              icon={FileText}
              onClick={() => setShowPensionReceipts(true)}
              accent="blueGreen"
            />

            <OperationTile
              title="Payslip Broadcast"
              icon={MessageSquareText}
              onClick={() => setShowPayslipBroadcast(true)}
              accent="blueGreen"
            />
            </div>

            {showGlobalIncrement && (
              <GlobalIncrementModal
                employees={incrementEmployees}
                batches={incrementBatches}
                loading={incrementsLoading}
                canManage={canManageIncrements}
                canApprove={canApproveIncrements}
                onClose={() => setShowGlobalIncrement(false)}
                onApply={handleApplyGlobal}
                onApproveBatch={handleApproveBatch}
                onRejectBatch={handleRejectBatch}
              />
            )}
            {canAdmin && showPaymentMethods && (
              <PaymentMethodsModal onClose={() => setShowPaymentMethods(false)} />
            )}
            {showIndividualIncrement && (
              <IndividualIncrementModal
                employees={incrementEmployees}
                batches={incrementBatches}
                loading={incrementsLoading}
                canManage={canManageIncrements}
                canApprove={canApproveIncrements}
                onClose={() => setShowIndividualIncrement(false)}
                onApply={handleApplyIndividual}
                onApproveBatch={handleApproveBatch}
                onRejectBatch={handleRejectBatch}
              />
            )}

            {showPensionReceipts && (
              <PensionReceiptsModal
                onClose={() => setShowPensionReceipts(false)}
              />
            )}
            {canAdmin && showCompanyBankAccounts && (
              <CompanyBankAccountsModal onClose={() => setShowCompanyBankAccounts(false)} />
            )}
            {showPayslipBroadcast && (
              <PayslipBroadcastModal
                employees={broadcastEmployees}
                onClose={() => setShowPayslipBroadcast(false)}
              />
            )}

            {canAdmin && showIncomeTax && (
              <IncomeTaxParametersModal
                onClose={() => setShowIncomeTax(false)}
              />
            )}
            {canAdmin && showSystemUsers && (
              <SystemUsersModal
                currentUserId={user?.id}
                onClose={() => setShowSystemUsers(false)}
              />
            )}
            {canAdmin && showApprovingManagers && (
              <ApprovingManagersModal
                currentUserId={user?.id}
                onClose={() => setShowApprovingManagers(false)}
              />
            )}
          </aside>
        </div>

        {/* =========================================================
            FOOTER STATUS
        ========================================================= */}
        <div className="mt-10 flex flex-col gap-2 border-t border-[var(--color-border)] pt-5 text-[10px] text-[var(--color-text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>ME-COMPUTER SOFTWARE LTD</span>
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" />
            System operational
          </span>
        </div>
      </div>
    </div>
  );
}