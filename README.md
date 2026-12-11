# Bond

Bond is being moved from a local prototype to a Supabase-backed app in phases. Phases 1 and 2 provide account authentication, private profiles, partner invitations, and couple creation. Phase 3 adds authenticated, couple-scoped chat; the separate local demo remains available.

## Delivery status

Phases 1–3 are closed: magic-link and Google sign-in are confirmed working, owner-only profile row-level security was verified, invitation/couple migration 3 is applied, and chat migration 4 is applied to the linked Supabase project. Authenticated two-account RLS, realtime, reactions, read receipts, and retry/idempotency behavior were verified against the linked project.

Phase 4's private trivia question, response, reveal, history, and XP lifecycle is implemented. Trivia migration 5 is applied to the linked project; two-account database checks verified that answers remain hidden until reveal and that reveal awards 10 XP to each partner idempotently.

Phase 5 adds persistent DuoGoals, progress/pause/resume/completion activity in shared chat, idempotent goal rewards, and a live dashboard backed by couple-scoped data. The database prevents an account from being associated with a second couple, including after leaving its first couple.

Phase 6 adds UTC-based couple activity streaks, one daily activity reward per person, and private persisted weekly check-ins. Each partner's answers stay hidden until both submit; then both answers are revealed and each partner receives 20 XP.

After saving a profile, the app proceeds to partner setup. Once a couple is connected, signed-in users can navigate between persistent chat, goals, the live dashboard, and their weekly check-in. The separate local prototype demo remains available.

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
5. [`supabase/migrations/20261210161825_trivia_lifecycle.sql`](./supabase/migrations/20261210161825_trivia_lifecycle.sql) adds couple-scoped trivia rounds, private answers/responses, reveal-gated history, idempotent XP awards, and Realtime updates.
6. [`supabase/migrations/20261211083432_duo_goals_and_lifetime_couple_membership.sql`](./supabase/migrations/20261211083432_duo_goals_and_lifetime_couple_membership.sql) adds persistent couple-scoped goals, atomic goal updates and rewards, live dashboard statistics, Realtime updates, and a lifetime one-couple-per-account guard.
7. [`supabase/migrations/20261211090945_streaks_and_weekly_checkins.sql`](./supabase/migrations/20261211090945_streaks_and_weekly_checkins.sql) adds UTC activity days/streaks, private weekly check-in submissions, reveal-gated RPCs, idempotent rewards, and Realtime updates.
8. [`supabase/migrations/20261211091144_weekly_checkin_conflict_target.sql`](./supabase/migrations/20261211091144_weekly_checkin_conflict_target.sql) makes current-week check-in creation unambiguous in the PL/pgSQL RPCs.
9. [`supabase/migrations/20261211091302_weekly_checkin_completion_atomic.sql`](./supabase/migrations/20261211091302_weekly_checkin_completion_atomic.sql) makes the second-submission/reveal transition atomic with the weekly completion constraint.

The linked Coral project has migrations 1–9 applied. Apply migrations 1–9 in order to any other configured project before using the corresponding features.

Enable email sign-in and Google in Supabase **Authentication → Providers**. For Google, configure the OAuth client ID and secret in Supabase and add the callback URL shown by Supabase to the Google OAuth client's authorized redirect URIs. Add the app callback `bond://auth/callback` and your local web callback (usually `http://localhost:8081/auth/callback`) to the Supabase redirect URL allowlist. Expo Go may use an `exp://.../--/auth/callback` URL; allow the exact URL shown by the app during development. For native release/development builds, register the `bond` URL scheme with the OAuth provider and rebuild after changing native app configuration.

Start Expo:

```bash
npm run start
```

Press `w` for web, or open the project in Expo Go. Use `npm run typecheck` to check TypeScript.

## Deploy to Vercel

Import the repository into Vercel or deploy it with the Vercel CLI. The project builds the web app with `npm run build:web` and serves the static export from `dist`. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Vercel project's environment variables for Preview and Production deployments. These values are embedded in the client bundle; never use a Supabase secret or service-role key. Add the deployed Vercel URL (including its auth callback path as appropriate) to the Supabase Authentication redirect URL allowlist.

## Phases 1–6 behavior

- Email magic links and Google OAuth create/restore a Supabase Auth session. Native session tokens use Expo SecureStore (stored in bounded chunks when needed); web sessions use browser local storage.
- The signed-in path loads and saves the authenticated user's profile and two love-language choices. The database policy only permits a user to read or change their own profile.
- A completed profile can send a partner invitation by email. The recipient signs in with the invited email and accepts to create a couple. Invitations expire after seven days; a sender or recipient can cancel a pending invitation, and the sender can resend it. A person can belong to one active couple at a time.
- Couple and membership data are readable only by active members. Invitation records are readable by their sender; recipient details are revealed only through an email-matched invitation RPC.
- In the authenticated path, chat messages and heart reactions persist in Supabase; the feed refreshes from Realtime, read receipts are recorded, and private couple-channel broadcasts drive the typing indicator. Failed sends can be retried with the same idempotency key.
- Chat supports text, appreciation, text-only memory, goal-idea, trivia-question, and weekly-check-in prompt cards. Trivia questions use a private answer and response lifecycle: only the asker can reveal, both answers stay hidden until reveal, completed rounds appear in trivia history, and each partner receives 10 XP once. Expected answers and partner responses never enter public chat payloads.
- DuoGoals are stored per couple, award 15 XP to their creator and 50 XP to each active partner on completion, and publish creation/progress/pause/resume/completion activity to shared chat. Goal updates and XP awards are atomic; repeated requests cannot award duplicate XP.
- The signed-in dashboard derives its goals, trivia completion, relationship level/XP, weekly activity, and streaks from couple-scoped database data. A streak day is recorded when either active partner sends a message, reacts, responds to/reveals trivia, or submits a weekly check-in. The couple's current streak remains active through yesterday; the best streak is retained across missed days. All activity and weekly boundaries use UTC.
- The first qualifying activity for each person per UTC day awards 5 XP; additional activity that day does not award more. Weekly check-ins open on Monday UTC and use the existing three prompts from the prototype. Each person can submit once per week; retries with the same answers are safe, edits after submission are rejected, and answers remain private until both partners submit. Completion awards 20 XP to each partner and posts one non-sensitive completion card in chat.
- While one partner is waiting, the check-in screen offers a route to send a gentle in-app nudge through chat. Push-delivered reminders and notification preferences remain part of Phase 7.
- The database enforces one lifetime couple association per account, not just one active membership. Invitations to previously coupled accounts are rejected. The migration stops with an explicit error if legacy duplicate memberships exist; resolve those records before retrying it.
- Migrations 4–9 must be applied before the corresponding authenticated chat, trivia, DuoGoals, dashboard, streak, and weekly check-in features are available. All nine are applied to the linked Coral project.
- Signing out returns to authentication.
- **Explore the local prototype demo** opens the earlier mock onboarding/chat/goals/check-in experience. Its data is local and is not connected to authenticated accounts.

Live sign-in requires a user-configured Supabase project, provider credentials, and redirect allowlist. No hosted project is created by this codebase.

## Before beta

The app uses Expo SDK 58, and the manifest, lockfile, and installed packages are aligned. The current dependency tree reports three moderate `npm audit` findings; review and resolve them before beta or production release.
