# Thrift Uncle — Milestone 5 (Owner Login + Brand Features)

Files: `index.html`, `style.css`, `script.js`, `logo.png`, `README.md`.
Unzip over your project folder. Your `script.js` keeps your existing `whatsappNumber`, `supabaseUrl`, `supabaseAnonKey` and `storageBucket`; **the `adminPin` line no longer exists**.

## What's new
- **Real owner login.** The hidden Admin panel now asks for your Supabase **email + password**. Nothing secret is in `script.js`. You stay signed in across refreshes until you tap **LOCK** (which signs you out on that device).
- **Server-side lock.** The database and photo bucket only accept changes from *your* signed-in account. Someone who copies the public `supabaseAnonKey` out of DevTools can read the catalogue (that is public anyway) but cannot add, edit, delete or upload anything.
- **Live drop counter** in the hero badge: `DROP #01 LIVE • 6/8 PIECES AVAILABLE`. It updates by itself when you add a piece or mark one SOLD OUT. At 2 or fewer left the dot pulses faster; at 0 it reads `SOLD OUT`. Change the drop number with `dropNumber` in `CONFIG` for your next drop.
- **Share a piece.** Quick-View has a `SHARE PIECE ↗` button: the phone's share sheet on mobile, otherwise it copies the link and shows "Piece link copied". Links look like `https://yoursite.com/?piece=tu-001` and open that piece right after the intro.
- **How it works** strip above the footer (3 steps + Instagram DM link to `@thriftuncle`).

---

## Setup (do this once, ~5 minutes)

### Step 1 — Create your owner account
1. Supabase → **Authentication → Users → Add user → Create new user**.
2. Enter your email and a **long, unique password** (use a password manager). Tick **Auto Confirm User**.
3. **Turn off public sign-ups:** Supabase → **Authentication → Sign In / Providers** (older dashboards: *Settings*) → switch **"Allow new users to sign up" OFF**.
   This matters: with sign-ups on, a stranger could create their own account. The SQL below also checks that the account is *yours*, so you are double-protected, but switch sign-ups off anyway.

### Step 2 — Run the security SQL
Supabase → **SQL Editor → New query**. Paste the script below, **change `owner@example.com` to your owner email** (the one line marked ✏️), then **Run**.
It works on a brand-new project *and* on your Milestone 4 project: it removes the old "anyone can write" rules and installs the owner-only ones. It is safe to run again.

```sql
-- =====================================================================
--  THRIFT UNCLE — DATABASE + PHOTO BUCKET + OWNER LOCK
--  Safe to run on a brand-new project AND on a Milestone 4 project (it replaces the old open policies).
-- =====================================================================

-- 0) ✏️ EDIT THIS ONE LINE: your owner login email (the user you create in Authentication → Users)
create or replace function public.is_owner()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(lower(auth.jwt() ->> 'email') = lower('owner@example.com'), false);
$$;

-- 1) PRODUCTS TABLE
create table if not exists public.products (
  id          text primary key,
  title       text not null,
  category    text not null default 'tees',
  price       integer not null default 0,
  size        text,
  condition   text,
  fit         text not null default '',
  images      jsonb not null default '[]'::jsonb,
  is_sold_out boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "products: public read"  on public.products;
drop policy if exists "products: owner insert" on public.products;
drop policy if exists "products: owner update" on public.products;
drop policy if exists "products: owner delete" on public.products;

-- everyone (customers AND the signed-in owner) can read
create policy "products: public read"  on public.products for select to public using (true);
-- only the signed-in owner can write
create policy "products: owner insert" on public.products for insert to authenticated with check (public.is_owner());
create policy "products: owner update" on public.products for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "products: owner delete" on public.products for delete to authenticated using (public.is_owner());

-- 2) PUBLIC PHOTO BUCKET (anyone can VIEW photos, only the owner can upload / delete)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "images: public read"  on storage.objects;
drop policy if exists "images: owner upload" on storage.objects;
drop policy if exists "images: owner delete" on storage.objects;

create policy "images: public read"  on storage.objects for select to public using (bucket_id = 'product-images');
create policy "images: owner upload" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and public.is_owner());
create policy "images: owner delete" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and public.is_owner());

-- 3) LIVE UPDATES for open customer pages (safe to run twice)
do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null;
end
$$;
```

### Step 3 — Check it
1. Open your site → tap **Crafted by ByteKid** (or `Ctrl + Shift + A`) → you should see the **Owner login** form.
2. Sign in. **DATA** tab shows `● CLOUD SYNC LIVE (SUPABASE)` and "Signed in as you@…".
3. Add a test piece with a photo, toggle it SOLD OUT, delete it. All three should work.
4. Tap **LOCK**, then refresh: the login form is back.

> Between running the new SQL and signing in once, admin changes are blocked (that's the lock working). Customers are never affected, they only read.

---

## Using the new features
- **Share links:** open any piece → **SHARE PIECE ↗**. Post the link in your Instagram story / WhatsApp status.
  *Note:* the link preview (picture + title shown by WhatsApp / Instagram) is the same store-wide preview for every piece, because this is a static site. The customer still lands directly on the piece.
- **Help link:** the Instagram DM link in the strip is `https://ig.me/m/thriftuncle`. To change the handle, edit that one `<a>` in `index.html` (search for `thriftuncle`).
- **Drop counter wording:** edit the text templates in the `Hero` module in `script.js`.

## Security notes
- The anon / publishable key is *meant* to be public. The protection is Row Level Security (Step 2) plus your private password.
- Never put your **service_role** key in this project.
- If you ever change your owner email in Supabase, re-run Step 2 with the new email.
- Forgot your password? Supabase → Authentication → Users → your user → **Send password recovery** (or set a new one there).
- Keep taking a **DOWNLOAD BACKUP (.JSON)** from the DATA tab before big changes.

## Deploy (unchanged)
**Vercel:** push the folder to GitHub → <https://vercel.com/new> → Import → Framework **Other** → Deploy. (or `vercel --prod` with the CLI)
**Netlify:** drag the folder onto <https://app.netlify.com/drop>.
Product changes never need a redeploy; only edits to the 4 site files do.

Before sharing the site widely, replace `https://YOUR-DOMAIN.com` in the `<head>` of `index.html` (OpenGraph tags) with your real address.

## Local Preview Mode
If both Supabase fields in `script.js` are blank the site runs from the built-in starter catalogue and the Admin panel opens without a login, but everything stays in *that browser only*, so it is safe for testing.

## Troubleshooting
- **"Wrong email or password."** Reset it in Supabase → Authentication → Users.
- **"Supabase blocked this change…"** Your session ended, or the owner email in the SQL does not match your login. Tap **LOCK**, sign in again, and check Step 2.
- **"Your owner session ended."** Same: LOCK, sign in again.
- **Badge shows `1 OF 1 CURATED ARCHIVE • INDIA`** until the catalogue loads (or if it is empty).
- **Garbled symbols (`â‚¹`)** in your editor: save the files as **UTF-8** (VS Code: bottom bar → *Save with Encoding* → UTF-8).
