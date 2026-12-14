
-- ============ PROFILES ============
create type public.user_status as enum ('online','idle','dnd','invisible');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  display_name text not null,
  avatar_url text,
  bio text not null default '',
  custom_status text not null default '',
  status public.user_status not null default 'online',
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_.]{3,24}$'),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 40),
  constraint profiles_bio_len check (char_length(bio) <= 300),
  constraint profiles_custom_status_len check (char_length(custom_status) <= 80)
);
create unique index profiles_username_key on public.profiles (username);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Signed-in users read profiles" on public.profiles for select to authenticated using (true);
create policy "Users update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_username text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  v_display text := left(nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', '')), ''), 40);
begin
  if v_username !~ '^[a-z0-9_.]{3,24}$' or exists (select 1 from public.profiles where username = v_username) then
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, v_username, coalesce(v_display, v_username));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where username = lower(p_username));
$$;
revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated, service_role;

-- ============ FRIENDS ============
create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (sender_id, receiver_id),
  constraint friend_requests_not_self check (sender_id <> receiver_id)
);
create index friend_requests_receiver_idx on public.friend_requests (receiver_id);
grant select, delete on public.friend_requests to authenticated;
grant all on public.friend_requests to service_role;
alter table public.friend_requests enable row level security;
create policy "Read own friend requests" on public.friend_requests for select to authenticated
  using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));
create policy "Cancel or decline own friend requests" on public.friend_requests for delete to authenticated
  using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));

create table public.friendships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id)
);
create index friendships_friend_idx on public.friendships (friend_id);
grant select on public.friendships to authenticated;
grant all on public.friendships to service_role;
alter table public.friendships enable row level security;
create policy "Read own friendships" on public.friendships for select to authenticated
  using (user_id = (select auth.uid()));

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);
grant select, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;
alter table public.user_blocks enable row level security;
create policy "Read own blocks" on public.user_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy "Remove own blocks" on public.user_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke execute on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;

create or replace function public.send_friend_request(p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); other uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select id into other from public.profiles where username = lower(trim(p_username));
  if other is null then raise exception 'user_not_found'; end if;
  if other = me then raise exception 'cannot_add_self'; end if;
  if public.is_blocked_between(me, other) then raise exception 'user_not_found'; end if;
  if exists (select 1 from public.friendships where user_id = me and friend_id = other) then
    raise exception 'already_friends';
  end if;
  -- the other user already asked: accept right away
  if exists (select 1 from public.friend_requests where sender_id = other and receiver_id = me) then
    delete from public.friend_requests where (sender_id = other and receiver_id = me) or (sender_id = me and receiver_id = other);
    insert into public.friendships (user_id, friend_id) values (me, other), (other, me) on conflict do nothing;
    return 'accepted';
  end if;
  insert into public.friend_requests (sender_id, receiver_id) values (me, other) on conflict do nothing;
  return 'sent';
end $$;

create or replace function public.accept_friend_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.friend_requests;
begin
  select * into r from public.friend_requests where id = p_request_id and receiver_id = me;
  if r.id is null then raise exception 'request_not_found'; end if;
  delete from public.friend_requests where id = r.id;
  insert into public.friendships (user_id, friend_id) values (r.sender_id, r.receiver_id), (r.receiver_id, r.sender_id)
    on conflict do nothing;
end $$;

create or replace function public.remove_friend(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  delete from public.friendships where (user_id = me and friend_id = p_user_id) or (user_id = p_user_id and friend_id = me);
end $$;

create or replace function public.block_user(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_user_id = me then raise exception 'invalid'; end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (me, p_user_id) on conflict do nothing;
  delete from public.friendships where (user_id = me and friend_id = p_user_id) or (user_id = p_user_id and friend_id = me);
  delete from public.friend_requests where (sender_id = me and receiver_id = p_user_id) or (sender_id = p_user_id and receiver_id = me);
end $$;

-- ============ CHATS (direct + group) ============
create table public.group_chats (
  id uuid primary key default gen_random_uuid(),
  is_direct boolean not null default false,
  direct_key text unique,
  name text,
  avatar_url text,
  owner_id uuid references public.profiles(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index group_chats_owner_idx on public.group_chats (owner_id);
create table public.group_members (
  chat_id uuid not null references public.group_chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id, chat_id);

create or replace function public.user_chat_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select chat_id from public.group_members where user_id = auth.uid();
$$;
revoke execute on function public.user_chat_ids() from public, anon;
grant execute on function public.user_chat_ids() to authenticated, service_role;

grant select, update on public.group_chats to authenticated;
grant all on public.group_chats to service_role;
alter table public.group_chats enable row level security;
create policy "Members read chats" on public.group_chats for select to authenticated
  using (id in (select public.user_chat_ids()));
create policy "Owner updates group" on public.group_chats for update to authenticated
  using (owner_id = (select auth.uid()) and not is_direct)
  with check (owner_id = (select auth.uid()) and not is_direct);

grant select, update on public.group_members to authenticated;
grant all on public.group_members to service_role;
alter table public.group_members enable row level security;
create policy "Members read chat members" on public.group_members for select to authenticated
  using (chat_id in (select public.user_chat_ids()));
create policy "Members update own read marker" on public.group_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and chat_id in (select public.user_chat_ids()));

create or replace function public.open_dm(p_user_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; cid uuid;
begin
  if me is null or p_user_id = me then raise exception 'invalid'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'user_not_found'; end if;
  k := least(me::text, p_user_id::text) || ':' || greatest(me::text, p_user_id::text);
  select id into cid from public.group_chats where direct_key = k;
  if cid is null then
    if public.is_blocked_between(me, p_user_id) then raise exception 'blocked'; end if;
    insert into public.group_chats (is_direct, direct_key) values (true, k) returning id into cid;
    insert into public.group_members (chat_id, user_id) values (cid, me), (cid, p_user_id);
  end if;
  return cid;
end $$;

create or replace function public.create_group(p_name text, p_member_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if coalesce(array_length(p_member_ids, 1), 0) < 1 or array_length(p_member_ids, 1) > 9 then
    raise exception 'invalid_member_count';
  end if;
  if exists (select 1 from unnest(p_member_ids) m
             where not exists (select 1 from public.friendships f where f.user_id = me and f.friend_id = m)) then
    raise exception 'members_must_be_friends';
  end if;
  insert into public.group_chats (is_direct, name, owner_id)
    values (false, nullif(left(trim(coalesce(p_name, '')), 60), ''), me) returning id into cid;
  insert into public.group_members (chat_id, user_id) values (cid, me);
  insert into public.group_members (chat_id, user_id) select cid, m from unnest(p_member_ids) m on conflict do nothing;
  return cid;
end $$;

create or replace function public.add_group_member(p_chat_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.group_members gm join public.group_chats c on c.id = gm.chat_id
                 where gm.chat_id = p_chat_id and gm.user_id = me and not c.is_direct) then
    raise exception 'forbidden';
  end if;
  if not exists (select 1 from public.friendships where user_id = me and friend_id = p_user_id) then
    raise exception 'members_must_be_friends';
  end if;
  if (select count(*) from public.group_members where chat_id = p_chat_id) >= 10 then raise exception 'group_full'; end if;
  insert into public.group_members (chat_id, user_id) values (p_chat_id, p_user_id) on conflict do nothing;
end $$;

create or replace function public.leave_group(p_chat_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.group_chats where id = p_chat_id and not is_direct) then raise exception 'forbidden'; end if;
  delete from public.group_members where chat_id = p_chat_id and user_id = me;
  if not exists (select 1 from public.group_members where chat_id = p_chat_id) then
    delete from public.group_chats where id = p_chat_id;
  else
    update public.group_chats set owner_id = (select user_id from public.group_members where chat_id = p_chat_id order by joined_at limit 1)
      where id = p_chat_id and owner_id = me;
  end if;
end $$;

-- ============ SERVERS ============
create table public.servers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  icon_url text,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint servers_name_len check (char_length(name) between 1 and 60)
);
create index servers_owner_idx on public.servers (owner_id);
create table public.server_members (
  server_id uuid not null references public.servers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id),
  constraint server_members_role check (role in ('member','moderator','admin'))
);
create index server_members_user_idx on public.server_members (user_id, server_id);
create table public.server_channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  name text not null,
  kind text not null default 'text',
  category text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint server_channels_kind check (kind in ('text','voice')),
  constraint server_channels_name_len check (char_length(name) between 1 and 60)
);
create index server_channels_server_idx on public.server_channels (server_id, position);
create table public.invitations (
  code text primary key,
  server_id uuid not null references public.servers(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz,
  max_uses integer,
  uses integer not null default 0,
  created_at timestamptz not null default now()
);
create index invitations_server_idx on public.invitations (server_id);
create index invitations_created_by_idx on public.invitations (created_by);

create or replace function public.user_server_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select server_id from public.server_members where user_id = auth.uid();
$$;
create or replace function public.user_managed_server_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from public.servers where owner_id = auth.uid()
  union
  select server_id from public.server_members where user_id = auth.uid() and role = 'admin';
$$;
create or replace function public.user_channel_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select c.id from public.server_channels c
  join public.server_members m on m.server_id = c.server_id
  where m.user_id = auth.uid();
$$;
revoke execute on function public.user_server_ids() from public, anon;
revoke execute on function public.user_managed_server_ids() from public, anon;
revoke execute on function public.user_channel_ids() from public, anon;
grant execute on function public.user_server_ids() to authenticated, service_role;
grant execute on function public.user_managed_server_ids() to authenticated, service_role;
grant execute on function public.user_channel_ids() to authenticated, service_role;

grant select, update, delete on public.servers to authenticated;
grant all on public.servers to service_role;
alter table public.servers enable row level security;
create policy "Members read servers" on public.servers for select to authenticated
  using (id in (select public.user_server_ids()));
create policy "Owner updates server" on public.servers for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owner deletes server" on public.servers for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select, delete on public.server_members to authenticated;
grant all on public.server_members to service_role;
alter table public.server_members enable row level security;
create policy "Members read server members" on public.server_members for select to authenticated
  using (server_id in (select public.user_server_ids()));
create policy "Members leave server" on public.server_members for delete to authenticated
  using (user_id = (select auth.uid())
         and server_id not in (select id from public.servers where owner_id = (select auth.uid())));

grant select, insert, update, delete on public.server_channels to authenticated;
grant all on public.server_channels to service_role;
alter table public.server_channels enable row level security;
create policy "Members read channels" on public.server_channels for select to authenticated
  using (server_id in (select public.user_server_ids()));
create policy "Managers create channels" on public.server_channels for insert to authenticated
  with check (server_id in (select public.user_managed_server_ids()));
create policy "Managers update channels" on public.server_channels for update to authenticated
  using (server_id in (select public.user_managed_server_ids()))
  with check (server_id in (select public.user_managed_server_ids()));
create policy "Managers delete channels" on public.server_channels for delete to authenticated
  using (server_id in (select public.user_managed_server_ids()));

grant select, insert, delete on public.invitations to authenticated;
grant all on public.invitations to service_role;
alter table public.invitations enable row level security;
create policy "Creators and managers read invites" on public.invitations for select to authenticated
  using (created_by = (select auth.uid()) or server_id in (select public.user_managed_server_ids()));
create policy "Members create invites" on public.invitations for insert to authenticated
  with check (created_by = (select auth.uid()) and uses = 0 and server_id in (select public.user_server_ids()));
create policy "Creators and managers delete invites" on public.invitations for delete to authenticated
  using (created_by = (select auth.uid()) or server_id in (select public.user_managed_server_ids()));

create or replace function public.create_server(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into public.servers (name, owner_id) values (left(trim(p_name), 60), me) returning id into sid;
  insert into public.server_members (server_id, user_id, role) values (sid, me, 'admin');
  insert into public.server_channels (server_id, name, kind, category, position) values
    (sid, 'основной', 'text', 'Текстовые каналы', 0),
    (sid, 'Основной', 'voice', 'Голосовые каналы', 1);
  return sid;
end $$;

create or replace function public.invite_preview(p_code text)
returns table (server_id uuid, server_name text, icon_url text, member_count bigint, valid boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.icon_url,
    (select count(*) from public.server_members m where m.server_id = s.id),
    (i.expires_at is null or i.expires_at > now()) and (i.max_uses is null or i.uses < i.max_uses)
  from public.invitations i join public.servers s on s.id = i.server_id
  where i.code = p_code;
$$;

create or replace function public.join_server(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); inv public.invitations;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into inv from public.invitations where code = p_code for update;
  if inv.code is null then raise exception 'invite_not_found'; end if;
  if exists (select 1 from public.server_members where server_id = inv.server_id and user_id = me) then
    return inv.server_id;
  end if;
  if inv.expires_at is not null and inv.expires_at <= now() then raise exception 'invite_expired'; end if;
  if inv.max_uses is not null and inv.uses >= inv.max_uses then raise exception 'invite_used_up'; end if;
  insert into public.server_members (server_id, user_id) values (inv.server_id, me);
  update public.invitations set uses = uses + 1 where code = p_code;
  return inv.server_id;
end $$;

create or replace function public.kick_member(p_server_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_owner uuid; my_role text; target_role text;
begin
  select owner_id into v_owner from public.servers where id = p_server_id;
  select role into my_role from public.server_members where server_id = p_server_id and user_id = me;
  select role into target_role from public.server_members where server_id = p_server_id and user_id = p_user_id;
  if my_role is null or target_role is null or p_user_id = v_owner or p_user_id = me then raise exception 'forbidden'; end if;
  if me <> v_owner and not (my_role = 'admin' and target_role <> 'admin')
     and not (my_role = 'moderator' and target_role = 'member') then
    raise exception 'forbidden';
  end if;
  delete from public.server_members where server_id = p_server_id and user_id = p_user_id;
end $$;

create or replace function public.set_member_role(p_server_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.servers where id = p_server_id and owner_id = auth.uid()) then
    raise exception 'forbidden';
  end if;
  if p_role not in ('member','moderator','admin') then raise exception 'invalid_role'; end if;
  update public.server_members set role = p_role where server_id = p_server_id and user_id = p_user_id;
end $$;

-- ============ MESSAGES ============
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid references public.group_chats(id) on delete cascade,
  channel_id uuid references public.server_channels(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  reply_to_id uuid references public.messages(id) on delete set null,
  attachments jsonb not null default '[]'::jsonb,
  pinned boolean not null default false,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint messages_one_target check ((chat_id is null) <> (channel_id is null)),
  constraint messages_content_len check (char_length(content) <= 4000)
);
create index messages_chat_idx on public.messages (chat_id, created_at desc);
create index messages_channel_idx on public.messages (channel_id, created_at desc);
create index messages_author_idx on public.messages (author_id);
create index messages_reply_idx on public.messages (reply_to_id);
grant select, insert, update on public.messages to authenticated;
grant all on public.messages to service_role;
alter table public.messages enable row level security;
create policy "Members read messages" on public.messages for select to authenticated
  using (chat_id in (select public.user_chat_ids()) or channel_id in (select public.user_channel_ids()));
create policy "Members send messages" on public.messages for insert to authenticated
  with check (author_id = (select auth.uid())
    and (chat_id in (select public.user_chat_ids()) or channel_id in (select public.user_channel_ids())));
create policy "Authors edit own messages" on public.messages for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create or replace function public.messages_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  if tg_op = 'INSERT' then
    new.created_at := now(); new.updated_at := now(); new.edited_at := null; new.deleted_at := null; new.pinned := false;
    if new.chat_id is not null and (select is_direct from public.group_chats where id = new.chat_id) then
      select user_id into other from public.group_members where chat_id = new.chat_id and user_id <> new.author_id limit 1;
      if other is not null and public.is_blocked_between(new.author_id, other) then raise exception 'blocked'; end if;
    end if;
  else
    if new.chat_id is distinct from old.chat_id or new.channel_id is distinct from old.channel_id
       or new.author_id <> old.author_id or new.created_at <> old.created_at then
      raise exception 'immutable_fields';
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.messages_before_write() from public, anon, authenticated;
create trigger messages_before_write before insert or update on public.messages
  for each row execute function public.messages_before_write();

create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.chat_id is not null then
    update public.group_chats set last_message_at = new.created_at where id = new.chat_id;
    update public.group_members set last_read_at = new.created_at where chat_id = new.chat_id and user_id = new.author_id;
  end if;
  return null;
end $$;
revoke execute on function public.messages_after_insert() from public, anon, authenticated;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

create table public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji),
  constraint message_reactions_emoji_len check (char_length(emoji) between 1 and 16)
);
create index message_reactions_user_idx on public.message_reactions (user_id);
grant select, insert, delete on public.message_reactions to authenticated;
grant all on public.message_reactions to service_role;
alter table public.message_reactions enable row level security;
create policy "Members read reactions" on public.message_reactions for select to authenticated
  using (message_id in (select id from public.messages));
create policy "Members add reactions" on public.message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and message_id in (select id from public.messages));
create policy "Users remove own reactions" on public.message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.reactions_touch_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.messages set updated_at = now() where id = coalesce(new.message_id, old.message_id);
  return null;
end $$;
revoke execute on function public.reactions_touch_message() from public, anon, authenticated;
create trigger reactions_touch_message after insert or delete on public.message_reactions
  for each row execute function public.reactions_touch_message();

-- ============ function grants ============
do $$
declare f text;
begin
  foreach f in array array[
    'send_friend_request(text)','accept_friend_request(uuid)','remove_friend(uuid)','block_user(uuid)',
    'open_dm(uuid)','create_group(text, uuid[])','add_group_member(uuid, uuid)','leave_group(uuid)',
    'create_server(text)','invite_preview(text)','join_server(text)','kick_member(uuid, uuid)','set_member_role(uuid, uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- ============ realtime ============
alter publication supabase_realtime add table public.messages, public.friend_requests, public.friendships,
  public.group_members, public.group_chats, public.server_members, public.server_channels;
