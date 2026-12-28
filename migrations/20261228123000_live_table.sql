-- Live table: friends open the bill on their own phones and tap what they had.
--
-- Nobody signs in. A table is known by a random id that is only in its link, the payer proves who
-- they are with a host key, and each friend with a key of their own. The tables live in "private",
-- which the Data API does not serve, so the functions at the end are the only way in.

create schema private;

create table private.live_tables (
  id         uuid primary key default gen_random_uuid(),
  host_key   uuid not null default gen_random_uuid(),
  bill       jsonb not null,
  payee      jsonb not null,
  tip_paise  integer not null check (tip_paise between 0 and 1000000),
  opened_at  timestamptz not null default now(),
  ends_at    timestamptz not null default now() + interval '1 day'
);
create index live_tables_ends_idx on private.live_tables (ends_at);
create index live_tables_opened_idx on private.live_tables (opened_at);

create table private.live_people (
  table_id   uuid not null references private.live_tables (id) on delete cascade,
  id         text not null check (id ~ '^(you|[pf][0-9]{1,6})$'),
  -- The order they sat down in. The odd paisa of a split goes by it, so every phone must agree.
  seat       bigint generated always as identity,
  name       text not null check (char_length(name) between 1 and 16 and name = btrim(name)),
  tone       smallint not null check (tone between 0 and 99),
  -- Set once someone takes this name on their own phone. Never sent to anyone else.
  own_key    uuid,
  says_paid  integer check (says_paid > 0),
  settled    integer check (settled >= 0),
  primary key (table_id, id)
);
create unique index live_people_name_idx on private.live_people (table_id, lower(name));

create table private.live_picks (
  table_id   uuid not null,
  item_id    text not null check (char_length(item_id) between 1 and 80),
  person_id  text not null,
  primary key (table_id, item_id, person_id),
  foreign key (table_id, person_id) references private.live_people (table_id, id) on delete cascade
);
create index live_picks_person_idx on private.live_picks (table_id, person_id);

alter table private.live_tables enable row level security;
alter table private.live_people enable row level security;
alter table private.live_picks enable row level security;

-- What everyone at the table may see. No keys.
create function private.live_view(p_table uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'bill', t.bill,
    'payee', t.payee,
    'tipPaise', t.tip_paise,
    'endsAt', t.ends_at,
    'people', (
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id, 'name', p.name, 'tone', p.tone,
          'here', p.own_key is not null, 'saysPaid', p.says_paid, 'settled', p.settled
        ) order by p.seat
      )
      from private.live_people p where p.table_id = t.id
    ),
    'picks', (
      select coalesce(jsonb_agg(jsonb_build_array(k.item_id, k.person_id) order by k.item_id, k.person_id), '[]')
      from private.live_picks k where k.table_id = t.id
    )
  )
  from private.live_tables t
  where t.id = p_table and t.ends_at > now()
$$;

-- Finds an open table and holds it, so two phones cannot change it in the same instant.
create function private.hold_table(p_table uuid) returns private.live_tables
language plpgsql set search_path = '' as $$
declare
  held private.live_tables;
begin
  select * into held from private.live_tables t
    where t.id = p_table and t.ends_at > now() for update;
  if held.id is null then raise exception 'closed'; end if;
  return held;
end $$;

create function private.has_item(p_bill jsonb, p_item text) returns boolean
language sql immutable set search_path = '' as $$
  select p_bill -> 'items' @> jsonb_build_array(jsonb_build_object('id', p_item))
$$;

create function private.check_bill(p_bill jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_bill is null or jsonb_typeof(p_bill -> 'items') is distinct from 'array'
    or jsonb_array_length(p_bill -> 'items') not between 1 and 80
    or octet_length(p_bill::text) > 24000
  then raise exception 'too_big'; end if;
end $$;

create function private.check_payee(p_payee jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_payee is null or octet_length(p_payee::text) > 600 then raise exception 'too_big'; end if;
end $$;

-- Adds the names the payer typed. An id or a name that is already there is left alone.
create function private.add_people(p_table uuid, p_people jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  insert into private.live_people (table_id, id, name, tone)
    select p_table, one ->> 'id', btrim(one ->> 'name'), (one ->> 'tone')::smallint
    from jsonb_array_elements(coalesce(p_people, '[]')) with ordinality as list (one, place)
    order by place
    on conflict do nothing;
  if (select count(*) from private.live_people p where p.table_id = p_table) > 10 then
    raise exception 'full';
  end if;
end $$;

create function private.add_picks(p_table uuid, p_bill jsonb, p_picks jsonb) returns void
language sql set search_path = '' as $$
  insert into private.live_picks (table_id, item_id, person_id)
    select p_table, one ->> 0, one ->> 1
    from jsonb_array_elements(coalesce(p_picks, '[]')) as list (one)
    where private.has_item(p_bill, one ->> 0)
      and exists (select 1 from private.live_people p where p.table_id = p_table and p.id = one ->> 1)
    on conflict do nothing
$$;

-- The payer opens a table. Old ones are cleared out first, and there is a limit on how many can
-- open at once, so nobody can fill the free database.
create function public.open_table(p_bill jsonb, p_payee jsonb, p_tip integer, p_people jsonb, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  opened private.live_tables;
begin
  perform private.check_bill(p_bill);
  perform private.check_payee(p_payee);
  delete from private.live_tables t where t.ends_at <= now();
  if (select count(*) from private.live_tables t where t.opened_at > now() - interval '1 minute') >= 20
    or (select count(*) from private.live_tables) >= 5000
  then raise exception 'busy'; end if;
  insert into private.live_tables (bill, payee, tip_paise) values (p_bill, p_payee, p_tip)
    returning * into opened;
  perform private.add_people(opened.id, p_people);
  perform private.add_picks(opened.id, p_bill, p_picks);
  return jsonb_build_object('table', opened.id, 'key', opened.host_key, 'view', private.live_view(opened.id));
end $$;

-- Null once the table is closed or a day old.
create function public.see_table(p_table uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.live_view(p_table)
$$;

-- A friend sits down, as a name the payer added or as a new one.
create function public.join_table(p_table uuid, p_person text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me private.live_people;
  free_tone smallint;
begin
  perform private.hold_table(p_table);
  if p_person is not null then
    update private.live_people p set own_key = gen_random_uuid()
      where p.table_id = p_table and p.id = p_person and p.id <> 'you' and p.own_key is null
      returning * into me;
    if me.id is null then raise exception 'taken'; end if;
  else
    if char_length(btrim(coalesce(p_name, ''))) not between 1 and 16 then raise exception 'name'; end if;
    if exists (
      select 1 from private.live_people p where p.table_id = p_table and lower(p.name) = lower(btrim(p_name))
    ) then raise exception 'taken'; end if;
    if (select count(*) from private.live_people p where p.table_id = p_table) >= 10 then
      raise exception 'full';
    end if;
    select min(n) into free_tone from generate_series(0, 9) as n
      where not exists (select 1 from private.live_people p where p.table_id = p_table and p.tone = n);
    insert into private.live_people (table_id, id, name, tone, own_key)
      select p_table, 'f' || coalesce(max(substr(p.id, 2)::integer) filter (where p.id like 'f%'), 0) + 1,
        btrim(p_name), coalesce(free_tone, 0), gen_random_uuid()
      from private.live_people p where p.table_id = p_table
      returning * into me;
  end if;
  return jsonb_build_object('person', me.id, 'key', me.own_key, 'view', private.live_view(p_table));
end $$;

-- A friend puts themselves on a dish or takes themselves off. Never anyone else.
create function public.tap_dish(p_table uuid, p_person text, p_key uuid, p_item text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  held private.live_tables := private.hold_table(p_table);
begin
  if not exists (
    select 1 from private.live_people p where p.table_id = p_table and p.id = p_person and p.own_key = p_key
  ) then raise exception 'gone'; end if;
  if p_on then
    perform private.add_picks(p_table, held.bill, jsonb_build_array(jsonb_build_array(p_item, p_person)));
  else
    delete from private.live_picks k
      where k.table_id = p_table and k.item_id = p_item and k.person_id = p_person;
  end if;
  return private.live_view(p_table);
end $$;

-- A friend says they have paid. Only the payer can call it settled, once the money is there.
create function public.say_paid(p_table uuid, p_person text, p_key uuid, p_paise integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.hold_table(p_table);
  update private.live_people p set says_paid = p_paise
    where p.table_id = p_table and p.id = p_person and p.own_key = p_key;
  if not found then raise exception 'gone'; end if;
  return private.live_view(p_table);
end $$;

-- The payer's own changes, all in one go: only what changed, so a friend's tap is never undone.
create function public.host_change(p_table uuid, p_key uuid, p_change jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  held private.live_tables := private.hold_table(p_table);
begin
  if held.host_key <> p_key then raise exception 'not_yours'; end if;
  if octet_length(p_change::text) > 60000 then raise exception 'too_big'; end if;
  if p_change ? 'bill' then
    perform private.check_bill(p_change -> 'bill');
    update private.live_tables t set bill = p_change -> 'bill' where t.id = p_table returning * into held;
    delete from private.live_picks k
      where k.table_id = p_table and not private.has_item(held.bill, k.item_id);
  end if;
  if p_change ? 'payee' then
    perform private.check_payee(p_change -> 'payee');
    update private.live_tables t set payee = p_change -> 'payee' where t.id = p_table;
  end if;
  if p_change ? 'tipPaise' then
    update private.live_tables t set tip_paise = (p_change ->> 'tipPaise')::integer where t.id = p_table;
  end if;
  delete from private.live_people p
    where p.table_id = p_table and p.id <> 'you'
      and p.id in (select jsonb_array_elements_text(coalesce(p_change -> 'remove', '[]')));
  perform private.add_people(p_table, p_change -> 'add');
  delete from private.live_picks k using jsonb_array_elements(coalesce(p_change -> 'off', '[]')) as list (one)
    where k.table_id = p_table and k.item_id = one ->> 0 and k.person_id = one ->> 1;
  perform private.add_picks(p_table, held.bill, p_change -> 'on');
  update private.live_people p set settled = (one.value #>> '{}')::integer
    from jsonb_each(coalesce(p_change -> 'settled', '{}')) as one
    where p.table_id = p_table and p.id = one.key;
  return private.live_view(p_table);
end $$;

-- Closing deletes the bill, the names and the taps at once.
create function public.close_table(p_table uuid, p_key uuid) returns boolean
language sql security definer set search_path = '' as $$
  with gone as (
    delete from private.live_tables t where t.id = p_table and t.host_key = p_key returning 1
  )
  select exists (select 1 from gone)
$$;

revoke all on schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.open_table(jsonb, jsonb, integer, jsonb, jsonb),
  public.see_table(uuid),
  public.join_table(uuid, text, text),
  public.tap_dish(uuid, text, uuid, text, boolean),
  public.say_paid(uuid, text, uuid, integer),
  public.host_change(uuid, uuid, jsonb),
  public.close_table(uuid, uuid)
from public, authenticated;
grant execute on function
  public.open_table(jsonb, jsonb, integer, jsonb, jsonb),
  public.see_table(uuid),
  public.join_table(uuid, text, text),
  public.tap_dish(uuid, text, uuid, text, boolean),
  public.say_paid(uuid, text, uuid, integer),
  public.host_change(uuid, uuid, jsonb),
  public.close_table(uuid, uuid)
to anon;
