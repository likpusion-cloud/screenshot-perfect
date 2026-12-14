import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { MessageCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { keys, useChats, useServers } from "@/lib/data";
import { useUserId } from "@/hooks/use-user";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InitialsBadge } from "./UserAvatar";

const item =
  "group relative flex size-12 items-center justify-center rounded-2xl transition-all data-[status=active]:rounded-xl";

export function ServerRail({ className }: { className?: string }) {
  const me = useUserId();
  const { data: servers = [] } = useServers();
  const { data: chats = [] } = useChats();
  const unread = chats.some((c) => {
    const mine = c.members.find((m) => m.user_id === me);
    return mine ? new Date(c.last_message_at) > new Date(mine.last_read_at) : false;
  });

  return (
    <nav
      aria-label="Серверы"
      className={cn(
        "w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-rail py-3",
        className,
      )}
    >
      <Link
        to="/app"
        activeOptions={{ exact: true }}
        aria-label="Личные сообщения"
        className={cn(
          item,
          "bg-elevated text-foreground hover:bg-primary data-[status=active]:bg-primary",
        )}
      >
        <MessageCircle className="size-6" />
        {unread && (
          <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-[3px] border-rail bg-destructive" />
        )}
      </Link>
      <span className="h-px w-8 bg-border" />
      {servers.map((s) => (
        <Link
          key={s.id}
          to="/app/s/$serverId"
          params={{ serverId: s.id }}
          aria-label={s.name}
          title={s.name}
          className={item}
        >
          <span className="absolute -left-3 h-2 w-1.5 rounded-r-full bg-foreground opacity-0 transition-all group-data-[status=active]:h-9 group-data-[status=active]:opacity-100" />
          <InitialsBadge
            seed={s.id}
            label={s.name}
            src={s.icon_url}
            className="size-12 rounded-[inherit] text-sm"
          />
        </Link>
      ))}
      <AddServerDialog />
    </nav>
  );
}

function AddServerDialog() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const done = async (serverId: string) => {
    await queryClient.invalidateQueries({ queryKey: keys.servers });
    setOpen(false);
    setName("");
    setCode("");
    void navigate({ to: "/app/s/$serverId", params: { serverId } });
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("create_server", { p_name: name.trim() });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    await done(data);
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    const clean = code.trim().split("/").filter(Boolean).pop() ?? "";
    if (!clean) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("join_server", { p_code: clean });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    await done(data);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          aria-label="Добавить сервер"
          className={cn(
            item,
            "bg-elevated text-online hover:bg-online hover:text-primary-foreground",
          )}
        >
          <Plus className="size-6" />
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавить сервер</DialogTitle>
          <DialogDescription>
            Создайте свой сервер или присоединитесь по приглашению.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="create">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="create">Создать</TabsTrigger>
            <TabsTrigger value="join">Присоединиться</TabsTrigger>
          </TabsList>
          <TabsContent value="create">
            <form onSubmit={create} className="space-y-3 pt-2">
              <Label htmlFor="server-name">Название сервера</Label>
              <Input
                id="server-name"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button type="submit" className="w-full" disabled={busy || !name.trim()}>
                Создать сервер
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="join">
            <form onSubmit={join} className="space-y-3 pt-2">
              <Label htmlFor="invite-code">Ссылка или код приглашения</Label>
              <Input id="invite-code" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button type="submit" className="w-full" disabled={busy || !code.trim()}>
                Присоединиться
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
