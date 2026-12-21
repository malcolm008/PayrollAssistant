import nodemailer from "npm:nodemailer@6.9.13";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c] as string,
  );

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed" }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return json({ ok: false, error: "Missing Authorization header" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = authHeader.replace(/^Bearer\s+/i, "");
  const { data: authData, error: authError } =
    await userClient.auth.getUser(token);
  if (authError || !authData.user) {
    return json(
      { ok: false, error: authError?.message ?? "Not signed in" },
      401,
    );
  }

  const body = await req.json().catch(() => ({}));
  const ticketId = typeof body.ticketId === "string" ? body.ticketId : "";
  if (!ticketId) {
    return json({ ok: false, error: "ticketId is required" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: ticket, error: ticketError } = await admin
    .from("support_tickets")
    .select("*")
    .eq("id", ticketId)
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (ticketError || !ticket) {
    return json(
      {
        ok: false,
        error: ticketError?.message ?? "Ticket not found",
      },
      404,
    );
  }

  if (ticket.email_sent_at) {
    return json({ ok: true, sent: true, alreadySent: true });
  }

  const smtpHost = Deno.env.get("SMTP_HOST")?.trim();
  const smtpUser = Deno.env.get("SMTP_USER")?.trim();
  const smtpPass = Deno.env.get("SMTP_PASS");
  const smtpPort = Number(Deno.env.get("SMTP_PORT") ?? 465);
  const to =
    Deno.env.get("SUPPORT_TO")?.trim() || smtpUser || "support@mecs.co.tz";

  if (!smtpHost || !smtpUser || !smtpPass) {
    const missingMsg =
      "SMTP_HOST, SMTP_USER, or SMTP_PASS secret is not configured in Supabase Edge Function Secrets.";
    await admin
      .from("support_tickets")
      .update({ email_error: missingMsg })
      .eq("id", ticketId);
    return json({ ok: false, sent: false, error: missingMsg }, 500);
  }

  const subject = `[${ticket.ticket_code}] [${String(ticket.priority).toUpperCase()}] ${ticket.subject}`;

  const textLines = [
    `Ticket: ${ticket.ticket_code}`,
    `Priority: ${ticket.priority}`,
    `Category: ${ticket.category}`,
    `Submitted by: ${ticket.submitted_by_name}`,
    `Reply to: ${ticket.contact_email}`,
    ticket.contact_phone ? `Phone: ${ticket.contact_phone}` : "",
    ticket.page_context ? `Diagnostics: ${ticket.page_context}` : "",
    "",
    ticket.description,
  ].filter(Boolean);

  const html = `
    <table style="font-family:Arial,sans-serif;font-size:13px;border-collapse:collapse">
      <tr><td style="padding:4px 12px 4px 0;color:#555">Ticket</td><td><strong>${escapeHtml(ticket.ticket_code)}</strong></td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#555">Priority</td><td>${escapeHtml(ticket.priority)}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#555">Category</td><td>${escapeHtml(ticket.category)}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#555">Submitted by</td><td>${escapeHtml(ticket.submitted_by_name)}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#555">Reply to</td><td>${escapeHtml(ticket.contact_email)}</td></tr>
      ${ticket.contact_phone ? `<tr><td style="padding:4px 12px 4px 0;color:#555">Phone</td><td>${escapeHtml(ticket.contact_phone)}</td></tr>` : ""}
    </table>
    <h3 style="font-family:Arial,sans-serif;font-size:14px;margin:16px 0 6px">${escapeHtml(ticket.subject)}</h3>
    <div style="font-family:Arial,sans-serif;font-size:13px;white-space:pre-wrap;border-left:3px solid #ccc;padding-left:10px">${escapeHtml(ticket.description)}</div>
    ${ticket.page_context ? `<p style="font-family:Arial,sans-serif;font-size:11px;color:#777;margin-top:16px">Diagnostics: ${escapeHtml(ticket.page_context)}</p>` : ""}
  `;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });

  try {
    await transporter.sendMail({
      from: `"Payroll Support Requests" <${smtpUser}>`,
      to,
      replyTo: ticket.contact_email,
      subject,
      text: textLines.join("\n"),
      html,
    });

    await admin
      .from("support_tickets")
      .update({ email_sent_at: new Date().toISOString(), email_error: null })
      .eq("id", ticketId);

    return json({ ok: true, sent: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "SMTP error";
    console.error("send-support-email failed:", message);

    await admin
      .from("support_tickets")
      .update({ email_error: message })
      .eq("id", ticketId);

    return json(
      { ok: false, sent: false, error: `Email could not be sent: ${message}` },
      502,
    );
  }
});
