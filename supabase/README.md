# Hosted database — what is ready and what is needed

Nothing here is live. The site still runs on the browser store (`mode: 'local'` in
`docs/data.js`). This folder is the prepared switch.

## What is ready

| File | What it is |
| --- | --- |
| `schema.sql` | Tables, indexes, row-level security, six student functions and the owner report function. Run once in the project's SQL editor. |
| `functions/admin-read/index.ts` | Supabase Edge Function that holds the service key and answers the owner panel. The browser never sees the service key. |
| `../docs/data.js` | Same functions as before (`register`, `state`, `track`, `noteOpened`, `touch`, `recordVisit`, `visits`, `students`, `student`), with a hosted branch behind `CONFIG`. Flip `mode` to `'supabase'` and fill the URL and anon key. |

## Why the tables are closed and writes go through functions

The site is a public static page, so the anon key is public too. Instead of granting anon
access to tables, anon may only call six SECURITY DEFINER functions, and each one takes the
student's code and verifies it before writing. One student cannot write another student's row
even though the key is public. The owner read is a seventh function (`cs104_admin_report`) that
anon cannot call at all; only the Edge Function with the service key can.

Known limit, by design of a code-only login: whoever holds a code can write to that student's
row. The code is the credential. If that ever matters, the next step is Supabase Auth with a
magic link per student and policies keyed on auth.uid().

## Steps once the project exists

1. SQL editor: paste and run `schema.sql`.
2. `supabase functions deploy admin-read --no-verify-jwt`
3. `supabase secrets set CS104_ADMIN_TOKEN=<long random string>`
4. In `docs/data.js` set `CONFIG.mode = 'supabase'`, plus `CONFIG.supabase.url` and `.anonKey`.
5. Open `admin.html` once in each browser the owner uses and paste the admin token; it stays in
   that tab's sessionStorage and is sent as the `x-cs104-admin` header.

## What I need from you

1. The project URL (looks like `https://<ref>.supabase.co`).
2. The public anon key. That one is safe in the bundle.
3. Where the admin token lives. My recommendation: it exists only as a Supabase secret for the
   Edge Function, and the owner pastes the same string into `admin.html` himself, so it never
   enters the repo, the bundle, or a chat. If you would rather I hold it, tell me how you want
   it delivered.
4. Confirmation that I may create the project and run the migration. I have created nothing.

## What still needs code once the project exists

`docs/app.js` still reads and writes its own state in localStorage. Pointing it at
`CS104DB.register / state / track / noteOpened` is the remaining change; those functions already
exist and behave the same in local mode. Until then hosted mode would fill the database while
the student page kept its own copy.
