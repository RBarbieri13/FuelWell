# Database targets

The shipping web app and its iOS web shell use the migration chain in the repository root, `supabase/migrations/`. Review its [ordered manifest](../../../docs/SUPABASE-MIGRATION-MANIFEST.md) and compare the target's `supabase_migrations.schema_migrations` ledger before applying changes.

The three SQL files in this directory record a separate native prototype. They include incompatible definitions for shared names such as `profiles` and `coach_messages`. They live outside the Supabase CLI migration directory so that a native working directory cannot pick them up during an ordinary migration run. The optional Phase 7 compatibility test loads its fixtures into a disposable database transaction.

## Checking an existing environment

The database owner should compare the staging ledger and schema with a clean replay of the canonical web chain. The migration runner checks known column conflicts with `tools/supabase/check-web-lineage.sql` before it applies any SQL. For example, check whether `public.coach_messages` has `conversation_id` and `content_jsonb` (web) or `user_id` and `body` (native). Compare owner policies, grants, constraints and indexes as well as columns. Record the target, ledger versions and differences without exporting user rows or keys.

If staging has native or mixed tables, retain its data and prepare a reviewed additive upgrade from that exact schema. Rehearse against a disposable copy, compare with the clean replay and run application queries as separate test users before approving an apply. Hosted staging lineage and upgrade equivalence require verification by its owner.
