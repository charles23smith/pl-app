CREATE TYPE "public"."category" AS ENUM('bench', 'squat', 'deadlift', 'accessory');--> statement-breakpoint
CREATE TABLE "day_exercises" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "day_exercises_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"day_id" integer NOT NULL,
	"exercise_id" integer NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "day_exercises_day_position_unique" UNIQUE("day_id","position"),
	CONSTRAINT "day_exercises_position_check" CHECK ("day_exercises"."position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "exercises" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "exercises_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"category" "category" NOT NULL,
	"increment_override" numeric(5, 2),
	CONSTRAINT "exercises_user_id_name_unique" UNIQUE("user_id","name"),
	CONSTRAINT "exercises_increment_override_check" CHECK ("exercises"."increment_override" >= 0)
);
--> statement-breakpoint
CREATE TABLE "program_days" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "program_days_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"program_id" integer NOT NULL,
	"week" integer NOT NULL,
	"day" integer NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "program_days_program_week_day_unique" UNIQUE("program_id","week","day"),
	CONSTRAINT "program_days_week_check" CHECK ("program_days"."week" >= 1),
	CONSTRAINT "program_days_day_check" CHECK ("program_days"."day" >= 1)
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "programs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "progression" (
	"user_id" integer NOT NULL,
	"category" "category" NOT NULL,
	"increment" numeric(5, 2) NOT NULL,
	CONSTRAINT "progression_user_id_category_pk" PRIMARY KEY("user_id","category"),
	CONSTRAINT "progression_increment_check" CHECK ("progression"."increment" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sets" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sets_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"day_exercise_id" integer NOT NULL,
	"set_no" integer NOT NULL,
	"target_reps" integer,
	"target_rpe" numeric(3, 1),
	"target_pct" numeric(5, 2),
	"weight" numeric(6, 2),
	"reps" integer,
	"rpe" numeric(3, 1),
	"completed_at" timestamp with time zone,
	"sheet_cell" text,
	CONSTRAINT "sets_day_exercise_set_no_unique" UNIQUE("day_exercise_id","set_no"),
	CONSTRAINT "sets_set_no_check" CHECK ("sets"."set_no" >= 1),
	CONSTRAINT "sets_weight_check" CHECK ("sets"."weight" >= 0),
	CONSTRAINT "sets_reps_check" CHECK ("sets"."reps" >= 0),
	CONSTRAINT "sets_rpe_check" CHECK ("sets"."rpe" between 1 and 10),
	CONSTRAINT "sets_target_rpe_check" CHECK ("sets"."target_rpe" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "day_exercises" ADD CONSTRAINT "day_exercises_day_id_program_days_id_fk" FOREIGN KEY ("day_id") REFERENCES "public"."program_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_exercises" ADD CONSTRAINT "day_exercises_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exercises" ADD CONSTRAINT "exercises_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_days" ADD CONSTRAINT "program_days_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progression" ADD CONSTRAINT "progression_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sets" ADD CONSTRAINT "sets_day_exercise_id_day_exercises_id_fk" FOREIGN KEY ("day_exercise_id") REFERENCES "public"."day_exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "day_exercises_exercise_id_idx" ON "day_exercises" USING btree ("exercise_id");--> statement-breakpoint
CREATE INDEX "programs_user_id_idx" ON "programs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");