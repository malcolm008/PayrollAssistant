import { FunctionsHttpError } from "@supabase/supabase-js";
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
  email_sent_at: string | null;
  email_error: string | null;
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
  "email_sent_at",
  "email_error",
].join(", ");

const SUPPORT_TAB_PATH = "/settings?tab=support";

/* ------------------------------------------------------------------ */
/* Local cache (offline fallback and instant UI updates)               */
/* ------------------------------------------------------------------ */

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

function patchLocalTicket(
  companyId: string,
  ticketId: string,
  patch: Partial<SupportTicket>,
) {
  const updated = readLocalTickets(companyId).map((t) =>
    t.id === ticketId ? { ...t, ...patch } : t,
  );
  writeLocalTickets(companyId, updated);
}

/* ------------------------------------------------------------------ */
/* Mapping                                                             */
/* ------------------------------------------------------------------ */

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
    emailSentAt: row.email_sent_at ?? undefined,
    emailError: row.email_error ?? undefined,
  };
}

function generateTicketCode(): string {
  const ym = new Date().toISOString().slice(0, 7).replace("-", "");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SUP-${ym}-${suffix}`;
}

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Create                                                              */
/* ------------------------------------------------------------------ */

export async function createSupportTicket(
  input: CreateSupportTicketInput,
): Promise<{ ticket: SupportTicket; savedRemotely: boolean }> {
  const subject = input.subject.trim();
  const description = input.description.trim();
  const contactEmail = input.contactEmail.trim();
  const contactPhone = (input.contactPhone ?? "").trim();
  const pageContext = (input.pageContext ?? "").trim();
  const submittedByName = input.submittedByName.trim();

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
      submitted_by_name: submittedByName,
      ticket_code: ticketCode,
      category: input.category,
      priority: input.priority,
      subject,
      description,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      page_context: pageContext,
      status: "open",
      created_at: now,
      updated_at: now,
    })
    .select(COLUMNS)
    .single();

  if (error || !data) {
    // Keep the request on this device so nothing is lost. It cannot be
    // emailed, because the Edge Function can only load saved tickets.
    const localTicket: SupportTicket = {
      id: crypto.randomUUID(),
      companyId: input.companyId,
      userId: input.userId,
      submittedByName,
      ticketCode,
      category: input.category,
      priority: input.priority,
      subject,
      description,
      contactEmail,
      contactPhone,
      pageContext,
      status: "open",
      createdAt: now,
      updatedAt: now,
    };
    writeLocalTickets(input.companyId, [
      localTicket,
      ...readLocalTickets(input.companyId),
    ]);
    return { ticket: localTicket, savedRemotely: false };
  }

  const created = mapRow(data as unknown as SupportTicketRow);
  writeLocalTickets(input.companyId, [
    created,
    ...readLocalTickets(input.companyId).filter((t) => t.id !== created.id),
  ]);

  void logSystemNotification({
    companyId: input.companyId,
    category: "system",
    severity: input.priority === "urgent" ? "warning" : "info",
    title: `Support Ticket Submitted (${created.ticketCode})`,
    message: `${created.subject}. Submitted by ${created.submittedByName || created.contactEmail}.`,
    actionPath: SUPPORT_TAB_PATH,
    actorId: input.userId,
    actorName: submittedByName,
  });

  return { ticket: created, savedRemotely: true };
}

/* ------------------------------------------------------------------ */
/* Email delivery to the support desk                                  */
/* ------------------------------------------------------------------ */

/**
 * Asks the send-support-email Edge Function to email the ticket to the
 * support desk. Records the result on the ticket and in the notification feed.
 */
export async function notifySupportDesk(
  ticket: SupportTicket,
  savedRemotely: boolean,
): Promise<{ sent: boolean; error?: string }> {
  if (!savedRemotely) {
    return {
      sent: false,
      error: "This request is saved on this device only, so it cannot be emailed.",
    };
  }

  const { data, error } = await supabase.functions.invoke(
    "send-support-email",
    { body: { ticketId: ticket.id } },
  );

  let serverError: string | undefined;
  if (error) {
    if (error instanceof FunctionsHttpError) {
      try {
        const body = (await error.context.json()) as {
          error?: string;
          message?: string;
          msg?: string;
        };
        serverError = body?.error ?? body?.message ?? body?.msg;
      } catch {
        // Fallback to error.message
      }
    }
    serverError = serverError || error.message;
  }

  const sent = !error && Boolean(data?.sent);
  const failure = sent
    ? undefined
    : (serverError ?? data?.error ?? "Email could not be sent");

  patchLocalTicket(ticket.companyId, ticket.id, sent
    ? { emailSentAt: new Date().toISOString(), emailError: undefined }
    : { emailError: failure });

  void logSystemNotification({
    companyId: ticket.companyId,
    category: "system",
    severity: sent ? "success" : "warning",
    title: sent
      ? `Support Request Emailed (${ticket.ticketCode})`
      : `Support Email Failed (${ticket.ticketCode})`,
    message: sent
      ? `Delivered to the support desk. Replies will go to ${ticket.contactEmail}.`
      : "The request is saved but was not emailed. Use Email Directly on the Support page to send it.",
    actionPath: SUPPORT_TAB_PATH,
    actorId: ticket.userId,
    actorName: ticket.submittedByName,
  });

  return { sent, error: failure };
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

export async function updateSupportTicketStatus(
  companyId: string,
  ticketId: string,
  status: SupportStatus,
): Promise<void> {
  const updatedAt = new Date().toISOString();

  const { error } = await supabase
    .from("support_tickets")
    .update({ status, updated_at: updatedAt })
    .eq("id", ticketId)
    .eq("company_id", companyId);

  patchLocalTicket(companyId, ticketId, { status, updatedAt });

  if (error) {
    console.warn("Ticket status updated locally:", error.message);
    return;
  }

  if (status === "closed") {
    const ticket = readLocalTickets(companyId).find((t) => t.id === ticketId);
    void logSystemNotification({
      companyId,
      category: "system",
      severity: "info",
      title: `Support Ticket Closed${ticket ? ` (${ticket.ticketCode})` : ""}`,
      message: ticket?.subject ?? "A support ticket was closed.",
      actionPath: SUPPORT_TAB_PATH,
    });
  }
}