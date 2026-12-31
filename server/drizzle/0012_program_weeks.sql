CREATE TABLE "program_weeks" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "program_weeks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"program_id" integer NOT NULL,
	"week" integer NOT NULL,
	"label" text NOT NULL,
	"cell" text NOT NULL,
	CONSTRAINT "program_weeks_program_week_unique" UNIQUE("program_id","week"),
	CONSTRAINT "program_weeks_week_check" CHECK ("program_weeks"."week" >= 1)
);
--> statement-breakpoint
ALTER TABLE "program_weeks" ADD CONSTRAINT "program_weeks_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;