ALTER TABLE "sheet_rows" ALTER COLUMN "notes_cell" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sheet_rows" ALTER COLUMN "notes_text" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "set_separator" text DEFAULT '/' NOT NULL;--> statement-breakpoint
ALTER TABLE "sets" ADD COLUMN "target_weight" numeric(6, 2);--> statement-breakpoint
ALTER TABLE "sheet_rows" ADD COLUMN "load_cell" text;--> statement-breakpoint
ALTER TABLE "sheet_rows" ADD COLUMN "load_text" text;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_set_separator_check" CHECK ("programs"."set_separator" in ('/', ', '));--> statement-breakpoint
ALTER TABLE "sets" ADD CONSTRAINT "sets_target_weight_check" CHECK ("sets"."target_weight" >= 0);