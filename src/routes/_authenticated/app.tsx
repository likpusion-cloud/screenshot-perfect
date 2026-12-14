import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ServerRail } from "@/components/discore/ServerRail";
import { CallBar, IncomingCalls } from "@/components/discore/CallStage";
import { VoiceProvider } from "@/components/discore/voice";
import { keys, useTableRealtime } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Discore" },
      { name: "description", content: "Ваши переписки, друзья и серверы в Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Discore" },
      { property: "og:description", content: "Ваши переписки, друзья и серверы в Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppLayout,
});

function AppLayout() {
  const { userId } = Route.useRouteContext();
  const pathname = useLocation({ select: (l) => l.pathname });
  // On phones the server rail is shown only on list screens, like a native messenger.
  const listScreen = /^\/app\/?$/.test(pathname) || /^\/app\/s\/[^/]+\/?$/.test(pathname);

  useEffect(() => {
    const beat = () =>
      void supabase
        .from("profiles")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", userId)
        .then();
    beat();
    const timer = setInterval(beat, 60_000);
    return () => clearInterval(timer);
  }, [userId]);

  useTableRealtime("friend_requests", null, [keys.requests]);
  useTableRealtime("friendships", `user_id=eq.${userId}`, [keys.friends, keys.requests]);
  useTableRealtime("group_members", `user_id=eq.${userId}`, [keys.chats]);
  useTableRealtime("group_chats", null, [keys.chats]);
  useTableRealtime("server_members", `user_id=eq.${userId}`, [keys.servers]);
  useTableRealtime("voice_sessions", null, [["voice-sessions"]]);

  return (
    <VoiceProvider>
      <div className="flex h-dvh flex-col overflow-hidden bg-rail text-foreground">
        <div className="flex min-h-0 flex-1">
          <ServerRail className={listScreen ? "flex" : "hidden md:flex"} />
          <div className="flex min-w-0 flex-1">
            <Outlet />
          </div>
        </div>
        <CallBar />
        <IncomingCalls />
      </div>
    </VoiceProvider>
  );
}
