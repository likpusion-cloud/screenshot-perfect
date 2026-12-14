export type Presence = "online" | "idle" | "dnd" | "offline";

const ONLINE_WINDOW_MS = 150_000;

/** What other people see: invisible users and anyone not seen recently are offline. */
export function presenceOf(
  profile: { status: "online" | "idle" | "dnd" | "invisible"; last_seen_at: string },
  now: number = Date.now(),
): Presence {
  if (profile.status === "invisible") return "offline";
  if (now - new Date(profile.last_seen_at).getTime() > ONLINE_WINDOW_MS) return "offline";
  return profile.status;
}

export const PRESENCE_LABEL: Record<Presence, string> = {
  online: "В сети",
  idle: "Отошёл",
  dnd: "Не беспокоить",
  offline: "Не в сети",
};

export const STATUS_LABEL = {
  online: "В сети",
  idle: "Отошёл",
  dnd: "Не беспокоить",
  invisible: "Невидимый",
} as const;
