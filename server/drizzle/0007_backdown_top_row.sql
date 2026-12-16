ALTER TABLE "day_exercises" ADD COLUMN "top_row_id" integer;--> statement-breakpoint
ALTER TABLE "day_exercises" ADD COLUMN "top_set_no" integer;--> statement-breakpoint
ALTER TABLE "day_exercises" ADD CONSTRAINT "day_exercises_top_row_id_day_exercises_id_fk" FOREIGN KEY ("top_row_id") REFERENCES "public"."day_exercises"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_exercises" ADD CONSTRAINT "day_exercises_top_set_no_check" CHECK ("day_exercises"."top_set_no" >= 1);