-- Tabela de sessões (atividade) e registro de uso, para colar no SQL Editor do Supabase.
-- Pode rodar mais de uma vez: só cria o que faltar e não apaga nada.
-- 1) Garante a tabela travelpro_session_activity e a função travelpro_touch_session
--    (as mesmas da 20260929_session_activity.sql), caso não tenham sido criadas.
-- 2) Cria travelpro_note_session: registra a última atividade da sessão sem encerrar
--    ninguém. O portal chama ao abrir cada tela, para o relatório do Grupo MF contar
--    contas ativas mesmo com o encerramento por inatividade desligado.
begin;
create table if not exists public.travelpro_session_activity (
 session_id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 last_activity timestamptz not null default now(),
 revoked boolean not null default false
);
create index if not exists travelpro_session_activity_last on public.travelpro_session_activity(last_activity);
alter table public.travelpro_session_activity enable row level security;
revoke all on public.travelpro_session_activity from anon,authenticated;
grant all on public.travelpro_session_activity to service_role;

create or replace function public.travelpro_touch_session(p_session uuid,p_user uuid,p_workspace uuid,p_minutes integer,p_active boolean)
returns boolean language plpgsql security invoker set search_path=public as $$
declare r public.travelpro_session_activity%rowtype;
begin
 insert into travelpro_session_activity(session_id,user_id,workspace_id) values(p_session,p_user,p_workspace) on conflict do nothing;
 select * into r from travelpro_session_activity where session_id=p_session for update;
 if r.user_id<>p_user or r.workspace_id<>p_workspace then return false; end if;
 if r.revoked or r.last_activity < now()-make_interval(mins=>greatest(15,least(60,p_minutes))) then
  update travelpro_session_activity set revoked=true where session_id=p_session;
  return false;
 end if;
 if p_active then update travelpro_session_activity set last_activity=now() where session_id=p_session; end if;
 return true;
end; $$;
revoke all on function public.travelpro_touch_session(uuid,uuid,uuid,integer,boolean) from public,anon,authenticated;
grant execute on function public.travelpro_touch_session(uuid,uuid,uuid,integer,boolean) to service_role;

-- Só registra uso: nunca encerra sessão e não muda o dono de uma sessão existente.
-- Grava no máximo uma vez a cada 5 minutos por sessão.
create or replace function public.travelpro_note_session(p_session uuid,p_user uuid,p_workspace uuid)
returns void language sql security invoker set search_path=public as $$
 insert into travelpro_session_activity(session_id,user_id,workspace_id) values(p_session,p_user,p_workspace)
 on conflict (session_id) do update set last_activity=now()
 where travelpro_session_activity.user_id=excluded.user_id
   and travelpro_session_activity.workspace_id=excluded.workspace_id
   and travelpro_session_activity.last_activity < now()-interval '5 minutes';
$$;
revoke all on function public.travelpro_note_session(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.travelpro_note_session(uuid,uuid,uuid) to service_role;
commit;

-- Conferência: deve listar a tabela e as duas funções.
select 'tabela' as item, to_regclass('public.travelpro_session_activity')::text as nome
union all select 'funcao', p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('travelpro_touch_session','travelpro_note_session');
