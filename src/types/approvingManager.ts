import type { RoleId } from "./systemUser";

export type ApprovalTaskType =
  | "leave"
  | "advance"
  | "loan"
  | "payroll"
  | "increment"
  | "termination";

export interface ApprovalTaskDefinition {
  id: ApprovalTaskType;
  label: string;
  shortLabel: string;
  description: string;
}

export const APPROVAL_TASKS: ApprovalTaskDefinition[] = [
  {
    id: "leave",
    label: "Leave Approving",
    shortLabel: "Leave",
    description: "Authorize managers to approve or reject employee leave requests.",
  },
  {
    id: "advance",
    label: "Advance Approving",
    shortLabel: "Advances",
    description: "Authorize managers to approve or reject salary advance requests.",
  },
  {
    id: "loan",
    label: "Loan Approving",
    shortLabel: "Loans",
    description: "Authorize managers to approve or reject employee loan applications.",
  },
  {
    id: "payroll",
    label: "Payroll Run Approving",
    shortLabel: "Payroll",
    description: "Authorize managers to sign off processed payroll batches and periods.",
  },
  {
    id: "increment",
    label: "Salary Increment Approving",
    shortLabel: "Increments",
    description: "Authorize managers to approve global and individual salary increments.",
  },
  {
    id: "termination",
    label: "Termination Approving",
    shortLabel: "Terminations",
    description: "Authorize managers to approve employee terminations and final settlements.",
  },
];

export const APPROVAL_TASK_IDS = APPROVAL_TASKS.map((task) => task.id);

export const APPROVAL_TASK_MAP: Record<ApprovalTaskType, ApprovalTaskDefinition> =
  APPROVAL_TASKS.reduce(
    (acc, task) => {
      acc[task.id] = task;
      return acc;
    },
    {} as Record<ApprovalTaskType, ApprovalTaskDefinition>,
  );

export interface ApprovingManagerRecord {
  id: string;
  companyId: string;
  userId: string;
  taskType: ApprovalTaskType;
  active: boolean;
  notes: string;
  assignedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyApproverSummary {
  id: string;
  userId: string;
  fullName: string;
  role: RoleId;
  taskType: ApprovalTaskType;
  active: boolean;
  notes: string;
}
