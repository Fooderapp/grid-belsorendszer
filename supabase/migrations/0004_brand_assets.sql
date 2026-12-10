-- Grid Project · 0004: brand elemek (a Figma "TheGrid" Social Templates ecsetsávjai és logója), WebP-ként.
-- A tartalmat a böngészőből töltöttük fel; a /api/brand/[name] útvonal szolgálja ki.
create table if not exists public.brand_assets (
  name text primary key,
  mime text not null,
  data text not null, -- base64
  updated_at timestamptz not null default now()
);
alter table public.brand_assets enable row level security;
revoke all on public.brand_assets from anon, authenticated;
grant all on public.brand_assets to service_role;
