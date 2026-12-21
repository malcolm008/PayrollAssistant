export type SupportCategory =
  | "bug"
  | "payroll_query"
  | "billing"
  | "account_access"
  | "feature_request"
  | "other";

export type SupportPriority = "low" | "normal" | "high" | "urgent";

export type SupportStatus = "open" | "in_progress" | "resolved" | "closed";

export interface SupportTicket {
  id: string;
  companyId: string;
  userId?: string;
  submittedByName: string;
  ticketCode: string;
  category: SupportCategory;
  priority: SupportPriority;
  subject: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  pageContext: string;
  status: SupportStatus;
  emailSentAt?: string;
  emailError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupportTicketInput {
  companyId: string;
  userId?: string;
  submittedByName: string;
  category: SupportCategory;
  priority: SupportPriority;
  subject: string;
  description: string;
  contactEmail: string;
  contactPhone?: string;
  pageContext?: string;
}
