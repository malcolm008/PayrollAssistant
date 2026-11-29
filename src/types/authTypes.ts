import type { RoleId } from "./systemUser";

export interface User {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: RoleId;
  status: "Active" | "Inactive";
}

export interface Company {
  id: string;
  name: string;
  code: string;
}

export interface LoginResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextType {
  user: User | null;
  company: Company | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  selectCompany: (company: Company) => void;
}
