-- Supabase SQL Editor da ishga tushiring (bir marta)

create table if not exists portfolio_settings (
  id int primary key default 1 check (id = 1),
  site_title text,
  bio text,
  rank text default 'B',
  theme_primary text default '#4f8ef7',
  theme_secondary text default '#7b5cf5',
  theme_mode text default 'solid',
  rgb_speed real default 0.4,
  skills_json jsonb default '[]'::jsonb,
  updated_at timestamptz default now()
);

-- Mavjud loyiha uchun (bir marta):
-- alter table portfolio_settings add column if not exists theme_mode text default 'solid';
-- alter table portfolio_settings add column if not exists skills_json jsonb default '[]'::jsonb;
-- alter table portfolio_settings add column if not exists rgb_speed real default 0.4;

create table if not exists portfolio_projects (
  id bigint primary key,
  name text not null,
  description text,
  project_date text,
  folder text default 'Websaytlar',
  tags jsonb default '[]'::jsonb,
  image_url text,
  created_at timestamptz default now()
);

create table if not exists portfolio_folders (
  name text primary key
);

insert into portfolio_settings (id, site_title, bio, rank)
values (
  1,
  'Ozodbek Mamurov — Portfolio',
  'Men Mamurov Ozodbek Asliddin o''g''liman. Young Adults o''quv markazida frontend yo''nalishida o''qiganman.',
  'B'
)
on conflict (id) do nothing;

insert into portfolio_folders (name) values ('Websaytlar') on conflict do nothing;

alter table portfolio_settings enable row level security;
alter table portfolio_projects enable row level security;
alter table portfolio_folders enable row level security;

create policy "public read settings" on portfolio_settings for select using (true);
create policy "public write settings" on portfolio_settings for all using (true) with check (true);

create policy "public read projects" on portfolio_projects for select using (true);
create policy "public write projects" on portfolio_projects for all using (true) with check (true);

create policy "public read folders" on portfolio_folders for select using (true);
create policy "public write folders" on portfolio_folders for all using (true) with check (true);

insert into storage.buckets (id, name, public)
values ('portfolio-images', 'portfolio-images', true)
on conflict (id) do nothing;

create policy "public read images"
on storage.objects for select
using (bucket_id = 'portfolio-images');

create policy "public upload images"
on storage.objects for insert
with check (bucket_id = 'portfolio-images');

create policy "public update images"
on storage.objects for update
using (bucket_id = 'portfolio-images');

create policy "public delete images"
on storage.objects for delete
using (bucket_id = 'portfolio-images');
