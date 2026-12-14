/** Agora channel name for a chat call or a server voice channel (max 64 chars, no hyphens needed). */
export function voiceChannelName(kind: "chat" | "channel", id: string): string {
  return `${kind === "chat" ? "c" : "v"}_${id.replaceAll("-", "")}`;
}

/** A voice session row counts as live while its heartbeat is fresh. */
export const VOICE_SESSION_TTL_MS = 60_000;
