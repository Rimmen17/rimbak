-- Moves Rimbak into Krarim's Supabase project (rdabjsryzearizqbafpu), 2026-12-06.
-- Step 1 of 3, run in Krarim's project: Rimbak's own schema "rimbak" with the same
-- tables, rules and functions as schema.sql. The rules only let Rimbak accounts in
-- (rimbak.is_member), so Krarim, Kririm and The Rimmens logins see nothing here,
-- and Rimbak logins have no space in Krarim's tables, so they see nothing there.
-- Step 2 copies accounts and data; step 3 (move-to-krarim-finish.sql) adds the
-- triggers that notify and the timer, after the copy so the copy sends nothing.

begin;

-- Krarim's new-user rule: accounts from other sites (Rimbak) get no space profile.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if split_part(split_part(new.email, '@', 2), '.', 1) not in ('krarim', 'kririm', 'rimmens') then
    return new;
  end if;
  insert into public.profiles (id, name, space)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), initcap(split_part(new.email, '@', 1))),
    split_part(split_part(new.email, '@', 2), '.', 1)
  );
  return new;
end;
$$;

create schema rimbak;
revoke all on schema rimbak from public, anon;
grant usage on schema rimbak to authenticated, service_role;

create table rimbak.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  is_admin boolean not null default false,
  notify_responses boolean not null default true
);

create table rimbak.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  location text not null default '' check (char_length(location) <= 80),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  created_by uuid default auth.uid() references rimbak.profiles on delete set null,
  created_at timestamptz not null default now(),
  announced_at timestamptz,
  reminded_at timestamptz
);

create table rimbak.responses (
  event_id uuid not null references rimbak.events on delete cascade,
  user_id uuid not null default auth.uid() references rimbak.profiles on delete cascade,
  status text not null check (status in ('joining', 'late', 'not_joining')),
  note text not null default '' check (char_length(note) <= 120),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index events_starts_at_idx on rimbak.events (starts_at);

create table rimbak.push_subscriptions (
  endpoint text primary key check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://[a-z0-9.-]+\.(push\.apple\.com|googleapis\.com|mozilla\.com|notify\.windows\.com)/'
  ),
  user_id uuid not null references rimbak.profiles on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);

create table rimbak.response_notices (
  id bigint generated always as identity primary key,
  event_id uuid not null references rimbak.events on delete cascade,
  user_id uuid not null references rimbak.profiles on delete cascade,
  status text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

-- Only people with a Rimbak profile count as family here.
create function rimbak.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from rimbak.profiles p where p.id = auth.uid());
$$;

create function rimbak.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from rimbak.profiles p where p.id = auth.uid()), false);
$$;

alter table rimbak.profiles enable row level security;
alter table rimbak.events enable row level security;
alter table rimbak.responses enable row level security;
alter table rimbak.push_subscriptions enable row level security;
alter table rimbak.response_notices enable row level security;

revoke all on all tables in schema rimbak from public, anon, authenticated;
grant select on rimbak.profiles to authenticated;
grant select, insert, update, delete on rimbak.events, rimbak.responses to authenticated;
grant select, delete on rimbak.push_subscriptions to authenticated;

create policy "family reads profiles" on rimbak.profiles
  for select to authenticated using (rimbak.is_member());

create policy "family reads events" on rimbak.events
  for select to authenticated using (rimbak.is_member());
create policy "family adds events" on rimbak.events
  for insert to authenticated with check (rimbak.is_member() and created_by = auth.uid());
create policy "creator or admin edits events" on rimbak.events
  for update to authenticated
  using (rimbak.is_admin() or created_by = auth.uid())
  with check (rimbak.is_admin() or created_by = auth.uid());
create policy "creator or admin deletes events" on rimbak.events
  for delete to authenticated using (rimbak.is_admin() or created_by = auth.uid());

create policy "family reads responses" on rimbak.responses
  for select to authenticated using (rimbak.is_member());
create policy "own response insert" on rimbak.responses
  for insert to authenticated with check (rimbak.is_member() and user_id = auth.uid());
create policy "own response update" on rimbak.responses
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own response delete" on rimbak.responses
  for delete to authenticated using (user_id = auth.uid());

create policy "own subscription read" on rimbak.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "own subscription delete" on rimbak.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

create function rimbak.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rimbak.is_member() then
    raise exception 'not logged in';
  end if;
  insert into rimbak.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

create function rimbak.set_response_notifications(p_on boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update rimbak.profiles set notify_responses = coalesce(p_on, false) where id = auth.uid();
$$;

create function rimbak.rearm_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.starts_at is distinct from old.starts_at then
    new.reminded_at := null;
  end if;
  return new;
end;
$$;

create trigger events_rearm_reminder
  before update on rimbak.events
  for each row execute function rimbak.rearm_reminder();

-- Wakes the sending function rimbak-notify with the project key kept in Vault
-- as notify_jwt (already there for Krarim's own function).
create function rimbak.post_notify()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'notify_jwt';
  perform net.http_post(
    url := 'https://rdabjsryzearizqbafpu.supabase.co/functions/v1/rimbak-notify',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || key)
  );
end;
$$;

create function rimbak.call_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform rimbak.post_notify();
  return null;
exception when others then
  return null;
end;
$$;

create function rimbak.queue_response_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status = old.status and new.note = old.note then
    return null;
  end if;
  if not exists (select 1 from rimbak.events e where e.id = new.event_id and e.starts_at > now()) then
    return null;
  end if;
  insert into rimbak.response_notices (event_id, user_id, status, note)
  values (new.event_id, new.user_id, new.status, new.note);
  perform rimbak.post_notify();
  return null;
exception when others then
  return null;
end;
$$;

-- A new Rimbak account (email @familiekalender.example) gets a Rimbak profile.
create function rimbak.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if split_part(new.email, '@', 2) = 'familiekalender.example' then
    insert into rimbak.profiles (id, name)
    values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), initcap(split_part(new.email, '@', 1))))
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on all functions in schema rimbak from public, anon;
grant execute on function rimbak.is_member(), rimbak.is_admin(),
  rimbak.save_push_subscription(text, text, text), rimbak.set_response_notifications(boolean)
  to authenticated;
revoke execute on function rimbak.post_notify(), rimbak.call_notify(),
  rimbak.queue_response_notice(), rimbak.handle_new_user() from authenticated;

-- The sending function works with the service role.
grant select on rimbak.profiles to service_role;
grant select, update on rimbak.events to service_role;
grant select, delete on rimbak.push_subscriptions to service_role;
grant select, delete on rimbak.response_notices to service_role;

commit;
