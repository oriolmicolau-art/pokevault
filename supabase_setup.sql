-- PokéVault — tabla de datos de usuario. Pégalo en Supabase > SQL Editor > Run.
create table if not exists public.user_data (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  key        text        not null,
  value      jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key),
  -- Solo las 3 claves que usa la web y un tamaño razonable
  constraint user_data_key_ok  check (key in ('pokevault:albums','pokevault:owned','pokevault_market_state_v3')),
  constraint user_data_size_ok check (pg_column_size(value) < 1000000)
);

alter table public.user_data enable row level security;

drop policy if exists "user_data_select_own" on public.user_data;
drop policy if exists "user_data_insert_own" on public.user_data;
drop policy if exists "user_data_update_own" on public.user_data;
drop policy if exists "user_data_delete_own" on public.user_data;

-- Cada usuario solo puede ver y tocar sus propias filas
create policy "user_data_select_own" on public.user_data for select using (auth.uid() = user_id);
create policy "user_data_insert_own" on public.user_data for insert with check (auth.uid() = user_id);
create policy "user_data_update_own" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "user_data_delete_own" on public.user_data for delete using (auth.uid() = user_id);

-- Permisos de acceso a la tabla para usuarios con sesión (los proyectos nuevos no los dan solos).
-- No se da acceso al rol anónimo: sin sesión no se puede leer nada.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.user_data to authenticated;
