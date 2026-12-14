import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Hash, MoreVertical, Users, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CallStage } from "@/components/discore/CallStage";
import { backBtn, ChatHeader, ChatView, headerBtn } from "@/components/discore/ChatView";
import { UserAvatar } from "@/components/discore/UserAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { keys, useChannels, useMembers, useServers } from "@/lib/data";
import { errorText } from "@/lib/errors";

export const Route = createFileRoute("/_authenticated/app/s/$serverId/$channelId")({
  component: ChannelPage,
});

const ROLE_LABEL: Record<string, string> = {
  member: "Участник",
  moderator: "Модератор",
  admin: "Администратор",
};

function ChannelPage() {
  const { serverId, channelId } = Route.useParams();
  const { data: channels, isLoading } = useChannels(serverId);
  const channel = channels?.find((c) => c.id === channelId);
  const back = (
    <Link
      to="/app/s/$serverId"
      params={{ serverId }}
      aria-label="Назад к каналам"
      className={backBtn}
    >
      <ArrowLeft className="size-5" />
    </Link>
  );

  if (!channel) {
    return (
      <section className="flex min-w-0 flex-1 flex-col bg-background">
        <ChatHeader back={back} title={isLoading ? "Загрузка…" : "Канал не найден"} />
      </section>
    );
  }

  if (channel.kind === "voice") {
    return (
      <section className="flex min-w-0 flex-1 flex-col bg-background">
        <ChatHeader
          back={back}
          icon={<Volume2 className="size-5 text-muted-foreground" />}
          title={channel.name}
          actions={<MembersSheet serverId={serverId} />}
        />
        <CallStage
          room={{ kind: "channel", id: channel.id, title: channel.name, serverId }}
          className="flex-1"
        />
      </section>
    );
  }

  return (
    <ChatView
      target={{ kind: "channel", id: channel.id }}
      placeholder={`Написать в #${channel.name}`}
      header={
        <ChatHeader
          back={back}
          icon={<Hash className="size-5 text-muted-foreground" />}
          title={channel.name}
          actions={<MembersSheet serverId={serverId} />}
        />
      }
    />
  );
}

function MembersSheet({ serverId }: { serverId: string }) {
  const { userId } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: servers = [] } = useServers();
  const { data: members = [] } = useMembers(serverId);
  const ownerId = servers.find((s) => s.id === serverId)?.owner_id;
  const myRole = members.find((m) => m.user_id === userId)?.role;
  const isOwner = ownerId === userId;
  const canKick = isOwner || myRole === "admin" || myRole === "moderator";

  const run = async (action: PromiseLike<{ error: unknown }>, ok: string) => {
    const { error } = await action;
    if (error) return void toast.error(errorText(error));
    toast.success(ok);
    await queryClient.invalidateQueries({ queryKey: keys.members(serverId) });
  };

  return (
    <Sheet>
      <SheetTrigger className={headerBtn} aria-label="Участники сервера">
        <Users className="size-5" />
      </SheetTrigger>
      <SheetContent className="flex flex-col gap-4 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Участники — {members.length}</SheetTitle>
          <SheetDescription>Все, кто состоит на этом сервере.</SheetDescription>
        </SheetHeader>
        <ul className="space-y-1 px-4 pb-4">
          {members.map((m) => {
            const manageable =
              m.user_id !== userId && m.user_id !== ownerId && (isOwner || canKick);
            return (
              <li
                key={m.user_id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-1.5"
              >
                <UserAvatar profile={m.profile} size={36} showStatus />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{m.profile.display_name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {m.user_id === ownerId ? "Владелец" : (ROLE_LABEL[m.role] ?? m.role)}
                  </span>
                </span>
                {manageable && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className={headerBtn}
                      aria-label={`Управление: ${m.profile.display_name}`}
                    >
                      <MoreVertical className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {isOwner && (
                        <>
                          <DropdownMenuLabel>Роль</DropdownMenuLabel>
                          {Object.entries(ROLE_LABEL).map(([role, label]) => (
                            <DropdownMenuItem
                              key={role}
                              disabled={m.role === role}
                              onSelect={() =>
                                run(
                                  supabase.rpc("set_member_role", {
                                    p_server_id: serverId,
                                    p_user_id: m.user_id,
                                    p_role: role,
                                  }),
                                  "Роль изменена",
                                )
                              }
                            >
                              {label}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                        </>
                      )}
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() =>
                          run(
                            supabase.rpc("kick_member", {
                              p_server_id: serverId,
                              p_user_id: m.user_id,
                            }),
                            "Участник исключён",
                          )
                        }
                      >
                        Исключить с сервера
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
