import type { ApprovalTaskType } from "./approvingManager";
import type { RoleId } from "./systemUser";

export interface User {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: RoleId;
  status: "Active" | "Inactive";
  approvingTasks?: ApprovalTaskType[];
}

export interface SuperAdminUser {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  active: boolean;
  createdAt?: string;
}

export interface Company {
  id: string;
  name: string;
  code: string;
  subscriptionStatus?: "Active" | "Grace Period" | "Expired" | "Suspended";
  subscriptionEndDate?: string;
}

export interface LoginResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextType {
  user: User | null;
  company: Company | null;
  superAdmin: SuperAdminUser | null;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  loginSuperAdmin: (email: string, password: string) => Promise<LoginResult>;
  switchCompanyWorkspace: (companyId: string) => Promise<boolean>;
  logout: () => Promise<void>;
  selectCompany: (company: Company) => void;
  refreshApprovalTasks: () => Promise<void>;
}
