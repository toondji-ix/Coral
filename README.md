# Bond

Bond is being moved from a local prototype to a Supabase-backed app in phases. The current build implements Phase 1: account authentication and private profile/love-language storage. The existing couple experience remains available as a separate local demo.

## Delivery status

Phase 1 is closed: magic-link and Google sign-in are confirmed working, a completed profile is present in the linked Supabase project, and owner-only profile row-level security was verified. Phase 2 invitation and couple flows are implemented, and the invitation/couple migration has been applied to the linked Supabase project.

After saving a profile, the app proceeds to the Phase 2 invitation screen. The separate local prototype demo remains available.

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

The linked Coral project has migration 3 applied. Apply it to any other configured project before using partner invitations there.

Enable email sign-in and Google in Supabase **Authentication → Providers**. For Google, configure the OAuth client ID and secret in Supabase and add the callback URL shown by Supabase to the Google OAuth client's authorized redirect URIs. Add the app callback `bond://auth/callback` and your local web callback (usually `http://localhost:8081/auth/callback`) to the Supabase redirect URL allowlist. Expo Go may use an `exp://.../--/auth/callback` URL; allow the exact URL shown by the app during development. For native release/development builds, register the `bond` URL scheme with the OAuth provider and rebuild after changing native app configuration.

Start Expo:

```bash
npm run start
```

Press `w` for web, or open the project in Expo Go. Use `npm run typecheck` to check TypeScript.

## Deploy to Vercel

Import the repository into Vercel or deploy it with the Vercel CLI. The project builds the web app with `npm run build:web` and serves the static export from `dist`. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Vercel project's environment variables for Preview and Production deployments. These values are embedded in the client bundle; never use a Supabase secret or service-role key. Add the deployed Vercel URL (including its auth callback path as appropriate) to the Supabase Authentication redirect URL allowlist.

## Phase 1 and 2 behavior

- Email magic links and Google OAuth create/restore a Supabase Auth session. Native session tokens use Expo SecureStore (stored in bounded chunks when needed); web sessions use browser local storage.
- The signed-in path loads and saves the authenticated user's profile and two love-language choices. The database policy only permits a user to read or change their own profile.
- A completed profile can send a partner invitation by email. The recipient signs in with the invited email and accepts to create a couple. Invitations expire after seven days; a sender or recipient can cancel a pending invitation, and the sender can resend it. A person can belong to one active couple at a time.
- Couple and membership data are readable only by active members. Invitation records are readable by their sender; recipient details are revealed only through an email-matched invitation RPC.
- After acceptance, the app confirms the shared space is ready. Couple chat and shared activities remain in later phases.
- Signing out returns to authentication.
- **Explore the local prototype demo** opens the earlier mock onboarding/chat/goals/check-in experience. Its data is local and is not connected to authenticated accounts.

Live sign-in requires a user-configured Supabase project, provider credentials, and redirect allowlist. No hosted project is created by this codebase.

## Before beta

The app remains on Expo SDK 52 and the current dependency tree has unresolved `npm audit` findings. Review and resolve those findings, upgrading to a supported Expo SDK as needed, before beta or production release.
