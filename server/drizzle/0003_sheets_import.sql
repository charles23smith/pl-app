ALTER TABLE "day_exercises" ADD COLUMN "coach_note" text;--> statement-breakpoint
ALTER TABLE "day_exercises" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "day_exercises" ADD COLUMN "logged_text" text;--> statement-breakpoint
ALTER TABLE "program_days" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "spreadsheet_id" text;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "sheet_tab_id" integer;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "sheet_tab_title" text;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "keyword_misses" integer;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "category_corrections" integer;--> statement-breakpoint
ALTER TABLE "sets" ADD COLUMN "prescription" text;--> statement-breakpoint
ALTER TABLE "sets" ADD COLUMN "target_reps_max" integer;--> statement-breakpoint
ALTER TABLE "sets" ADD COLUMN "target_rpe_max" numeric(3, 1);--> statement-breakpoint
ALTER TABLE "day_exercises" ADD CONSTRAINT "day_exercises_notes_length_check" CHECK (char_length("day_exercises"."notes") <= 2000);--> statement-breakpoint
ALTER TABLE "sets" ADD CONSTRAINT "sets_target_rpe_max_check" CHECK ("sets"."target_rpe_max" between 1 and 10 and "sets"."target_rpe_max" >= "sets"."target_rpe");--> statement-breakpoint
ALTER TABLE "sets" ADD CONSTRAINT "sets_target_reps_max_check" CHECK ("sets"."target_reps_max" >= "sets"."target_reps");