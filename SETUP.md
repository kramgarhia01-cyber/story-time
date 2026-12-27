# The Story Room — setup

This is the first website starter for your novel. It has a public reader, chapter list, private author sign-in, chapter drafts/publishing, and per-device reading progress.

## 1. Create the database (Supabase)

1. Create a free project at https://supabase.com/.
2. Open **SQL Editor** and run the contents of `supabase/schema.sql`.
3. Go to **Project Settings → API** and copy the Project URL and anon/public key.
4. In **Authentication → Users**, create your author user with your email and a strong password.
5. Open that user's row / user details and set the following under **App Metadata**:
   ```json
   { "role": "admin" }
   ```
   Do not put the role in user-editable metadata. The app checks the signed JWT app metadata for admin access.

## 2. Run the website locally

Install Node.js (LTS), then in this folder:

```bash
npm install
cp .env.example .env
```

Edit `.env` and fill in the Supabase URL and anon key:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Then run:

```bash
npm run dev
```

Open the local URL printed in the terminal.

## 3. Publish it online

1. Push this folder to a private or public GitHub repository.
2. Create a project at https://vercel.com/ and import the repository.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel's Environment Variables.
4. Deploy. Your Vercel URL becomes the link you share with friends.

## 4. How to use it

- Open `/` for the public home page.
- Open `/login` to sign in as the author.
- In the author dashboard, add a chapter number, title and text.
- Choose **Save draft** to keep it private, or **Publish** to make it visible to readers.
- Readers can open chapters without accounts. Reading progress is saved in that browser/device.

## Important notes for this first version

- Replace `NOVEL_TITLE`, `AUTHOR_NAME`, `NOVEL_TAGLINE`, and `NOVEL_DESCRIPTION` near the top of `src/App.jsx`.
- The current cover is a designed typographic placeholder; we can add your real cover artwork later.
- Reading progress is stored locally on each reader's device. It does not sync between devices.
- This starter does not yet send email/push notifications. We can add a subscriber/follow feature in the next version.
- Keep the Supabase service-role key secret. The browser app must only use the anon/public key; Row Level Security protects the chapter table.
- For a real public launch, enable email confirmation or use a strong password and keep the admin account private.
