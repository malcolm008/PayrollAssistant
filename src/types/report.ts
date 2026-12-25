export type ReportCategory =
  | "payroll"
  | "attendance"
  | "employees"
  | "management";

export type ReportId =
  | "payroll-register"
  | "payroll-summary"
  | "payslip-report"
  | "deduction-report"
  | "daily-attendance"
  | "monthly-attendance"
  | "absence-report"
  | "overtime-report"
  | "employee-register"
  | "active-employees"
  | "department-report"
  | "payroll-cost"
  | "cost-center-report"
  | "gl-journal-report";

export interface ReportDefinition {
  id: ReportId;
  title: string;
  description: string;
  category: ReportCategory;
  requiresOfficialSignoff: boolean;
  standardSignatoryNotes: string;
}

export interface ReportSignatory {
  id: string;
  roleTitle: string;
  personName: string;
  designation: string;
  enabled: boolean;
  showStampBox: boolean;
}

export interface CompanyReportSettings {
  companyId: string;
  displayName: string;
  logoDataUrl: string | null;
  accentColor: string;
  referencePrefix: string;
  headerSubtitle: string;
  showTin: boolean;
  showWcf: boolean;
  showRegNumber: boolean;
  showAddress: boolean;
  showConfidentialWatermark: boolean;
  footerNote: string;
  signatories: ReportSignatory[];
  updatedAt?: string;
}

export interface ReportColumn {
  key: string;
  label: string;
  align?: "left" | "right" | "center";
  isNumeric?: boolean;
}

export interface ReportKpiCard {
  label: string;
  value: string;
  hint?: string;
}

export interface ReportDocumentData {
  id: ReportId;
  title: string;
  category: ReportCategory;
  subtitle: string;
  referenceCode: string;
  periodLabel: string;
  generatedAt: string;
  generatedBy: string;
  dataSourceNote: string;
  requiresOfficialSignoff: boolean;
  standardSignatoryNotes: string;
  kpis: ReportKpiCard[];
  columns: ReportColumn[];
  rows: Record<string, string>[];
  totalsRow?: Record<string, string>;
}
