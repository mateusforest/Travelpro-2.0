begin;
create table public.travelpro_air_offers (
  agency uuid not null references public.workspaces(id) on delete cascade,
  id text not null, trip text not null, mode text not null check (mode in ('test','live')),
  expires_at timestamptz not null, payload jsonb not null,
  primary key (agency,id), unique (agency,trip,mode,id)
);
create table public.travelpro_air_orders (
  agency uuid not null, id text not null, trip text not null, mode text not null,
  offer_id text not null, created_at timestamptz not null, authorized_by text,
  status text not null check (status in ('pending','unknown','booked','issued','rejected')),
  result jsonb, primary key (agency,id), unique (agency,mode,offer_id),
  foreign key (agency,trip,mode,offer_id) references public.travelpro_air_offers(agency,trip,mode,id)
);
create unique index travelpro_air_active on public.travelpro_air_orders(agency,trip,mode) where status <> 'rejected';
create index travelpro_air_history on public.travelpro_air_orders(agency,trip,created_at desc);
create index travelpro_air_expiry on public.travelpro_air_offers(agency,expires_at);
alter table public.travelpro_air_orders enable row level security;
alter table public.travelpro_air_offers enable row level security;
revoke all on public.travelpro_air_orders,public.travelpro_air_offers from public, anon, authenticated;
grant select,insert,update on public.travelpro_air_orders,public.travelpro_air_offers to service_role;
grant delete on public.travelpro_air_offers to service_role;

create function public.travelpro_save_air_offer(
  p_agency uuid,p_id text,p_trip text,p_mode text,p_expires timestamptz,p_payload jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.travelpro_air_offers o where o.agency=p_agency and o.expires_at < now()-interval '1 day'
    and not exists (select 1 from public.travelpro_air_orders r where r.agency=o.agency and r.offer_id=o.id);
  insert into public.travelpro_air_offers as o(agency,id,trip,mode,expires_at,payload)
    values(p_agency,p_id,p_trip,p_mode,p_expires,p_payload)
    on conflict (agency,id) do update set expires_at=excluded.expires_at,payload=excluded.payload
      where o.trip=excluded.trip and o.mode=excluded.mode;
  if not found then raise exception 'air_offer_scope_conflict' using errcode='PT409'; end if;
end $$;
revoke all on function public.travelpro_save_air_offer(uuid,text,text,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.travelpro_save_air_offer(uuid,text,text,text,timestamptz,jsonb) to service_role;

-- Only the authenticated application server may claim the right to call the supplier.
create function public.travelpro_claim_air_order(
  p_agency uuid, p_id text, p_trip text, p_mode text, p_offer text, p_created timestamptz, p_actor text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare claimed public.travelpro_air_orders%rowtype;
begin
  loop
    insert into public.travelpro_air_orders(agency,id,trip,mode,offer_id,created_at,authorized_by,status)
    values (p_agency,p_id,p_trip,p_mode,p_offer,p_created,p_actor,'pending')
    on conflict do nothing returning * into claimed;
    if found then return jsonb_build_object('created', true, 'row', to_jsonb(claimed)); end if;

    select * into claimed from public.travelpro_air_orders
    where agency=p_agency and (
      id=p_id or (mode=p_mode and offer_id=p_offer) or (trip=p_trip and mode=p_mode and status<>'rejected')
    ) order by (id=p_id) desc, (status<>'rejected') desc limit 1;
    if found then return jsonb_build_object('created', false, 'row', to_jsonb(claimed)); end if;
    -- A different attempt may have been definitively rejected between insert and lookup.
  end loop;
end $$;
revoke all on function public.travelpro_claim_air_order(uuid,text,text,text,text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.travelpro_claim_air_order(uuid,text,text,text,text,timestamptz,text) to service_role;
commit;
