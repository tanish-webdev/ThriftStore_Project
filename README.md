# Thrift Uncle — Milestone 4 (Cloud Sync Edition)

Files in this folder: `index.html`, `style.css`, `script.js`, `logo.png`, `README.md`.
Unzip and overwrite your existing project folder — no build step, no `npm install`.

The site runs in two modes automatically:

| Mode | When | What happens |
|---|---|---|
| **LOCAL PREVIEW** | `supabaseUrl` / `supabaseAnonKey` are blank (default) | Starter catalogue + Admin edits saved in *this browser only*. Nothing can break. |
| **CLOUD SYNC LIVE** | both keys are filled in | Catalogue and photos live in Supabase. Add / sold-out / delete in Admin goes live on every customer's phone instantly. |

---

## 1. Create a free Supabase project
1. Go to <https://supabase.com> → **New project** (pick the Mumbai / Singapore region for speed in India).
2. Wait ~2 minutes for it to finish setting up.

## 2. Paste your two keys into `script.js`
Supabase → **Project Settings → API**. At the top of `script.js`:

```js
supabaseUrl: 'https://xxxxxxxx.supabase.co',   // "Project URL"
supabaseAnonKey: 'eyJhbGciOi...',               // "anon public" key
storageBucket: 'product-images',                // leave as is
```
Use the **anon public** key only. Never paste the `service_role` key anywhere in this project.

## 3. Create the database table (one copy-paste)
Supabase → **SQL Editor → New query** → paste everything below → **Run**.

```sql
-- PRODUCTS TABLE ------------------------------------------------------------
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

create policy "products: public read"   on public.products for select to anon using (true);
create policy "products: owner insert"  on public.products for insert to anon with check (true);
create policy "products: owner update"  on public.products for update to anon using (true) with check (true);
create policy "products: owner delete"  on public.products for delete to anon using (true);

-- Optional but recommended: lets open customer pages update the moment you change something
alter publication supabase_realtime add table public.products;
```

## 4. Create the photo bucket (one more copy-paste)
Run this in a new SQL query:

```sql
-- PUBLIC IMAGE BUCKET ---------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

create policy "images: public read"  on storage.objects for select to anon using (bucket_id = 'product-images');
create policy "images: owner upload" on storage.objects for insert to anon with check (bucket_id = 'product-images');
create policy "images: owner delete" on storage.objects for delete to anon using (bucket_id = 'product-images');
```
(You can also create the bucket by hand: **Storage → New bucket → name `product-images` → tick "Public bucket"**, then run only the three `create policy` lines.)

## 5. First launch
1. Open the site → tap **Crafted by ByteKid** (or press `Ctrl + Shift + A`) → enter your PIN.
2. **DATA** tab should show **● CLOUD SYNC LIVE (SUPABASE)**.
3. Tap **SEED STARTER ITEMS TO CLOUD** (only appears while the table is empty) to load the 8 starter pieces — or skip it and go straight to **ADD ITEM**.
4. Add a piece with photos. Photos are shrunk to max 900 px JPEG on the phone, uploaded to the bucket, and the item is live for everyone.

Admin buttons, in plain words:
- **REFRESH LIVE CATALOGUE** – re-fetch the latest data from the cloud.
- **DOWNLOAD BACKUP (.JSON)** – a copy of your whole catalogue. Do this now and then.
- **SEED STARTER ITEMS TO CLOUD** – one-time starter fill.

## 6. Before you go live — 3 small edits
1. `script.js` → `whatsappNumber` (country code + number, digits only) and `adminPin`.
2. `index.html` → search for `YOUR-DOMAIN.com` (it appears in the `<head>` link-preview tags) and replace with your real address, e.g. `thriftuncle.vercel.app`. WhatsApp / Instagram link previews need this absolute address.
3. Done. (`logo.png` is already wired as favicon + share image.)

---

## Deploy

### Vercel (recommended)
**Drag & drop:** <https://vercel.com/new> → install the Vercel CLI *or* push this folder to a GitHub repo → **Import** the repo → Framework preset **Other** → leave build/output blank → **Deploy**.
**CLI:** `npm i -g vercel`, then run `vercel --prod` inside this folder.

### Netlify
Fastest: open <https://app.netlify.com/drop> and drag the whole folder in. You get a live link in seconds.
(Or: **Add new site → Import from Git**, build command blank, publish directory `.`)

Redeploying after an edit to `script.js` / `index.html`: drag the folder in again (Netlify) or `git push` / `vercel --prod`. **Product changes never need a redeploy** — they live in Supabase.

---

## Security — please read
The Admin PIN is a *soft lock*: it hides the panel from casual visitors, but it lives in `script.js`, and the Supabase "anon" key is public by design. With the SQL above, anyone technical who inspects the site could call your Supabase API directly and edit or delete products. For a small drop store that is a reasonable starting trade-off, **so keep a fresh backup** (DATA → DOWNLOAD BACKUP).

When you want it locked properly (recommended before real volume), the upgrade is: add Supabase Auth with one owner email login, then change the three owner policies from `to anon` to `to authenticated`. Public read stays open. That is a good scope for a next milestone.

## Troubleshooting
- **Badge says LOCAL PREVIEW MODE** → keys are blank or have a typo; the URL must start with `https://`.
- **CLOUD OFFLINE — SHOWING SAVED COPY** → can't reach Supabase (internet, or project paused — free projects pause after a week of no activity; click *Restore* in the dashboard).
- **"Supabase blocked this change"** → re-run the SQL in step 3 (and step 4 for photos).
- **"Storage bucket … was not found"** → step 4.
- **Garbled symbols (`â‚¹`, `â€”`)** → the files in this ZIP are clean UTF-8. If it shows again, your editor re-saved them in another encoding: in VS Code click the encoding in the bottom bar → *Save with Encoding* → **UTF-8**. Keep `<meta charset="UTF-8">` as the first tag in `<head>`.
