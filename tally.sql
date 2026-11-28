create table if not exists count_candidate_tally (
  id text primary key references count_candidate(id),
  votes integer not null check (votes between 0 and 575)
);
alter table count_candidate_tally enable row level security;
