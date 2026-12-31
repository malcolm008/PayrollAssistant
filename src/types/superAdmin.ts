import type { SuperAdminUser } from "./authTypes";
import type { RoleId } from "./systemUser";

export type SubscriptionStatus =
  | "Active"
  | "Grace Period"
  | "Expired"
  | "Suspended";

export type SubscriptionPaymentStatus =
  | "Paid"
  | "Pending"
  | "Overdue"
  | "Waived";

export type OperatingCostCategory =
  | "Hosting & Cloud"
  | "Support & Operations"
  | "Licensing & Compliance"
  | "Sales & Onboarding"
  | "Other";

export interface OwnerCompanyRecord {
  id: string;
  code: string;
  name: string;
  registrationNumber: string;
  tinNumber: string;
  wcfNumber: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  createdAt: string;
}

export interface OwnerCompanyAdminRecord {
  id: string;
  companyId: string;
  fullName: string;
  email: string;
  role: RoleId;
  status: "Active" | "Inactive";
  createdAt: string;
}

export interface OwnerEmployeeSummary {
  id: string;
  companyId: string;
  status: "Active" | "Inactive";
}

export interface CompanySubscriptionRecord {
  id: string;
  companyId: string;
  licenseType: string;
  billingCycle: "yearly";
  annualFee: number;
  currency: string;
  status: SubscriptionStatus;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPaymentRecord {
  id: string;
  companyId: string;
  subscriptionId: string | null;
  invoiceNumber: string;
  paymentDate: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  reference: string;
  status: SubscriptionPaymentStatus;
  notes: string;
  recordedBy: string;
  createdAt: string;
}

export interface PlatformOperatingCost {
  id: string;
  category: OperatingCostCategory | string;
  description: string;
  monthlyAmount: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformProjectionSettings {
  id: number;
  defaultAnnualFee: number;
  usdExchangeRate: number;
  currency: string;
  expectedNewCompaniesYearly: number;
  expectedRenewalRatePercent: number;
  gracePeriodDays: number;
  updatedAt: string;
}

export interface OwnerOverviewSnapshot {
  companies: OwnerCompanyRecord[];
  profiles: OwnerCompanyAdminRecord[];
  employees: OwnerEmployeeSummary[];
  subscriptions: CompanySubscriptionRecord[];
  payments: SubscriptionPaymentRecord[];
  operatingCosts: PlatformOperatingCost[];
  projectionSettings: PlatformProjectionSettings;
  superAdmins: SuperAdminUser[];
}
