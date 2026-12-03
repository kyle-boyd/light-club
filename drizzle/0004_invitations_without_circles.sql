ALTER TABLE "invitations" DROP CONSTRAINT "invitations_slot_range";--> statement-breakpoint
DROP INDEX "invitations_live_slot_key";--> statement-breakpoint
ALTER TABLE "invitations" ALTER COLUMN "circle_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_live_slot_per_inviter_key" ON "invitations" USING btree ("inviter_member_id","slot_number") WHERE "invitations"."status" in ('available', 'pending');--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_slot_positive" CHECK ("invitations"."slot_number" >= 1);