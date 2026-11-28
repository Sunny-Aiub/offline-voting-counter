create table if not exists paper_candidate_totals (
  id text primary key,
  votes integer not null check (votes between 0 and 575)
);
alter table paper_candidate_totals enable row level security;
