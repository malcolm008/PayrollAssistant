import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  CreateSupportTicketInput,
  SupportCategory,
  SupportPriority,
  SupportStatus,
  SupportTicket,
} from "../types/support";

interface SupportTicketRow {
  id: string;
  company_id: string;
  user_id: string | null;
  submitted_by_name: string;
  ticket_code: string;
  category: SupportCategory;
  priority: SupportPriority;
  subject: string;
  description: string;
  contact_email: string;
  contact_phone: string;
  page_context: string;
  status: SupportStatus;
  created_at: string;
  updated_at: string;
}

const COLUMNS = [
  "id",
  "company_id",
  "user_id",
  "submitted_by_name",
  "ticket_code",
  "category",
  "priority",
  "subject",
  "description",
  "contact_email",
  "contact_phone",
  "page_context",
  "status",
  "created_at",
  "updated_at",
].join(", ");

function localStorageKey(companyId: string): string {
  return `payroll-support-tickets:${companyId || "default"}`;
}

function readLocalTickets(companyId: string): SupportTicket[] {
  try {
    const raw = localStorage.getItem(localStorageKey(companyId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SupportTicket[]) : [];
  } catch {
    return [];
  }
}

function writeLocalTickets(companyId: string, tickets: SupportTicket[]) {
  try {
    localStorage.setItem(localStorageKey(companyId), JSON.stringify(tickets));
  } catch {
    // Ignore storage limits
  }
}

function mapRow(row: SupportTicketRow): SupportTicket {
  return {
    id: row.id,
    companyId: row.company_id,
    userId: row.user_id ?? undefined,
    submittedByName: row.submitted_by_name ?? "",
    ticketCode: row.ticket_code,
    category: row.category,
    priority: row.priority,
    subject: row.subject,
    description: row.description,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone ?? "",
    pageContext: row.page_context ?? "",
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateTicketCode(): string {
  const ym = new Date().toISOString().slice(0, 7).replace("-", "");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SUP-${ym}-${suffix}`;
}

export async function fetchSupportTickets(
  companyId: string,
): Promise<SupportTicket[]> {
  if (!companyId) return [];

  const { data, error } = await supabase
    .from("support_tickets")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return readLocalTickets(companyId);
  }

  const mapped = ((data ?? []) as unknown as SupportTicketRow[]).map(mapRow);
  writeLocalTickets(companyId, mapped);
  return mapped;
}

export async function createSupportTicket(
  input: CreateSupportTicketInput,
): Promise<{ ticket: SupportTicket; savedRemotely: boolean }> {
  const subject = input.subject.trim();
  const description = input.description.trim();
  const contactEmail = input.contactEmail.trim();

  if (!subject) throw new Error("Please enter a short issue subject.");
  if (!description) throw new Error("Please describe the issue or request.");
  if (!contactEmail) throw new Error("Please provide a contact email.");

  const now = new Date().toISOString();
  const ticketCode = generateTicketCode();

  const { data, error } = await supabase
    .from("support_tickets")
    .insert({
      company_id: input.companyId,
      user_id: input.userId ?? null,
      submitted_by_name: input.submittedByName.trim(),
      ticket_code: ticketCode,
      category: input.category,
      priority: input.priority,
      subject,
      description,
      contact_email: contactEmail,
      contact_phone: (input.contactPhone ?? "").trim(),
      page_context: (input.pageContext ?? "").trim(),
      status: "open",
      created_at: now,
      updated_at: now,
    })
    .select(COLUMNS)
    .single();

  const fallbackTicket: SupportTicket = {
    id: crypto.randomUUID(),
    companyId: input.companyId,
    userId: input.userId,
    submittedByName: input.submittedByName.trim(),
    ticketCode,
    category: input.category,
    priority: input.priority,
    subject,
    description,
    contactEmail,
    contactPhone: (input.contactPhone ?? "").trim(),
    pageContext: (input.pageContext ?? "").trim(),
    status: "open",
    createdAt: now,
    updatedAt: now,
  };

  if (error || !data) {
    const existing = readLocalTickets(input.companyId);
    writeLocalTickets(input.companyId, [fallbackTicket, ...existing]);
    return { ticket: fallbackTicket, savedRemotely: false };
  }

  const created = mapRow(data as unknown as SupportTicketRow);
  const existing = readLocalTickets(input.companyId).filter(
    (t) => t.id !== created.id,
  );
  writeLocalTickets(input.companyId, [created, ...existing]);

  void logSystemNotification({
    companyId: input.companyId,
    category: "system",
    severity: input.priority === "urgent" ? "warning" : "info",
    title: `Support Ticket Submitted (${created.ticketCode})`,
    message: `${created.subject} — Submitted by ${created.submittedByName || created.contactEmail}.`,
    actionPath: "/settings?tab=support",
    actorId: input.userId,
    actorName: input.submittedByName,
  });

  return { ticket: created, savedRemotely: true };
}

export async function updateSupportTicketStatus(
  companyId: string,
  ticketId: string,
  status: SupportStatus,
): Promise<void> {
  const { error } = await supabase
    .from("support_tickets")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", ticketId)
    .eq("company_id", companyId);

  const local = readLocalTickets(companyId).map((t) =>
    t.id === ticketId
      ? { ...t, status, updatedAt: new Date().toISOString() }
      : t,
  );
  writeLocalTickets(companyId, local);

  if (error) {
    console.warn("Ticket status updated locally:", error.message);
  }
}
