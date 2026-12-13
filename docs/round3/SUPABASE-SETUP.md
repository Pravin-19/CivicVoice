# Sign-in with Supabase (phone number + SMS code)

Sign-in is **optional**. With no Supabase variables set, CivicVoice runs in open demo mode, exactly as before. That keeps the hackathon rule that `docker compose up` must work with no keys.

## What it does when it is on
- Both pages (citizen app and Agent page) show a "Sign in with your phone" screen: a +91 number, then a 6-digit SMS code.
- **Citizens** see, resolve and reopen only their own complaints. A new complaint stores who filed it and uses the signed-in number as the contact phone.
- **Engineers** see and work only their own department's tickets. The department is locked to their account.
- **Chief Engineer:** view-only escalation board.
- A citizen account on the Agent page gets "This page is for department staff".
- The server checks every complaint and staff request against Supabase (`/auth/v1/user`). The answer is cached for 60 seconds.
- Files: `lib/auth.js` (server), `public/auth.js` (sign-in screen, Supabase Auth REST API, no SDK), `test/auth.test.js`.

## Setup (in the Supabase dashboard)
1. **Project URL and anon key:** Project Settings → API. Put them in `.env` (never commit it):
   ```
   SUPABASE_URL=https://vitimcsqsrmjdpvupziw.supabase.co
   SUPABASE_ANON_KEY=<anon / publishable key>
   ```
   Use the **anon/publishable** key only. **Never** the `service_role` key.
2. **Phone sign-in:** Authentication → Sign In / Providers → Phone → enable. Choose an SMS provider (Twilio, MessageBird, Vonage or Textlocal) and enter its credentials. Sending real SMS costs money with that provider.
   - TODO verify in your dashboard: Supabase has a "test phone numbers and OTPs" setting for demos without real SMS. Check whether it works without a paid SMS provider.
3. **Roles:** every account is a citizen unless you give it a role.
   - Have each staff member sign in once, then run this in SQL Editor. Check the stored phone format under Authentication → Users first; it is usually without `+`.
     ```sql
     update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"engineer","department":"roads"}'::jsonb
     where phone = '919876543210';
     update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"chief"}'::jsonb
     where phone = '919876500000';
     ```
   - Department keys come from `config/tamil_nadu.json` → `departments`: `roads`, `storm_water`, `solid_waste`, `electrical`, `water`, `general`.
4. **Run:** `node server.js` with those variables set, or `docker compose up` with them in `.env`. A role change shows after the next sign-in, or within about 60 seconds.

## Tested vs not tested
- **Tested:** `node --test` (29 pass, including 5 sign-in tests with a stand-in Supabase), and both pages in a browser against a local stand-in. Checked: wrong number, wrong code, sign-in, own-complaints-only, citizen blocked from the Agent page, engineer locked to Roads, sign-out, phone layout at 360 px.
- **NOT tested:** the real Supabase project and real SMS delivery. Needs your URL, anon key and SMS provider.
- Phone microphone still needs an `https://` address, as before.
