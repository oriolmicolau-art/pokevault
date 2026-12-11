-- PokéVault — Intercambios (anuncios, respuestas y chat).
-- Pégalo ENTERO en Supabase > SQL Editor > Run. Se puede ejecutar varias veces sin romper nada.
-- (Si sale un aviso amarillo de "operaciones destructivas", es por los "drop policy": pulsa Run query.)

-- ============ PERFILES (nombre público; nunca se muestra el email) ============
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  username   text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_ok check (username ~ '^[A-Za-z0-9_]{3,20}$')
);
create unique index if not exists profiles_username_lower on public.profiles (lower(username));

-- ============ ANUNCIOS ============
create table if not exists public.listings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(user_id) on delete cascade,
  type        text not null check (type in ('busco','vendo','cambio')),
  card_id     text not null check (char_length(card_id) <= 60),
  card_name   text not null check (char_length(card_name) between 1 and 120),
  card_set    text check (char_length(card_set) <= 120),
  card_image  text check (char_length(card_image) <= 300),
  condition   text check (condition in ('MINT','NM','LP','MP','HP','DMG')),
  price       numeric(10,2) check (price is null or (price >= 0 and price < 1000000)),
  wants       text check (char_length(wants) <= 300),
  description text check (char_length(description) <= 1000),
  photos      text[] not null default '{}' check (cardinality(photos) <= 4),
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now()
);
create index if not exists listings_status_created on public.listings (status, created_at desc);
create index if not exists listings_card on public.listings (card_id);
create index if not exists listings_user on public.listings (user_id);

-- Máximo 30 anuncios abiertos por persona (anti-spam)
create or replace function public.listings_limit() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.listings where user_id = new.user_id and status = 'open') >= 30 then
    raise exception 'Has alcanzado el máximo de 30 anuncios abiertos';
  end if;
  return new;
end $$;
drop trigger if exists listings_limit_trg on public.listings;
create trigger listings_limit_trg before insert on public.listings for each row execute function public.listings_limit();

-- ============ CONVERSACIONES Y MENSAJES ============
create table if not exists public.conversations (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references public.listings(id) on delete cascade,
  owner_id     uuid not null references public.profiles(user_id) on delete cascade,
  responder_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at   timestamptz not null default now(),
  unique (listing_id, responder_id),
  check (owner_id <> responder_id)
);
create index if not exists conversations_owner on public.conversations (owner_id);
create index if not exists conversations_responder on public.conversations (responder_id);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(user_id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 1000),
  created_at      timestamptz not null default now()
);
create index if not exists messages_conv_created on public.messages (conversation_id, created_at);

create table if not exists public.conversation_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(user_id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(user_id) on delete cascade,
  listing_id  uuid not null references public.listings(id) on delete cascade,
  reason      text not null check (char_length(reason) between 1 and 500),
  created_at  timestamptz not null default now()
);


-- ============ BLOQUEOS (un usuario bloquea a otro: no se ven anuncios ni se pueden escribir) ============
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
drop policy if exists "blocks_select" on public.blocks;
drop policy if exists "blocks_insert" on public.blocks;
drop policy if exists "blocks_delete" on public.blocks;
create policy "blocks_select" on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy "blocks_insert" on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "blocks_delete" on public.blocks for delete to authenticated using (blocker_id = auth.uid());
grant select, insert, delete on public.blocks to authenticated;

-- ¿hay un bloqueo entre a y b, en cualquier sentido?
create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke all on function public.is_blocked(uuid, uuid) from public, anon;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;

-- ============ SEGURIDAD (RLS) ============
alter table public.profiles           enable row level security;
alter table public.listings           enable row level security;
alter table public.conversations      enable row level security;
alter table public.messages           enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.reports            enable row level security;

drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_insert" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated using (true);
create policy "profiles_insert" on public.profiles for insert to authenticated with check (auth.uid() = user_id);
create policy "profiles_update" on public.profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "listings_select" on public.listings;
drop policy if exists "listings_insert" on public.listings;
drop policy if exists "listings_update" on public.listings;
drop policy if exists "listings_delete" on public.listings;
create policy "listings_select" on public.listings for select to authenticated using (user_id = auth.uid() or (status = 'open' and not public.is_blocked(user_id, auth.uid())));
create policy "listings_insert" on public.listings for insert to authenticated with check (user_id = auth.uid());
create policy "listings_update" on public.listings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "listings_delete" on public.listings for delete to authenticated using (user_id = auth.uid());

drop policy if exists "conversations_select" on public.conversations;
drop policy if exists "conversations_insert" on public.conversations;
create policy "conversations_select" on public.conversations for select to authenticated using (auth.uid() in (owner_id, responder_id));
create policy "conversations_insert" on public.conversations for insert to authenticated with check (
  responder_id = auth.uid()
  and exists (select 1 from public.listings l where l.id = listing_id and l.user_id = owner_id and l.status = 'open')
  and not public.is_blocked(owner_id, responder_id)
);

drop policy if exists "messages_select" on public.messages;
drop policy if exists "messages_insert" on public.messages;
create policy "messages_select" on public.messages for select to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.owner_id, c.responder_id))
);
create policy "messages_insert" on public.messages for insert to authenticated with check (
  sender_id = auth.uid()
  and exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.owner_id, c.responder_id)
              and not public.is_blocked(c.owner_id, c.responder_id))
);

drop policy if exists "reads_select" on public.conversation_reads;
drop policy if exists "reads_insert" on public.conversation_reads;
drop policy if exists "reads_update" on public.conversation_reads;
create policy "reads_select" on public.conversation_reads for select to authenticated using (user_id = auth.uid());
create policy "reads_insert" on public.conversation_reads for insert to authenticated with check (user_id = auth.uid());
create policy "reads_update" on public.conversation_reads for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "reports_insert" on public.reports;
create policy "reports_insert" on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- ============ PERMISOS (los proyectos nuevos no los dan solos). Sin acceso para usuarios sin sesión ============
grant usage on schema public to authenticated;
grant select, insert, update          on public.profiles           to authenticated;
grant select, insert, update, delete  on public.listings           to authenticated;
grant select, insert                  on public.conversations      to authenticated;
grant select, insert                  on public.messages           to authenticated;
grant select, insert, update          on public.conversation_reads to authenticated;
grant insert                          on public.reports            to authenticated;

-- ============ BANDEJA DE ENTRADA (resumen de conversaciones con mensajes sin leer) ============
drop function if exists public.my_inbox();
create or replace function public.my_inbox()
returns table (conv_id uuid, lst_id uuid, card_name text, card_image text, lst_type text, lst_status text,
               other_user text, last_body text, last_at timestamptz, unread integer, other_id uuid)
language sql stable security definer set search_path = public as $$
  select c.id, l.id, l.card_name, l.card_image, l.type, l.status,
         p.username,
         (select m.body from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
         coalesce((select max(m.created_at) from public.messages m where m.conversation_id = c.id), c.created_at),
         (select count(*)::int from public.messages m
           where m.conversation_id = c.id and m.sender_id <> auth.uid()
             and m.created_at > coalesce((select r.last_read_at from public.conversation_reads r
                                           where r.conversation_id = c.id and r.user_id = auth.uid()), 'epoch'::timestamptz)),
         p.user_id
  from public.conversations c
  join public.listings l on l.id = c.listing_id
  join public.profiles p on p.user_id = case when c.owner_id = auth.uid() then c.responder_id else c.owner_id end
  where auth.uid() in (c.owner_id, c.responder_id)
  order by 9 desc;
$$;
revoke all on function public.my_inbox() from public, anon;
grant execute on function public.my_inbox() to authenticated;

-- ============ FOTOS (Storage) ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "listing_photos_insert" on storage.objects;
drop policy if exists "listing_photos_select" on storage.objects;
drop policy if exists "listing_photos_delete" on storage.objects;
create policy "listing_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "listing_photos_select" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos');
create policy "listing_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);
