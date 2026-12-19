-- Tienda Hefezto · tablas y permisos.
-- Productos: cualquiera puede leerlos. Pedidos: cualquiera puede crear uno, nadie puede leerlos desde la tienda.

create table if not exists public.products (
  id          integer primary key,
  slug        text not null unique,
  name        text not null,
  department  text not null,
  line        text not null,
  price       numeric(12,2) not null check (price >= 0),
  variants    jsonb not null default '[]'::jsonb,   -- [{"label":"12 kg","price":600}]
  images      jsonb not null default '[]'::jsonb,   -- ["img/035-0.webp", ...]
  sort        integer not null default 0,
  active      boolean not null default true,
  in_stock    boolean not null default true,   -- false = agotado (oculto salvo que se pida verlo)
  updated_at  timestamptz not null default now()
);

alter table public.products add column if not exists in_stock boolean not null default true;

alter table public.products enable row level security;

drop policy if exists "Catalogo visible para todos" on public.products;
create policy "Catalogo visible para todos" on public.products
  for select to anon, authenticated using (active);

revoke all on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;

create table if not exists public.orders (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  phone         text check (phone is null or char_length(phone) <= 20),
  note          text check (note is null or char_length(note) <= 500),
  total         numeric(12,2) not null check (total >= 0),
  items         jsonb not null check (
                  jsonb_typeof(items) = 'array'
                  and jsonb_array_length(items) between 1 and 100
                  and pg_column_size(items) < 20000),
  status        text not null default 'nuevo'
);

alter table public.orders enable row level security;

drop policy if exists "Cualquiera puede crear un pedido" on public.orders;
create policy "Cualquiera puede crear un pedido" on public.orders
  for insert to anon, authenticated with check (status = 'nuevo');

-- Sin lectura, edición ni borrado desde la tienda: los pedidos se ven en el panel de Supabase.
revoke all on public.orders from anon, authenticated;
grant insert (customer_name, phone, note, total, items) on public.orders to anon, authenticated;
