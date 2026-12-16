import { supabase } from "../lib/supabase";
import type { CreateSystemNotificationInput } from "../types/notification";

export const NOTIFICATIONS_UPDATED_EVENT = "payroll:notifications-updated";

export function emitNotificationsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export async function logSystemNotification(
  input: CreateSystemNotificationInput,
): Promise<void> {
  if (!input.companyId || !input.title.trim()) return;

  try {
    const { error } = await supabase.from("system_notifications").insert({
      company_id: input.companyId,
      category: input.category,
      severity: input.severity ?? "info",
      title: input.title.trim(),
      message: input.message.trim(),
      action_path: input.actionPath ?? null,
      actor_id: input.actorId ?? null,
      actor_name: input.actorName ?? null,
      target_roles: input.targetRoles ?? [],
      metadata: input.metadata ?? {},
    });

    if (error) {
      console.warn("Unable to persist notification:", error.message);
      return;
    }

    emitNotificationsUpdated();
  } catch (err) {
    console.warn("Notification log error:", err);
  }
}
