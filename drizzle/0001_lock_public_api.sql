-- Supabase (and similar hosts) expose tables through an auto-generated public API.
-- Turning on row-level security with no policies blocks that API from every table.
-- The app connects as the table owner, which bypasses RLS, so this doesn't affect it.
ALTER TABLE "members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "circles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "circle_memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "join_requests" ENABLE ROW LEVEL SECURITY;
