import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Profile = Tables<"profiles">;
export type Server = Tables<"servers">;
export type Channel = Tables<"server_channels">;
export type Target = { kind: "chat" | "channel"; id: string };

function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error;
  if (res.data === null) throw new Error("Нет данных");
  return res.data;
}

export async function fetchProfile(id: string) {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export async function fetchFriends(me: string) {
  const rows = unwrap(
    await supabase
      .from("friendships")
      .select("friend:profiles!friendships_friend_id_fkey(*)")
      .eq("user_id", me),
  );
  return rows.map((r) => r.friend).sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export async function fetchRequests() {
  return unwrap(
    await supabase
      .from("friend_requests")
      .select(
        "id, sender_id, receiver_id, created_at, sender:profiles!friend_requests_sender_id_fkey(*), receiver:profiles!friend_requests_receiver_id_fkey(*)",
      )
      .order("created_at", { ascending: false }),
  );
}

export async function fetchBlocks() {
  return unwrap(
    await supabase
      .from("user_blocks")
      .select("blocked_id, blocked:profiles!user_blocks_blocked_id_fkey(*)"),
  );
}

export async function fetchChats() {
  return unwrap(
    await supabase
      .from("group_chats")
      .select(
        "*, members:group_members(user_id, last_read_at, profile:profiles!group_members_user_id_fkey(*))",
      )
      .order("last_message_at", { ascending: false }),
  );
}
export type Chat = Awaited<ReturnType<typeof fetchChats>>[number];

export function chatTitle(chat: Chat, me: string): string {
  const others = chat.members.filter((m) => m.user_id !== me);
  if (chat.is_direct) return others[0]?.profile.display_name ?? "Чат";
  return chat.name ?? (others.map((m) => m.profile.display_name).join(", ") || "Группа");
}

export async function fetchServers() {
  return unwrap(await supabase.from("servers").select("*").order("created_at"));
}

export async function fetchChannels(serverId: string) {
  return unwrap(
    await supabase
      .from("server_channels")
      .select("*")
      .eq("server_id", serverId)
      .order("position")
      .order("created_at"),
  );
}

export async function fetchMembers(serverId: string) {
  return unwrap(
    await supabase
      .from("server_members")
      .select("user_id, role, joined_at, profile:profiles!server_members_user_id_fkey(*)")
      .eq("server_id", serverId)
      .order("joined_at"),
  );
}
export type Member = Awaited<ReturnType<typeof fetchMembers>>[number];

export async function fetchMessages(target: Target, limit: number) {
  const rows = unwrap(
    await supabase
      .from("messages")
      .select(
        "*, author:profiles!messages_author_id_fkey(*), reactions:message_reactions(emoji, user_id)",
      )
      .eq(target.kind === "chat" ? "chat_id" : "channel_id", target.id)
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  return rows.reverse();
}
export type Message = Awaited<ReturnType<typeof fetchMessages>>[number];

export const keys = {
  me: (id: string) => ["profile", id] as const,
  friends: ["friends"] as const,
  requests: ["requests"] as const,
  blocks: ["blocks"] as const,
  chats: ["chats"] as const,
  servers: ["servers"] as const,
  channels: (serverId: string) => ["channels", serverId] as const,
  members: (serverId: string) => ["members", serverId] as const,
  messages: (t: Target) => ["messages", t.kind, t.id] as const,
};

export const useProfile = (id: string) =>
  useQuery({ queryKey: keys.me(id), queryFn: () => fetchProfile(id) });
export const useFriends = (me: string) =>
  useQuery({ queryKey: keys.friends, queryFn: () => fetchFriends(me), refetchInterval: 60_000 });
export const useRequests = () => useQuery({ queryKey: keys.requests, queryFn: fetchRequests });
export const useChats = () =>
  useQuery({ queryKey: keys.chats, queryFn: fetchChats, refetchInterval: 60_000 });
export const useServers = () => useQuery({ queryKey: keys.servers, queryFn: fetchServers });
export const useChannels = (serverId: string) =>
  useQuery({ queryKey: keys.channels(serverId), queryFn: () => fetchChannels(serverId) });
export const useMembers = (serverId: string) =>
  useQuery({
    queryKey: keys.members(serverId),
    queryFn: () => fetchMembers(serverId),
    refetchInterval: 60_000,
  });

type RealtimeTable =
  | "messages"
  | "friend_requests"
  | "friendships"
  | "group_members"
  | "group_chats"
  | "server_members"
  | "server_channels"
  | "voice_sessions";

/** Refetches the given query keys whenever rows of a table change. Unsubscribes on unmount. */
export function useTableRealtime(
  table: RealtimeTable,
  filter: string | null,
  queryKeys: ReadonlyArray<ReadonlyArray<unknown>>,
) {
  const queryClient = useQueryClient();
  const keysRef = useRef(queryKeys);
  keysRef.current = queryKeys;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        for (const key of keysRef.current) void queryClient.invalidateQueries({ queryKey: key });
      }, 120);
    };
    const channel = supabase
      .channel(`${table}-${filter ?? "all"}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        filter
          ? { event: "*", schema: "public", table, filter }
          : { event: "*", schema: "public", table },
        fire,
      )
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient, table, filter]);
}
