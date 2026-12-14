import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Check, MessageCircle, MoreVertical, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchBlocks, keys, useFriends, useRequests, type Profile } from "@/lib/data";
import { useUserId } from "@/hooks/use-user";
import { errorText } from "@/lib/errors";
import { PRESENCE_LABEL, presenceOf } from "@/lib/presence";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserAvatar } from "./UserAvatar";

function Row({
  profile,
  sub,
  children,
}: {
  profile: Profile;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-elevated">
      <UserAvatar profile={profile} size={42} showStatus />
      <span className="min-w-0">
        <span className="block truncate font-medium">{profile.display_name}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">{children}</span>
    </li>
  );
}

const iconBtn =
  "flex size-10 items-center justify-center rounded-full bg-elevated text-foreground transition-colors hover:bg-accent";

export function FriendsPanel({ className }: { className?: string }) {
  const me = useUserId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: friends = [] } = useFriends(me);
  const { data: requests = [] } = useRequests();
  const { data: blocks = [] } = useQuery({ queryKey: keys.blocks, queryFn: fetchBlocks });
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);

  const incoming = requests.filter((r) => r.receiver_id === me);
  const outgoing = requests.filter((r) => r.sender_id === me);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.friends }),
      queryClient.invalidateQueries({ queryKey: keys.requests }),
      queryClient.invalidateQueries({ queryKey: keys.blocks }),
    ]);

  const run = async (action: PromiseLike<{ error: unknown }>, ok?: string) => {
    const { error } = await action;
    if (error) return void toast.error(errorText(error));
    if (ok) toast.success(ok);
    await refresh();
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const name = username.trim().replace(/^@/, "");
    if (!name) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("send_friend_request", { p_username: name });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    toast.success(data === "accepted" ? "Вы теперь друзья!" : "Запрос отправлен");
    setUsername("");
    await refresh();
  };

  const openDm = async (userId: string) => {
    const { data, error } = await supabase.rpc("open_dm", { p_user_id: userId });
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.chats });
    void navigate({ to: "/app/chat/$chatId", params: { chatId: data } });
  };

  return (
    <section className={cn("min-w-0 flex-1 flex-col bg-background", className)}>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <Link
          to="/app"
          aria-label="Назад"
          className="flex size-10 items-center justify-center rounded-full hover:bg-elevated md:hidden"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-bold">Друзья</h1>
      </header>

      <Tabs defaultValue="all" className="flex min-h-0 flex-1 flex-col p-3">
        <TabsList className="grid w-full max-w-xl grid-cols-4">
          <TabsTrigger value="all">Все</TabsTrigger>
          <TabsTrigger value="requests">
            Запросы{incoming.length > 0 ? ` · ${incoming.length}` : ""}
          </TabsTrigger>
          <TabsTrigger value="add">Добавить</TabsTrigger>
          <TabsTrigger value="blocked">Блок</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="min-h-0 flex-1 overflow-y-auto">
          {friends.length === 0 && (
            <p className="py-12 text-center text-muted-foreground">
              У вас пока нет друзей. Откройте вкладку «Добавить».
            </p>
          )}
          <ul>
            {friends.map((f) => (
              <Row key={f.id} profile={f} sub={f.custom_status || PRESENCE_LABEL[presenceOf(f)]}>
                <button
                  className={iconBtn}
                  aria-label={`Написать ${f.display_name}`}
                  onClick={() => openDm(f.id)}
                >
                  <MessageCircle className="size-5" />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger className={iconBtn} aria-label={`Ещё: ${f.display_name}`}>
                    <MoreVertical className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() =>
                        run(supabase.rpc("remove_friend", { p_user_id: f.id }), "Удалён из друзей")
                      }
                    >
                      Удалить из друзей
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        run(
                          supabase.rpc("block_user", { p_user_id: f.id }),
                          "Пользователь заблокирован",
                        )
                      }
                    >
                      Заблокировать
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </Row>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="requests" className="min-h-0 flex-1 overflow-y-auto">
          {requests.length === 0 && (
            <p className="py-12 text-center text-muted-foreground">Запросов нет.</p>
          )}
          <ul>
            {incoming.map((r) => (
              <Row key={r.id} profile={r.sender} sub={`@${r.sender.username} · входящий запрос`}>
                <button
                  className={cn(iconBtn, "text-online")}
                  aria-label={`Принять запрос от ${r.sender.display_name}`}
                  onClick={() =>
                    run(
                      supabase.rpc("accept_friend_request", { p_request_id: r.id }),
                      "Запрос принят",
                    )
                  }
                >
                  <Check className="size-5" />
                </button>
                <button
                  className={cn(iconBtn, "text-destructive")}
                  aria-label={`Отклонить запрос от ${r.sender.display_name}`}
                  onClick={() => run(supabase.from("friend_requests").delete().eq("id", r.id))}
                >
                  <X className="size-5" />
                </button>
              </Row>
            ))}
            {outgoing.map((r) => (
              <Row
                key={r.id}
                profile={r.receiver}
                sub={`@${r.receiver.username} · исходящий запрос`}
              >
                <button
                  className={cn(iconBtn, "text-destructive")}
                  aria-label={`Отменить запрос для ${r.receiver.display_name}`}
                  onClick={() => run(supabase.from("friend_requests").delete().eq("id", r.id))}
                >
                  <X className="size-5" />
                </button>
              </Row>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="add">
          <form onSubmit={add} className="max-w-xl space-y-3 pt-2">
            <p className="text-sm text-muted-foreground">
              Введите имя пользователя, чтобы отправить запрос в друзья.
            </p>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Input
                aria-label="Имя пользователя"
                placeholder="имя_пользователя"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <Button type="submit" disabled={busy || !username.trim()}>
                Отправить запрос
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="blocked" className="min-h-0 flex-1 overflow-y-auto">
          {blocks.length === 0 && (
            <p className="py-12 text-center text-muted-foreground">Заблокированных нет.</p>
          )}
          <ul>
            {blocks.map((b) => (
              <Row key={b.blocked_id} profile={b.blocked} sub={`@${b.blocked.username}`}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    run(
                      supabase
                        .from("user_blocks")
                        .delete()
                        .eq("blocker_id", me)
                        .eq("blocked_id", b.blocked_id),
                      "Разблокирован",
                    )
                  }
                >
                  Разблокировать
                </Button>
              </Row>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </section>
  );
}
