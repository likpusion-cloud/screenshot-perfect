import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { chatTitle, keys, useChats, useFriends, useRequests } from "@/lib/data";
import { useUserId } from "@/hooks/use-user";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InitialsBadge, UserAvatar } from "./UserAvatar";
import { UserBar } from "./UserBar";

export function HomeSidebar({ className }: { className?: string }) {
  const me = useUserId();
  const { data: chats = [], isLoading } = useChats();
  const { data: requests = [] } = useRequests();
  const incoming = requests.filter((r) => r.receiver_id === me).length;

  return (
    <aside className={cn("min-w-0 flex-col rounded-tl-3xl bg-panel md:rounded-none", className)}>
      <div className="px-4 pt-5 pb-3">
        <h2 className="text-xl font-bold">Сообщения</h2>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Link
            to="/app/friends"
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-elevated px-3 font-medium transition-colors hover:bg-accent data-[status=active]:bg-accent"
          >
            <Users className="size-5 shrink-0" />
            <span className="truncate">Друзья</span>
            {incoming > 0 && (
              <span className="rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">
                {incoming}
              </span>
            )}
          </Link>
          <NewGroupDialog />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2">
        {!isLoading && chats.length === 0 && (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Пока нет переписок. Добавьте друга и напишите ему.
          </p>
        )}
        {chats.map((chat) => {
          const mine = chat.members.find((m) => m.user_id === me);
          const other = chat.members.find((m) => m.user_id !== me);
          const unread = mine
            ? new Date(chat.last_message_at) > new Date(mine.last_read_at)
            : false;
          const title = chatTitle(chat, me);
          return (
            <Link
              key={chat.id}
              to="/app/chat/$chatId"
              params={{ chatId: chat.id }}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-elevated data-[status=active]:bg-elevated"
            >
              {chat.is_direct && other ? (
                <UserAvatar profile={other.profile} size={44} showStatus />
              ) : (
                <InitialsBadge
                  seed={chat.id}
                  label={title}
                  src={chat.avatar_url}
                  className="size-11 rounded-full text-sm"
                />
              )}
              <span className="min-w-0">
                <span
                  className={cn(
                    "block truncate",
                    unread ? "font-bold" : "font-medium text-foreground/90",
                  )}
                >
                  {title}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {chat.is_direct
                    ? other
                      ? `@${other.profile.username}`
                      : ""
                    : `${chat.members.length} участн.`}
                </span>
              </span>
              {unread && (
                <span
                  className="size-2.5 rounded-full bg-primary"
                  aria-label="Есть непрочитанные"
                />
              )}
            </Link>
          );
        })}
      </div>
      <UserBar />
    </aside>
  );
}

function NewGroupDialog() {
  const me = useUserId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: friends = [] } = useFriends(me);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("create_group", {
      p_name: name,
      p_member_ids: picked,
    });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.chats });
    setOpen(false);
    setName("");
    setPicked([]);
    void navigate({ to: "/app/chat/$chatId", params: { chatId: data } });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          aria-label="Создать группу"
          className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="size-5" />
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новая группа</DialogTitle>
          <DialogDescription>Выберите до 9 друзей.</DialogDescription>
        </DialogHeader>
        <Input
          placeholder="Название группы (необязательно)"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {friends.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Сначала добавьте друзей.
            </p>
          )}
          {friends.map((f) => (
            <label
              key={f.id}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-elevated"
            >
              <Checkbox
                checked={picked.includes(f.id)}
                onCheckedChange={(v) =>
                  setPicked((p) => (v === true ? [...p, f.id] : p.filter((id) => id !== f.id)))
                }
              />
              <UserAvatar profile={f} size={32} />
              <span className="min-w-0 truncate">{f.display_name}</span>
            </label>
          ))}
        </div>
        <Button onClick={create} disabled={busy || picked.length < 1 || picked.length > 9}>
          Создать группу
        </Button>
      </DialogContent>
    </Dialog>
  );
}
