create table public.voice_sessions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  channel_id uuid references public.server_channels(id) on delete cascade,
  chat_id uuid references public.group_chats(id) on delete cascade,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint voice_sessions_one_target check ((chat_id is null) <> (channel_id is null))
);
create index voice_sessions_channel_idx on public.voice_sessions (channel_id);
create index voice_sessions_chat_idx on public.voice_sessions (chat_id);
grant select, insert, update, delete on public.voice_sessions to authenticated;
grant all on public.voice_sessions to service_role;
alter table public.voice_sessions enable row level security;
create policy "Members see who is in voice" on public.voice_sessions for select to authenticated
  using (chat_id in (select public.user_chat_ids()) or channel_id in (select public.user_channel_ids()));
create policy "Users add own voice session" on public.voice_sessions for insert to authenticated
  with check (user_id = (select auth.uid())
    and (chat_id in (select public.user_chat_ids()) or channel_id in (select public.user_channel_ids())));
create policy "Users update own voice session" on public.voice_sessions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and (chat_id in (select public.user_chat_ids()) or channel_id in (select public.user_channel_ids())));
create policy "Users remove own voice session" on public.voice_sessions for delete to authenticated
  using (user_id = (select auth.uid()));
alter publication supabase_realtime add table public.voice_sessions;