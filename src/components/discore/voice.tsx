import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import type {
  IAgoraRTC,
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ILocalVideoTrack,
  IMicrophoneAudioTrack,
} from "agora-rtc-sdk-ng";
import { supabase } from "@/integrations/supabase/client";
import { useUserId } from "@/hooks/use-user";
import { getVoiceToken } from "@/lib/voice.functions";
import { VOICE_SESSION_TTL_MS } from "@/lib/voice-room";

export type Room = { kind: "chat" | "channel"; id: string; title: string; serverId?: string };
export type VoiceStatus = "idle" | "connecting" | "connected" | "reconnecting";
type DeviceKind = "mic" | "cam" | "speaker";

interface VoiceApi {
  status: VoiceStatus;
  room: Room | null;
  error: string | null;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  deafened: boolean;
  remote: IAgoraRTCRemoteUser[];
  speaking: ReadonlySet<string>;
  localVideo: ILocalVideoTrack | null;
  volumes: Readonly<Record<string, number>>;
  join: (room: Room) => Promise<void>;
  leave: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleCam: () => Promise<void>;
  toggleScreen: () => Promise<void>;
  toggleDeafen: () => void;
  setVolume: (uid: string, volume: number) => void;
  listDevices: () => Promise<Record<DeviceKind, MediaDeviceInfo[]>>;
  setDevice: (kind: DeviceKind, deviceId: string) => Promise<void>;
}

const VoiceContext = createContext<VoiceApi | null>(null);

export function useVoice(): VoiceApi {
  const ctx = useContext(VoiceContext);
  if (!ctx) throw new Error("useVoice must be used inside VoiceProvider");
  return ctx;
}

const TOKEN_ERRORS: Record<string, string> = {
  not_configured: "Голосовая связь не настроена: не заданы ключи Agora.",
  forbidden: "У вас нет доступа к этому звонку.",
};

function describe(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  if (/CAN_NOT_GET_GATEWAY_SERVER|NETWORK|TIMEOUT|WS_ABORT/i.test(raw)) {
    return "Не удалось подключиться к серверам связи. Проверьте интернет и попробуйте снова.";
  }
  if (/INVALID_VENDOR_KEY|dynamic key|token|INVALID_PARAMS/i.test(raw)) {
    return "Сервис связи отклонил подключение: проверьте App ID и сертификат Agora.";
  }
  return `Не удалось подключиться: ${raw}`;
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const me = useUserId();
  const queryClient = useQueryClient();
  const fetchToken = useServerFn(getVoiceToken);
  const rtc = useRef<IAgoraRTC | null>(null);
  const client = useRef<IAgoraRTCClient | null>(null);
  const mic = useRef<IMicrophoneAudioTrack | null>(null);
  const video = useRef<ILocalVideoTrack | null>(null);
  const deafRef = useRef(false);
  const volRef = useRef<Record<string, number>>({});
  const speakerRef = useRef<string | null>(null);

  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [remote, setRemote] = useState<IAgoraRTCRemoteUser[]>([]);
  const [speaking, setSpeaking] = useState<ReadonlySet<string>>(new Set());
  const [localVideo, setLocalVideo] = useState<ILocalVideoTrack | null>(null);
  const [volumes, setVolumes] = useState<Record<string, number>>({});

  const applyVolume = (user: IAgoraRTCRemoteUser) => {
    user.audioTrack?.setVolume(deafRef.current ? 0 : (volRef.current[String(user.uid)] ?? 100));
  };

  const stopVideo = useCallback(async () => {
    const track = video.current;
    video.current = null;
    setLocalVideo(null);
    setCamOn(false);
    setScreenOn(false);
    if (!track) return;
    try {
      await client.current?.unpublish(track);
    } catch {
      /* already unpublished */
    }
    track.stop();
    track.close();
  }, []);

  /** Releases every local resource and removes us from the room. Safe to call twice. */
  const teardown = useCallback(async () => {
    const c = client.current;
    client.current = null;
    mic.current?.stop();
    mic.current?.close();
    mic.current = null;
    video.current?.stop();
    video.current?.close();
    video.current = null;
    if (c) {
      c.removeAllListeners();
      try {
        await c.leave();
      } catch {
        /* connection already gone */
      }
    }
    setStatus("idle");
    setRoom(null);
    setMicOn(false);
    setCamOn(false);
    setScreenOn(false);
    setRemote([]);
    setSpeaking(new Set());
    setLocalVideo(null);
    await supabase.from("voice_sessions").delete().eq("user_id", me);
    void queryClient.invalidateQueries({ queryKey: ["voice-sessions"] });
  }, [me, queryClient]);

  const leave = useCallback(async () => {
    setError(null);
    await teardown();
  }, [teardown]);

  const join = useCallback(
    async (next: Room) => {
      if (client.current) await teardown();
      setError(null);
      setRoom(next);
      setStatus("connecting");
      try {
        const cred = await fetchToken({ data: { kind: next.kind, id: next.id } });
        if (!cred.ok) throw new Error(TOKEN_ERRORS[cred.error] ?? cred.error);
        const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
        AgoraRTC.setLogLevel(3);
        rtc.current = AgoraRTC;
        const c = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
        client.current = c;
        const sync = () => setRemote([...c.remoteUsers]);

        c.on("user-joined", sync);
        c.on("user-left", sync);
        c.on("user-unpublished", sync);
        c.on("user-published", async (user, mediaType) => {
          try {
            await c.subscribe(user, mediaType);
            if (mediaType === "audio") {
              if (speakerRef.current)
                await user.audioTrack?.setPlaybackDevice(speakerRef.current).catch(() => undefined);
              applyVolume(user);
              user.audioTrack?.play();
            }
          } catch (e) {
            console.error("voice subscribe failed", e);
          }
          sync();
        });
        c.enableAudioVolumeIndicator();
        c.on("volume-indicator", (levels) => {
          setSpeaking(new Set(levels.filter((l) => l.level > 35).map((l) => String(l.uid))));
        });
        c.on("connection-state-change", (current, _previous, reason) => {
          if (client.current !== c) return;
          if (current === "RECONNECTING") setStatus("reconnecting");
          else if (current === "CONNECTED") setStatus("connected");
          else if (current === "DISCONNECTED" && reason !== "LEAVE") {
            void teardown().then(() => {
              setError("Соединение со звонком потеряно. Подключитесь снова.");
              toast.error("Соединение со звонком потеряно");
            });
          }
        });
        c.on("token-privilege-will-expire", async () => {
          const fresh = await fetchToken({ data: { kind: next.kind, id: next.id } });
          if (fresh.ok) await c.renewToken(fresh.token);
        });

        await c.join(cred.appId, cred.channel, cred.token, cred.uid);
        if (client.current !== c) return; // the user hung up while connecting
        setStatus("connected");
        sync();
        await supabase.from("voice_sessions").upsert({
          user_id: me,
          channel_id: next.kind === "channel" ? next.id : null,
          chat_id: next.kind === "chat" ? next.id : null,
          joined_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        void queryClient.invalidateQueries({ queryKey: ["voice-sessions"] });

        try {
          const track = await AgoraRTC.createMicrophoneAudioTrack();
          if (client.current !== c) {
            track.close();
            return;
          }
          mic.current = track;
          await c.publish(track);
          setMicOn(true);
        } catch {
          toast.warning("Нет доступа к микрофону. Вы слышите других, но вас не слышно.");
        }
      } catch (e) {
        console.error("voice join failed", e);
        await teardown();
        const text = describe(e);
        setError(text);
        toast.error(text);
      }
    },
    [fetchToken, me, queryClient, teardown],
  );

  const toggleMic = useCallback(async () => {
    const c = client.current;
    if (!c || !rtc.current) return;
    try {
      if (!mic.current) {
        const track = await rtc.current.createMicrophoneAudioTrack();
        mic.current = track;
        await c.publish(track);
        setMicOn(true);
      } else {
        const next = !mic.current.muted;
        await mic.current.setMuted(next);
        setMicOn(!next);
      }
    } catch {
      toast.error("Не удалось включить микрофон. Разрешите доступ к нему в браузере.");
    }
  }, []);

  const toggleCam = useCallback(async () => {
    const c = client.current;
    if (!c || !rtc.current) return;
    if (camOn) return stopVideo();
    try {
      await stopVideo();
      const track = await rtc.current.createCameraVideoTrack();
      video.current = track;
      await c.publish(track);
      setLocalVideo(track);
      setCamOn(true);
    } catch {
      await stopVideo();
      toast.error("Не удалось включить камеру. Разрешите доступ к ней в браузере.");
    }
  }, [camOn, stopVideo]);

  const toggleScreen = useCallback(async () => {
    const c = client.current;
    if (!c || !rtc.current) return;
    if (screenOn) return stopVideo();
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Этот браузер не умеет показывать экран. На телефонах демонстрация недоступна.");
      return;
    }
    try {
      const track = await rtc.current.createScreenVideoTrack({}, "disable");
      await stopVideo();
      video.current = track;
      track.on("track-ended", () => void stopVideo());
      await c.publish(track);
      setLocalVideo(track);
      setScreenOn(true);
    } catch {
      toast.error("Демонстрация экрана не началась.");
    }
  }, [screenOn, stopVideo]);

  const toggleDeafen = useCallback(() => {
    deafRef.current = !deafRef.current;
    setDeafened(deafRef.current);
    client.current?.remoteUsers.forEach(applyVolume);
  }, []);

  const setVolume = useCallback((uid: string, volume: number) => {
    volRef.current = { ...volRef.current, [uid]: volume };
    setVolumes(volRef.current);
    const user = client.current?.remoteUsers.find((u) => String(u.uid) === uid);
    if (user) applyVolume(user);
  }, []);

  const listDevices = useCallback(async () => {
    const AgoraRTC = rtc.current ?? (await import("agora-rtc-sdk-ng")).default;
    const [mics, cams, speakers] = await Promise.all([
      AgoraRTC.getMicrophones().catch(() => []),
      AgoraRTC.getCameras().catch(() => []),
      AgoraRTC.getPlaybackDevices().catch(() => []),
    ]);
    return { mic: mics, cam: cams, speaker: speakers };
  }, []);

  const setDevice = useCallback(async (kind: DeviceKind, deviceId: string) => {
    try {
      if (kind === "mic") await mic.current?.setDevice(deviceId);
      if (kind === "cam" && video.current && "setDevice" in video.current) {
        await (
          video.current as ILocalVideoTrack & { setDevice: (id: string) => Promise<void> }
        ).setDevice(deviceId);
      }
      if (kind === "speaker") {
        speakerRef.current = deviceId;
        await Promise.all(
          (client.current?.remoteUsers ?? []).map((u) => u.audioTrack?.setPlaybackDevice(deviceId)),
        );
      }
    } catch {
      toast.error("Не удалось переключить устройство.");
    }
  }, []);

  // Heartbeat: other people only count sessions whose heartbeat is fresh.
  useEffect(() => {
    if (status === "idle" || status === "connecting") return;
    const timer = setInterval(() => {
      void supabase
        .from("voice_sessions")
        .update({ updated_at: new Date().toISOString() })
        .eq("user_id", me)
        .then();
    }, VOICE_SESSION_TTL_MS / 3);
    return () => clearInterval(timer);
  }, [status, me]);

  // Closing the tab hangs up.
  useEffect(() => {
    const onHide = () => {
      if (client.current) void teardown();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      onHide();
    };
  }, [teardown]);

  const value = useMemo<VoiceApi>(
    () => ({
      status,
      room,
      error,
      micOn,
      camOn,
      screenOn,
      deafened,
      remote,
      speaking,
      localVideo,
      volumes,
      join,
      leave,
      toggleMic,
      toggleCam,
      toggleScreen,
      toggleDeafen,
      setVolume,
      listDevices,
      setDevice,
    }),
    [
      status,
      room,
      error,
      micOn,
      camOn,
      screenOn,
      deafened,
      remote,
      speaking,
      localVideo,
      volumes,
      join,
      leave,
      toggleMic,
      toggleCam,
      toggleScreen,
      toggleDeafen,
      setVolume,
      listDevices,
      setDevice,
    ],
  );

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export async function fetchVoiceSessions() {
  const { data, error } = await supabase
    .from("voice_sessions")
    .select(
      "user_id, channel_id, chat_id, joined_at, updated_at, profile:profiles!voice_sessions_user_id_fkey(*)",
    );
  if (error) throw error;
  const cutoff = Date.now() - VOICE_SESSION_TTL_MS;
  return data.filter((s) => new Date(s.updated_at).getTime() > cutoff);
}
export type VoiceSession = Awaited<ReturnType<typeof fetchVoiceSessions>>[number];

/** Everyone currently in voice in the chats and servers the user belongs to. */
export function useVoiceSessions() {
  return useQuery({
    queryKey: ["voice-sessions"],
    queryFn: fetchVoiceSessions,
    refetchInterval: 10_000,
  });
}
