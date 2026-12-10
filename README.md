# Bond

Bond is being moved from a local prototype to a Supabase-backed app in phases. Phases 1 and 2 provide account authentication, private profiles, partner invitations, and couple creation. Phase 3 adds authenticated, couple-scoped chat; the separate local demo remains available.

## Delivery status

Phases 1–3 are closed: magic-link and Google sign-in are confirmed working, owner-only profile row-level security was verified, invitation/couple migration 3 is applied, and chat migration 4 is applied to the linked Supabase project. Authenticated two-account RLS, realtime, reactions, read receipts, and retry/idempotency behavior were verified against the linked project.

After saving a profile, the app proceeds to partner setup. Once a couple is connected, signed-in users enter the persistent chat. The separate local prototype demo remains available.

## Run locally

```bash
npm install
```

Copy `.env.example` to `.env` and add a Supabase project URL and publishable (or legacy anon) key:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Use `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (recommended) or the legacy `EXPO_PUBLIC_SUPABASE_ANON_KEY`. These are client-side keys; never put a Supabase `service_role`/secret key in the app. `.env` is ignored by git. Without project settings, account sign-in is disabled and the local prototype demo remains available.

Apply the migrations in order to your **development** Supabase project using the SQL Editor:

1. [`supabase/migrations/20261204170000_auth_profiles.sql`](./supabase/migrations/20261204170000_auth_profiles.sql) creates the profile table, auth-user trigger, and owner-only row-level security policies.
2. [`supabase/migrations/20261210110038_backfill_existing_auth_profiles.sql`](./supabase/migrations/20261210110038_backfill_existing_auth_profiles.sql) provisions profiles for existing auth accounts.
3. [`supabase/migrations/20261210130000_partner_invitations.sql`](./supabase/migrations/20261210130000_partner_invitations.sql) adds private partner invitations, couple membership, invitation/acceptance RPCs, expiry, uniqueness constraints, and couple-member RLS.
4. [`supabase/migrations/20261210143000_chat.sql`](./supabase/migrations/20261210143000_chat.sql) adds couple-scoped messages, reactions, read receipts, idempotency keys, RLS, private typing-broadcast policies, and Realtime publication registration.

The linked Coral project has migrations 1–4 applied. Apply migrations 1–4 in order to any other configured project before using the corresponding features.

Enable email sign-in and Google in Supabase **Authentication → Providers**. For Google, configure the OAuth client ID and secret in Supabase and add the callback URL shown by Supabase to the Google OAuth client's authorized redirect URIs. Add the app callback `bond://auth/callback` and your local web callback (usually `http://localhost:8081/auth/callback`) to the Supabase redirect URL allowlist. Expo Go may use an `exp://.../--/auth/callback` URL; allow the exact URL shown by the app during development. For native release/development builds, register the `bond` URL scheme with the OAuth provider and rebuild after changing native app configuration.

Start Expo:

```bash
npm run start
```

Press `w` for web, or open the project in Expo Go. Use `npm run typecheck` to check TypeScript.

## Deploy to Vercel

Import the repository into Vercel or deploy it with the Vercel CLI. The project builds the web app with `npm run build:web` and serves the static export from `dist`. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Vercel project's environment variables for Preview and Production deployments. These values are embedded in the client bundle; never use a Supabase secret or service-role key. Add the deployed Vercel URL (including its auth callback path as appropriate) to the Supabase Authentication redirect URL allowlist.

## Phase 1–3 behavior

- Email magic links and Google OAuth create/restore a Supabase Auth session. Native session tokens use Expo SecureStore (stored in bounded chunks when needed); web sessions use browser local storage.
- The signed-in path loads and saves the authenticated user's profile and two love-language choices. The database policy only permits a user to read or change their own profile.
- A completed profile can send a partner invitation by email. The recipient signs in with the invited email and accepts to create a couple. Invitations expire after seven days; a sender or recipient can cancel a pending invitation, and the sender can resend it. A person can belong to one active couple at a time.
- Couple and membership data are readable only by active members. Invitation records are readable by their sender; recipient details are revealed only through an email-matched invitation RPC.
- In the authenticated path, chat messages and heart reactions persist in Supabase; the feed refreshes from Realtime, read receipts are recorded, and private couple-channel broadcasts drive the typing indicator. Failed sends can be retried with the same idempotency key.
- Chat supports text, appreciation, text-only memory, goal-idea, trivia-question, and weekly-check-in prompt cards. Trivia answers are deliberately excluded from chat payloads until the private answer/reveal lifecycle in Phase 4; goal tracking and check-in submissions remain later-phase work. Push notifications are not part of Phase 3.
- Migration 4 must be applied before the authenticated chat can load. It is applied to the linked Coral project.
- Signing out returns to authentication.
- **Explore the local prototype demo** opens the earlier mock onboarding/chat/goals/check-in experience. Its data is local and is not connected to authenticated accounts.

Live sign-in requires a user-configured Supabase project, provider credentials, and redirect allowlist. No hosted project is created by this codebase.

## Before beta

The app remains on Expo SDK 52 and the current dependency tree has unresolved `npm audit` findings. Review and resolve those findings, upgrading to a supported Expo SDK as needed, before beta or production release.
