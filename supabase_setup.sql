-- =====================================================================
--  CONFIGURACIÓN DE SUPABASE PARA EL PORTAFOLIO
--  Ejecutar UNA VEZ en: Supabase → SQL Editor → New query → Run
--  (puedes volver a ejecutarlo sin problema: es idempotente)
-- =====================================================================
--  CAUSA DEL ERROR AL SUBIR ARCHIVOS:
--  El login anterior era falso (admin / 123 en el HTML). Supabase nunca
--  recibía una sesión real, así que Storage veía a un usuario ANÓNIMO y
--  la política RLS rechazaba la subida. Ahora el login usa Supabase Auth
--  y estas políticas dejan escribir SOLO a la cuenta administradora.
-- =====================================================================


-- 1) LISTA DE ADMINISTRADORES ------------------------------------------
--    >>> CAMBIA EL CORREO por el correo con el que iniciarás sesión <<<
create table if not exists public.admin_emails (
    email text primary key
);
alter table public.admin_emails enable row level security;
-- (sin políticas a propósito: nadie puede leer/escribir esta tabla desde el navegador)

insert into public.admin_emails (email)
values ('TU_CORREO_ADMIN@gmail.com')          -- <<< CAMBIAR
on conflict (email) do nothing;


-- 2) FUNCIÓN is_admin() ------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1 from public.admin_emails
        where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;


-- 3) TABLA proyectos ---------------------------------------------------
create table if not exists public.proyectos (
    id          integer primary key,   -- número de semana (1..16)
    descripcion text,
    file_url    text,                  -- JSON con la lista de archivos de la semana
    file_type   text,
    file_name   text
);
alter table public.proyectos enable row level security;

drop policy if exists "proyectos_select_publico" on public.proyectos;
drop policy if exists "proyectos_insert_admin"   on public.proyectos;
drop policy if exists "proyectos_update_admin"   on public.proyectos;
drop policy if exists "proyectos_delete_admin"   on public.proyectos;

create policy "proyectos_select_publico" on public.proyectos
    for select using (true);

create policy "proyectos_insert_admin" on public.proyectos
    for insert to authenticated with check (public.is_admin());

create policy "proyectos_update_admin" on public.proyectos
    for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "proyectos_delete_admin" on public.proyectos
    for delete to authenticated using (public.is_admin());


-- 4) BUCKET DE STORAGE "portafolio" ------------------------------------
--    Público (para que los visitantes vean los archivos), sin restricción
--    de tipos MIME y con límite de 50 MB por archivo (máximo del plan Free).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portafolio', 'portafolio', true, 52428800, null)
on conflict (id) do update
    set public = true,
        file_size_limit = 52428800,
        allowed_mime_types = null;

drop policy if exists "portafolio_select_publico" on storage.objects;
drop policy if exists "portafolio_insert_admin"   on storage.objects;
drop policy if exists "portafolio_update_admin"   on storage.objects;
drop policy if exists "portafolio_delete_admin"   on storage.objects;

create policy "portafolio_select_publico" on storage.objects
    for select using (bucket_id = 'portafolio');

create policy "portafolio_insert_admin" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'portafolio' and public.is_admin());

create policy "portafolio_update_admin" on storage.objects
    for update to authenticated
    using (bucket_id = 'portafolio' and public.is_admin())
    with check (bucket_id = 'portafolio' and public.is_admin());

create policy "portafolio_delete_admin" on storage.objects
    for delete to authenticated
    using (bucket_id = 'portafolio' and public.is_admin());


-- 5) REVISIÓN (opcional) -----------------------------------------------
--    Si antes creaste políticas con otros nombres, aparecerán aquí.
--    Elimina las que den permiso de escritura a "anon" o a "public":
--      drop policy "NOMBRE" on storage.objects;   (o on public.proyectos)
select schemaname, tablename, policyname, roles, cmd
from pg_policies
where (schemaname = 'storage' and tablename = 'objects')
   or (schemaname = 'public'  and tablename = 'proyectos')
order by tablename, policyname;

