-- MVP 4.2b: the images of an account, kept in Cloudinary. The database only keeps where each
-- one is: one row per account and position (the logo, or one of the six teams).
--
-- The image of an account in a position always has the same path in Cloudinary, so uploading
-- another one replaces it and nothing is left behind. The rule below makes the database
-- refuse a reference to any other path, and only a Pro account can write. An account that was
-- Pro keeps its images and can remove them.

create table public.brand_images (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot text not null
    check (slot in ('logo', 'team-1', 'team-2', 'team-3', 'team-4', 'team-5', 'team-6')),
  public_id text not null,
  -- The version Cloudinary gives each upload, which changes the address of a replaced image.
  version bigint not null check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot),
  check (public_id = 'kora/' || user_id::text || '/' || slot)
);

create trigger brand_images_touch_updated_at
  before update on public.brand_images
  for each row execute function public.touch_updated_at();

alter table public.brand_images enable row level security;

-- Supabase gives every new table in public to its API roles, so what is not meant to be open
-- is taken away explicitly.
revoke all on public.brand_images from anon, authenticated;
grant select, insert, update, delete on public.brand_images to authenticated;

create policy "brand_images: read own" on public.brand_images
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "brand_images: insert own, Pro only" on public.brand_images
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.effective_plan()) = 'pro');

create policy "brand_images: update own, Pro only" on public.brand_images
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.effective_plan()) = 'pro');

create policy "brand_images: delete own" on public.brand_images
  for delete to authenticated
  using (user_id = (select auth.uid()));
