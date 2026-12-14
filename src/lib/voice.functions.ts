import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { voiceChannelName } from "./voice-room";

const input = z.object({ kind: z.enum(["chat", "channel"]), id: z.string().uuid() });

/** Mints a short-lived Agora token, only for a chat or voice channel the caller is a member of. */
export const getVoiceToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }) => {
    const appId = process.env["AGORA_APP_ID"];
    const certificate = process.env["AGORA_APP_CERTIFICATE"];
    if (!appId || !certificate) return { ok: false as const, error: "not_configured" as const };

    // Row-level security returns the row only to members.
    const allowed =
      data.kind === "channel"
        ? await context.supabase
            .from("server_channels")
            .select("id")
            .eq("id", data.id)
            .eq("kind", "voice")
            .maybeSingle()
        : await context.supabase.from("group_chats").select("id").eq("id", data.id).maybeSingle();
    if (allowed.error || !allowed.data) return { ok: false as const, error: "forbidden" as const };

    const channel = voiceChannelName(data.kind, data.id);
    const { buildRtcToken } = await import("./voice.server");
    const { token, expiresIn } = buildRtcToken(appId, certificate, channel, context.userId);
    return { ok: true as const, appId, channel, token, uid: context.userId, expiresIn };
  });
