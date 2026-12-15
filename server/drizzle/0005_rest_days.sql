ALTER TABLE "program_days" ALTER COLUMN "day" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "program_days" ADD COLUMN "position" integer;--> statement-breakpoint
-- Hand-edited: days imported before #65 are all training days, in day order, so their position is their day number.
UPDATE "program_days" SET "position" = "day";--> statement-breakpoint
ALTER TABLE "program_days" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "program_days" ADD COLUMN "rest" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "program_days" ADD CONSTRAINT "program_days_program_week_position_unique" UNIQUE("program_id","week","position");--> statement-breakpoint
ALTER TABLE "program_days" ADD CONSTRAINT "program_days_position_check" CHECK ("program_days"."position" >= 1);--> statement-breakpoint
ALTER TABLE "program_days" ADD CONSTRAINT "program_days_rest_day_check" CHECK (("program_days"."rest" and "program_days"."day" is null) or (not "program_days"."rest" and "program_days"."day" is not null));