# Reader analytics release checklist

Do not merge until verified. Apply `supabase/reader-analytics.sql` in a staging Supabase project with the existing schema. Never expose service-role credentials in the browser.

- Run `npm ci` and `npm run build`.
- As an anonymous visitor, verify the RPC records a visit and published chapter progress, but direct SELECT and writes are denied.
- As a non-admin authenticated user, verify SELECT returns no analytics rows.
- As an admin, verify dashboard reads work and the RPC does not record admin activity.
- Verify duplicate daily visits are deduplicated and progress never decreases; unpublished chapters are rejected.
- Test focused reading, background tabs, quick scrolling and returning on another UTC day.
- Verify existing likes, comments, bookmarks and chapter navigation still work.

Metrics are browser estimates, not people. Completion is inferred from scroll and focused time; signed-out author visits can count. No historical backfill. Production migration and merge require author approval.
