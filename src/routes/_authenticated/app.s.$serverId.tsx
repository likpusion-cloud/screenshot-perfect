import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ChevronDown, Copy, Hash, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "@/components/discore/UserAvatar";
import { useVoiceSessions } from "@/components/discore/voice";
import { UserBar } from "@/components/discore/UserBar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  keys,
  useChannels,
  useMembers,
  useServers,
  useTableRealtime,
  type Server,
} from "@/lib/data";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/app/s/$serverId")({
  head: () => ({
    meta: [
      { title: "Сервер — Discore" },
      { name: "description", content: "Каналы и участники сервера в Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Сервер — Discore" },
      { property: "og:description", content: "Каналы и участники сервера в Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ServerLayout,
});

type DialogKind = "invite" | "channel" | "delete" | null;

function ServerLayout() {
  const { serverId } = Route.useParams();
  const { userId } = Route.useRouteContext();
  const { channelId } = useParams({ strict: false });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: servers, isLoading } = useServers();
  const { data: channels = [] } = useChannels(serverId);
  const { data: members = [] } = useMembers(serverId);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const { data: voice = [] } = useVoiceSessions();

  useTableRealtime("server_channels", `server_id=eq.${serverId}`, [keys.channels(serverId)]);
  useTableRealtime("server_members", `server_id=eq.${serverId}`, [keys.members(serverId)]);

  const server = servers?.find((s) => s.id === serverId);
  if (!server) {
    return (
      <section className="flex flex-1 flex-col items-center justify-center gap-4 rounded-tl-3xl bg-panel p-8 text-center md:rounded-none">
        <p className="text-muted-foreground">
          {isLoading ? "Загрузка…" : "Сервер не найден или вы больше не его участник."}
        </p>
        {!isLoading && (
          <Button asChild variant="secondary">
            <Link to="/app">К сообщениям</Link>
          </Button>
        )}
      </section>
    );
  }

  const isOwner = server.owner_id === userId;
  const canManage = isOwner || members.some((m) => m.user_id === userId && m.role === "admin");
  const categories = [...new Set(channels.map((c) => c.category))];

  const leave = async () => {
    const { error } = await supabase
      .from("server_members")
      .delete()
      .eq("server_id", serverId)
      .eq("user_id", userId);
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.servers });
    void navigate({ to: "/app" });
  };
  const destroy = async () => {
    const { error } = await supabase.from("servers").delete().eq("id", serverId);
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.servers });
    void navigate({ to: "/app" });
  };

  return (
    <>
      <aside
        className={cn(
          "min-w-0 flex-col rounded-tl-3xl bg-panel md:w-72 md:flex-none md:rounded-none",
          channelId ? "hidden md:flex" : "flex flex-1",
        )}
      >
        <DropdownMenu>
          <DropdownMenuTrigger className="grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-4 text-left hover:bg-elevated">
            <span className="truncate text-lg font-bold">{server.name}</span>
            <ChevronDown className="size-5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60">
            <DropdownMenuItem onSelect={() => setDialog("invite")}>
              Пригласить людей
            </DropdownMenuItem>
            {canManage && (
              <DropdownMenuItem onSelect={() => setDialog("channel")}>
                Создать канал
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {isOwner ? (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() => setDialog("delete")}
              >
                Удалить сервер
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={leave}
              >
                Покинуть сервер
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3" aria-label="Каналы">
          {categories.map((cat) => (
            <div key={cat} className="mb-4">
              {cat && (
                <h3 className="px-2 pb-1 text-sm font-semibold text-muted-foreground">{cat}</h3>
              )}
              {channels
                .filter((c) => c.category === cat)
                .map((c) => (
                  <div key={c.id}>
                    <Link
                      to="/app/s/$serverId/$channelId"
                      params={{ serverId, channelId: c.id }}
                      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground data-[status=active]:bg-elevated data-[status=active]:text-foreground"
                    >
                      {c.kind === "voice" ? (
                        <Volume2 className="size-5" />
                      ) : (
                        <Hash className="size-5" />
                      )}
                      <span className="truncate font-medium">{c.name}</span>
                    </Link>
                    {voice
                      .filter((v) => v.channel_id === c.id)
                      .map((v) => (
                        <div
                          key={v.user_id}
                          className="ml-9 flex items-center gap-2 py-1 text-sm text-muted-foreground"
                        >
                          <UserAvatar profile={v.profile} size={22} />
                          <span className="truncate">{v.profile.display_name}</span>
                        </div>
                      ))}
                  </div>
                ))}
            </div>
          ))}
        </nav>
        <UserBar />
      </aside>

      <Outlet />

      <InviteDialog
        open={dialog === "invite"}
        onClose={() => setDialog(null)}
        server={server}
        me={userId}
      />
      <ChannelDialog
        open={dialog === "channel"}
        onClose={() => setDialog(null)}
        serverId={serverId}
        nextPosition={channels.length}
      />
      <AlertDialog open={dialog === "delete"} onOpenChange={(o) => !o && setDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить сервер «{server.name}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Все каналы и сообщения сервера будут удалены безвозвратно.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={destroy}>Удалить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const EXPIRY: Record<string, { label: string; minutes: number | null }> = {
  "30m": { label: "30 минут", minutes: 30 },
  "1d": { label: "1 день", minutes: 60 * 24 },
  "7d": { label: "7 дней", minutes: 60 * 24 * 7 },
  never: { label: "Бессрочно", minutes: null },
};
const USES = ["0", "1", "5", "10", "25", "100"];
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function InviteDialog({
  open,
  onClose,
  server,
  me,
}: {
  open: boolean;
  onClose: () => void;
  server: Server;
  me: string;
}) {
  const [expiry, setExpiry] = useState("7d");
  const [uses, setUses] = useState("0");
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const code = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) =>
      ALPHABET.charAt(b % ALPHABET.length),
    ).join("");
    const minutes = EXPIRY[expiry]?.minutes ?? null;
    const { error } = await supabase.from("invitations").insert({
      code,
      server_id: server.id,
      created_by: me,
      expires_at: minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : null,
      max_uses: uses === "0" ? null : Number(uses),
    });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    setLink(`${window.location.origin}/invite/${code}`);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setLink(null);
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Пригласить на «{server.name}»</DialogTitle>
          <DialogDescription>
            Отправьте ссылку тому, кого хотите позвать на сервер.
          </DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              readOnly
              value={link}
              aria-label="Ссылка-приглашение"
              onFocus={(e) => e.target.select()}
            />
            <Button
              onClick={() =>
                navigator.clipboard.writeText(link).then(
                  () => toast.success("Ссылка скопирована"),
                  () => toast.error("Не удалось скопировать — выделите ссылку вручную"),
                )
              }
            >
              <Copy className="size-4" /> Копировать
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Срок действия</Label>
                <Select value={expiry} onValueChange={setExpiry}>
                  <SelectTrigger aria-label="Срок действия">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(EXPIRY).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Число использований</Label>
                <Select value={uses} onValueChange={setUses}>
                  <SelectTrigger aria-label="Число использований">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {USES.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u === "0" ? "Без ограничений" : u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button className="w-full" onClick={create} disabled={busy}>
              Создать ссылку
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChannelDialog({
  open,
  onClose,
  serverId,
  nextPosition,
}: {
  open: boolean;
  onClose: () => void;
  serverId: string;
  nextPosition: number;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("text");
  const [busy, setBusy] = useState(false);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("server_channels").insert({
      server_id: serverId,
      name: name.trim(),
      kind,
      category: kind === "voice" ? "Голосовые каналы" : "Текстовые каналы",
      position: nextPosition,
    });
    setBusy(false);
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.channels(serverId) });
    setName("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Создать канал</DialogTitle>
          <DialogDescription>Выберите тип и название канала.</DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="space-y-4">
          <div className="space-y-2">
            <Label>Тип канала</Label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger aria-label="Тип канала">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Текстовый</SelectItem>
                <SelectItem value="voice">Голосовой</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="channel-name">Название канала</Label>
            <Input
              id="channel-name"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy || !name.trim()}>
            Создать канал
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
