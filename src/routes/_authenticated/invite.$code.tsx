import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { InitialsBadge } from "@/components/discore/UserAvatar";
import { Button } from "@/components/ui/button";
import { keys } from "@/lib/data";
import { errorText } from "@/lib/errors";

export const Route = createFileRoute("/_authenticated/invite/$code")({
  head: () => ({
    meta: [
      { title: "Приглашение — Discore" },
      { name: "description", content: "Приглашение на сервер в Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Приглашение — Discore" },
      { property: "og:description", content: "Приглашение на сервер в Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { code } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: invite, isLoading } = useQuery({
    queryKey: ["invite", code],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("invite_preview", { p_code: code });
      if (error) throw error;
      return data[0] ?? null;
    },
  });

  const join = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("join_server", { p_code: code });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.servers });
    void navigate({ to: "/app/s/$serverId", params: { serverId: data }, replace: true });
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-rail px-4 text-foreground">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-panel p-8 text-center">
        {isLoading ? (
          <p className="text-muted-foreground">Загрузка…</p>
        ) : invite ? (
          <>
            <InitialsBadge
              seed={invite.server_id}
              label={invite.server_name}
              src={invite.icon_url}
              className="size-20 rounded-3xl text-2xl"
            />
            <p className="text-sm text-muted-foreground">Вас пригласили на сервер</p>
            <h1 className="text-2xl font-bold break-words">{invite.server_name}</h1>
            <p className="text-sm text-muted-foreground">Участников: {invite.member_count}</p>
            {invite.valid ? (
              <Button className="h-11 w-full" onClick={join} disabled={busy}>
                Присоединиться
              </Button>
            ) : (
              <p className="text-destructive">Это приглашение больше не действует.</p>
            )}
          </>
        ) : (
          <h1 className="text-xl font-bold">Приглашение не найдено</h1>
        )}
        <Button asChild variant="ghost">
          <Link to="/app">Открыть Discore</Link>
        </Button>
      </div>
    </main>
  );
}
