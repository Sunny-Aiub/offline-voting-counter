create table count_candidate (
  id text primary key,
  office text not null,
  name text not null,
  seats integer not null check (seats > 0),
  online_votes integer not null check (online_votes >= 0),
  display_order integer not null
);
create table count_ballot (
  serial integer primary key check (serial > 0),
  choices text[] not null,
  recorded_at timestamptz not null default now()
);
alter table count_candidate enable row level security;
alter table count_ballot enable row level security;

create function count_load(rows jsonb) returns void language plpgsql as $$
begin
  lock table count_candidate in exclusive mode;
  if exists(select from count_candidate) then raise exception 'Baseline already loaded'; end if;
  insert into count_candidate
  select item->>'id', item->>'office', item->>'name', (item->>'seats')::integer,
    (item->>'onlineVotes')::integer, position
  from jsonb_array_elements(rows) with ordinality as entries(item, position);
  if exists(select office from count_candidate group by office having min(seats) != max(seats))
    then raise exception 'Inconsistent seat limits'; end if;
end;
$$;

create function count_record(ballot_serial integer, ballot_choices text[]) returns void language plpgsql as $$
begin
  if not exists(select from count_candidate) then raise exception 'Baseline required'; end if;
  if cardinality(ballot_choices) != (select count(*) from count_candidate where id = any(ballot_choices))
    then raise exception 'Unknown or duplicate candidate'; end if;
  if exists(select office from count_candidate where id = any(ballot_choices)
      group by office having count(*) > min(seats))
    then raise exception 'Seat limit exceeded'; end if;
  insert into count_ballot(serial, choices) values (ballot_serial, ballot_choices)
    on conflict (serial) do nothing;
  if not exists(select from count_ballot where serial = ballot_serial and choices = ballot_choices)
    then raise exception 'Ballot serial already recorded'; end if;
end;
$$;

create function count_snapshot() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'ballots', (select count(*) from count_ballot),
    'candidates', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'office', c.office, 'name', c.name, 'seats', c.seats,
      'onlineVotes', c.online_votes, 'paperVotes',
      (select count(*) from count_ballot b where c.id = any(b.choices))
    ) order by c.display_order) from count_candidate c), '[]'::jsonb)
  );
$$;
revoke execute on function count_load(jsonb), count_record(integer,text[]), count_snapshot() from public;
