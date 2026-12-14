CREATE TABLE "sheet_rows" (
	"day_exercise_id" integer PRIMARY KEY NOT NULL,
	"name_cell" text NOT NULL,
	"name_text" text NOT NULL,
	"prescribed_cell" text NOT NULL,
	"prescribed_text" text NOT NULL,
	"weight_cell" text NOT NULL,
	"weight_text" text NOT NULL,
	"weight_written" boolean DEFAULT false NOT NULL,
	"rpe_cell" text NOT NULL,
	"rpe_text" text NOT NULL,
	"rpe_written" boolean DEFAULT false NOT NULL,
	"notes_cell" text NOT NULL,
	"notes_text" text NOT NULL,
	"notes_written" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sheet_rows" ADD CONSTRAINT "sheet_rows_day_exercise_id_day_exercises_id_fk" FOREIGN KEY ("day_exercise_id") REFERENCES "public"."day_exercises"("id") ON DELETE cascade ON UPDATE no action;