import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Headphones,
  HeadphoneOff,
  Maximize,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  Settings2,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import type { ILocalVideoTrack, IRemoteVideoTrack } from "agora-rtc-sdk-ng";
import { useUserId } from "@/hooks/use-user";
import { useChats, useProfile, chatTitle } from "@/lib/data";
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
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { UserAvatar } from "./UserAvatar";
import { useVoice, useVoiceSessions, type Room } from "./voice";

const ctl =
  "flex size-12 items-center justify-center rounded-full bg-elevated text-foreground transition-colors hover:bg-accent";
const ctlOff = "bg-foreground text-background hover:bg-foreground/90";

function Tile({
  uid,
  track,
  speaking,
  muted,
  isMe,
}: {
  uid: string;
  track: ILocalVideoTrack | IRemoteVideoTrack | null;
  speaking: boolean;
  muted: boolean;
  isMe: boolean;
}) {
  const { data: profile } = useProfile(uid);
  const { volumes, setVolume } = useVoice();
  const holder = useRef<HTMLDivElement>(null);
  const tile = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = holder.current;
    if (!track || !el) return;
    track.play(el, { fit: "contain" });
    return () => track.stop();
  }, [track]);

  return (
    <div
      ref={tile}
      data-testid="call-tile"
      className={cn(
        "relative flex aspect-[4/3] min-h-0 items-center justify-center overflow-hidden rounded-2xl bg-panel ring-2 transition-shadow",
        speaking ? "ring-online" : "ring-transparent",
      )}
    >
      {track ? (
        <div ref={holder} className="absolute inset-0 bg-rail" />
      ) : (
        profile && <UserAvatar profile={profile} size={80} />
      )}
      <span className="absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-lg bg-rail/80 px-2 py-1 text-sm">
        {muted && (
          <MicOff className="size-3.5 shrink-0 text-destructive" aria-label="Микрофон выключен" />
        )}
        <span className="truncate">
          {profile?.display_name ?? "…"}
          {isMe ? " (вы)" : ""}
        </span>
      </span>
      <span className="absolute top-2 right-2 flex gap-1">
        {!isMe && (
          <Popover>
            <PopoverTrigger
              aria-label={`Громкость: ${profile?.display_name ?? ""}`}
              className="flex size-8 items-center justify-center rounded-full bg-rail/80 hover:bg-rail"
            >
              <Volume2 className="size-4" />
            </PopoverTrigger>
            <PopoverContent className="w-56">
              <Label className="mb-3 block">Громкость: {volumes[uid] ?? 100}%</Label>
              <Slider
                min={0}
                max={200}
                step={5}
                value={[volumes[uid] ?? 100]}
                onValueChange={(v) => setVolume(uid, v[0] ?? 100)}
              />
            </PopoverContent>
          </Popover>
        )}
        {track && (
          <button
            aria-label="На весь экран"
            className="flex size-8 items-center justify-center rounded-full bg-rail/80 hover:bg-rail"
            onClick={() =>
              void tile.current
                ?.requestFullscreen?.()
                .catch(() => toast.error("Полноэкранный режим недоступен"))
            }
          >
            <Maximize className="size-4" />
          </button>
        )}
      </span>
    </div>
  );
}

function DevicesDialog() {
  const { listDevices, setDevice } = useVoice();
  const [devices, setDevices] = useState<Awaited<ReturnType<typeof listDevices>> | null>(null);
  const groups = [
    { kind: "mic", label: "Микрофон" },
    { kind: "cam", label: "Камера" },
    { kind: "speaker", label: "Динамики" },
  ] as const;

  return (
    <Dialog onOpenChange={(open) => open && void listDevices().then(setDevices)}>
      <DialogTrigger className={ctl} aria-label="Устройства">
        <Settings2 className="size-5" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Устройства</DialogTitle>
          <DialogDescription>Выберите микрофон, камеру и динамики для звонка.</DialogDescription>
        </DialogHeader>
        {groups.map((g) => {
          const list = (devices?.[g.kind] ?? []).filter((d) => d.deviceId);
          return (
            <div key={g.kind} className="space-y-2">
              <Label>{g.label}</Label>
              {list.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {devices
                    ? "Устройства не найдены или браузер не даёт их выбирать."
                    : "Поиск устройств…"}
                </p>
              ) : (
                <Select onValueChange={(id) => void setDevice(g.kind, id)}>
                  <SelectTrigger aria-label={g.label}>
                    <SelectValue placeholder="По умолчанию" />
                  </SelectTrigger>
                  <SelectContent>
                    {list.map((d) => (
                      <SelectItem key={d.deviceId} value={d.deviceId}>
                        {d.label || "Без названия"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          );
        })}
      </DialogContent>
    </Dialog>
  );
}

export function CallStage({ room, className }: { room: Room; className?: string }) {
  const me = useUserId();
  const v = useVoice();
  const { data: sessions = [] } = useVoiceSessions();
  const here = v.status !== "idle" && v.room?.kind === room.kind && v.room.id === room.id;
  const present = sessions.filter((s) =>
    room.kind === "chat" ? s.chat_id === room.id : s.channel_id === room.id,
  );

  if (!here) {
    return (
      <div
        className={cn("flex flex-col items-center justify-center gap-4 p-6 text-center", className)}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {present.map((s) => (
            <span
              key={s.user_id}
              className="flex items-center gap-2 rounded-full bg-panel py-1 pr-3 pl-1 text-sm"
            >
              <UserAvatar profile={s.profile} size={28} />
              {s.profile.display_name}
            </span>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {present.length > 0 ? `Сейчас в звонке: ${present.length}` : "Сейчас здесь никого нет."}
        </p>
        {v.error && (
          <p className="max-w-md text-sm text-destructive" role="alert">
            {v.error}
          </p>
        )}
        <Button
          className="h-11 px-6"
          onClick={() => void v.join(room)}
          disabled={v.status === "connecting"}
        >
          {v.error ? "Подключиться снова" : "Подключиться"}
        </Button>
      </div>
    );
  }

  const label =
    v.status === "connecting"
      ? "Подключение…"
      : v.status === "reconnecting"
        ? "Связь прервалась, восстанавливаем…"
        : "Подключено";

  return (
    <div className={cn("flex min-h-0 flex-col gap-3 p-3", className)}>
      <p
        role="status"
        className={cn(
          "text-center text-sm font-medium",
          v.status === "connected" ? "text-online" : "text-idle",
        )}
      >
        {label}
      </p>
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 content-center gap-3 overflow-y-auto lg:grid-cols-3">
        {v.status !== "connecting" && (
          <Tile uid={me} track={v.localVideo} speaking={v.speaking.has(me)} muted={!v.micOn} isMe />
        )}
        {v.remote.map((u) => (
          <Tile
            key={String(u.uid)}
            uid={String(u.uid)}
            track={u.videoTrack ?? null}
            speaking={v.speaking.has(String(u.uid))}
            muted={!u.hasAudio}
            isMe={false}
          />
        ))}
      </div>
      <div className="mx-auto flex flex-wrap items-center justify-center gap-2 rounded-3xl bg-panel p-2">
        <button
          className={cn(ctl, !v.camOn && ctlOff)}
          aria-label={v.camOn ? "Выключить камеру" : "Включить камеру"}
          onClick={() => void v.toggleCam()}
        >
          {v.camOn ? <Video className="size-5" /> : <VideoOff className="size-5" />}
        </button>
        <button
          className={cn(ctl, !v.micOn && ctlOff)}
          aria-label={v.micOn ? "Выключить микрофон" : "Включить микрофон"}
          onClick={() => void v.toggleMic()}
        >
          {v.micOn ? <Mic className="size-5" /> : <MicOff className="size-5" />}
        </button>
        <button
          className={cn(
            ctl,
            v.screenOn && "bg-primary text-primary-foreground hover:bg-primary/90",
          )}
          aria-label={v.screenOn ? "Остановить показ экрана" : "Показать экран"}
          onClick={() => void v.toggleScreen()}
        >
          {v.screenOn ? <MonitorX className="size-5" /> : <MonitorUp className="size-5" />}
        </button>
        <button
          className={cn(ctl, v.deafened && ctlOff)}
          aria-label={v.deafened ? "Включить звук" : "Отключить звук"}
          onClick={v.toggleDeafen}
        >
          {v.deafened ? <HeadphoneOff className="size-5" /> : <Headphones className="size-5" />}
        </button>
        <DevicesDialog />
        <button
          className="flex h-12 w-16 items-center justify-center rounded-2xl bg-destructive text-destructive-foreground transition-colors hover:bg-destructive/90"
          aria-label="Отключиться"
          onClick={() => void v.leave()}
        >
          <PhoneOff className="size-5" />
        </button>
      </div>
    </div>
  );
}

/** Slim bar shown on every screen while a call is active. */
export function CallBar() {
  const v = useVoice();
  if (v.status === "idle" || !v.room) return null;
  const room = v.room;
  const text = (
    <span className="min-w-0">
      <span
        className={cn(
          "block truncate text-sm font-semibold",
          v.status === "connected" ? "text-online" : "text-idle",
        )}
      >
        {v.status === "connected"
          ? "Голосовая связь подключена"
          : v.status === "connecting"
            ? "Подключение…"
            : "Восстанавливаем связь…"}
      </span>
      <span className="block truncate text-xs text-muted-foreground">{room.title}</span>
    </span>
  );
  return (
    <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-border bg-panel px-3 py-2">
      {room.kind === "channel" && room.serverId ? (
        <Link
          to="/app/s/$serverId/$channelId"
          params={{ serverId: room.serverId, channelId: room.id }}
          className="min-w-0"
        >
          {text}
        </Link>
      ) : (
        <Link to="/app/chat/$chatId" params={{ chatId: room.id }} className="min-w-0">
          {text}
        </Link>
      )}
      <span className="flex gap-2">
        <button
          className={cn(ctl, "size-10", !v.micOn && ctlOff)}
          aria-label={v.micOn ? "Выключить микрофон" : "Включить микрофон"}
          onClick={() => void v.toggleMic()}
        >
          {v.micOn ? <Mic className="size-4.5" /> : <MicOff className="size-4.5" />}
        </button>
        <button
          className="flex h-10 w-12 items-center justify-center rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
          aria-label="Отключиться от звонка"
          onClick={() => void v.leave()}
        >
          <PhoneOff className="size-4.5" />
        </button>
      </span>
    </div>
  );
}

/** Tells the user when someone starts a call in one of their chats. */
export function IncomingCalls() {
  const me = useUserId();
  const navigate = useNavigate();
  const v = useVoice();
  const { data: sessions = [] } = useVoiceSessions();
  const { data: chats = [] } = useChats();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    for (const s of sessions) {
      if (!s.chat_id || s.user_id === me) continue;
      const key = `${s.user_id}:${s.joined_at}`;
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      if (v.room?.kind === "chat" && v.room.id === s.chat_id) continue;
      const chat = chats.find((c) => c.id === s.chat_id);
      const chatId = s.chat_id;
      toast(`${s.profile.display_name} звонит`, {
        description: chat && !chat.is_direct ? chatTitle(chat, me) : "Личный звонок",
        duration: 20_000,
        action: {
          label: "Открыть",
          onClick: () => void navigate({ to: "/app/chat/$chatId", params: { chatId } }),
        },
      });
    }
  }, [sessions, chats, me, navigate, v.room]);

  return null;
}
