// `migrate:create` emits MigrateUpArgs/MigrateDownArgs as value imports. They are
// types, so under `verbatimModuleSyntax` they survive to runtime and the ESM loader
// fails on a missing export. Split them into a type-only import after every generate.
import { sql } from '@payloadcms/db-postgres'
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_tools_pricing" AS ENUM('free', 'freemium', 'paid');
  CREATE TYPE "public"."enum_tools_status" AS ENUM('pending', 'approved', 'rejected', 'needs_changes');
  CREATE TYPE "public"."enum_tools_tier" AS ENUM('free');
  CREATE TYPE "public"."enum_tools_link_rel" AS ENUM('dofollow', 'nofollow', 'sponsored');
  CREATE TYPE "public"."enum_tools_badge_render_mode" AS ENUM('html', 'rendered');
  CREATE TYPE "public"."enum_submission_events_type" AS ENUM('submitted', 'prescreen_passed', 'prescreen_rejected', 'published', 'edited', 'requeued', 'badge_verified', 'badge_missing', 'badge_warned', 'unpublished', 'needs_changes');
  CREATE TYPE "public"."enum_submission_events_actor" AS ENUM('maker', 'staff', 'system');
  CREATE TYPE "public"."enum_funnel_events_step" AS ENUM('cta_click', 'signup', 'form_complete', 'badge_copy', 'badge_verify');
  CREATE TYPE "public"."enum_media_kind" AS ENUM('logo', 'screenshot', 'og', 'other');
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "accounts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"email" varchar NOT NULL,
  	"name" varchar,
  	"avatar_url" varchar,
  	"verified" boolean DEFAULT false,
  	"verified_at" timestamp(3) with time zone,
  	"last_login_at" timestamp(3) with time zone,
  	"signup_source" varchar,
  	"country" varchar,
  	"utm_source" varchar,
  	"utm_medium" varchar,
  	"utm_campaign" varchar,
  	"otp_hash" varchar,
  	"otp_expires_at" timestamp(3) with time zone,
  	"otp_attempts" numeric DEFAULT 0,
  	"otp_last_sent_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "categories" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"icon" varchar,
  	"description" varchar,
  	"tint" varchar DEFAULT '#e8f6ee',
  	"fg" varchar DEFAULT '#0f9d58',
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "tools" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar,
  	"url" varchar NOT NULL,
  	"tagline" varchar,
  	"description" jsonb,
  	"category_id" integer,
  	"pricing" "enum_tools_pricing" DEFAULT 'free',
  	"logo_id" integer,
  	"screenshot_id" integer,
  	"logo_bg" varchar,
  	"status" "enum_tools_status" DEFAULT 'pending' NOT NULL,
  	"tier" "enum_tools_tier" DEFAULT 'free',
  	"curated" boolean DEFAULT false,
  	"ai_score" numeric,
  	"ai_review" jsonb,
  	"submitted_email" varchar,
  	"listed_at" timestamp(3) with time zone,
  	"link_rel" "enum_tools_link_rel" DEFAULT 'nofollow',
  	"badge_verified" boolean DEFAULT false,
  	"badge_render_mode" "enum_tools_badge_render_mode",
  	"badge_last_seen" timestamp(3) with time zone,
  	"badge_missing_streak" numeric DEFAULT 0,
  	"badge_warned_at" timestamp(3) with time zone,
  	"url_last_checked_at" timestamp(3) with time zone,
  	"url_last_status" numeric,
  	"url_failing_streak" numeric DEFAULT 0,
  	"noindex" boolean DEFAULT false,
  	"search_volume" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "submission_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"tool_id" integer NOT NULL,
  	"type" "enum_submission_events_type" NOT NULL,
  	"actor" "enum_submission_events_actor" DEFAULT 'system',
  	"message" varchar,
  	"data" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "funnel_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"visitor_id" varchar NOT NULL,
  	"step" "enum_funnel_events_step" NOT NULL,
  	"email" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar,
  	"kind" "enum_media_kind" DEFAULT 'other',
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric
  );
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer,
  	"accounts_id" integer,
  	"categories_id" integer,
  	"tools_id" integer,
  	"submission_events_id" integer,
  	"funnel_events_id" integer,
  	"media_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "tools" ADD CONSTRAINT "tools_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tools" ADD CONSTRAINT "tools_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tools" ADD CONSTRAINT "tools_screenshot_id_media_id_fk" FOREIGN KEY ("screenshot_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "submission_events" ADD CONSTRAINT "submission_events_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "public"."tools"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_accounts_fk" FOREIGN KEY ("accounts_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_categories_fk" FOREIGN KEY ("categories_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tools_fk" FOREIGN KEY ("tools_id") REFERENCES "public"."tools"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_submission_events_fk" FOREIGN KEY ("submission_events_id") REFERENCES "public"."submission_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_funnel_events_fk" FOREIGN KEY ("funnel_events_id") REFERENCES "public"."funnel_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE UNIQUE INDEX "accounts_email_idx" ON "accounts" USING btree ("email");
  CREATE INDEX "accounts_verified_idx" ON "accounts" USING btree ("verified");
  CREATE INDEX "accounts_signup_source_idx" ON "accounts" USING btree ("signup_source");
  CREATE INDEX "accounts_country_idx" ON "accounts" USING btree ("country");
  CREATE INDEX "accounts_updated_at_idx" ON "accounts" USING btree ("updated_at");
  CREATE INDEX "accounts_created_at_idx" ON "accounts" USING btree ("created_at");
  CREATE UNIQUE INDEX "categories_slug_idx" ON "categories" USING btree ("slug");
  CREATE INDEX "categories_updated_at_idx" ON "categories" USING btree ("updated_at");
  CREATE INDEX "categories_created_at_idx" ON "categories" USING btree ("created_at");
  CREATE UNIQUE INDEX "tools_slug_idx" ON "tools" USING btree ("slug");
  CREATE INDEX "tools_url_idx" ON "tools" USING btree ("url");
  CREATE INDEX "tools_category_idx" ON "tools" USING btree ("category_id");
  CREATE INDEX "tools_logo_idx" ON "tools" USING btree ("logo_id");
  CREATE INDEX "tools_screenshot_idx" ON "tools" USING btree ("screenshot_id");
  CREATE INDEX "tools_status_idx" ON "tools" USING btree ("status");
  CREATE INDEX "tools_curated_idx" ON "tools" USING btree ("curated");
  CREATE INDEX "tools_submitted_email_idx" ON "tools" USING btree ("submitted_email");
  CREATE INDEX "tools_listed_at_idx" ON "tools" USING btree ("listed_at");
  CREATE INDEX "tools_badge_verified_idx" ON "tools" USING btree ("badge_verified");
  CREATE INDEX "tools_noindex_idx" ON "tools" USING btree ("noindex");
  CREATE INDEX "tools_search_volume_idx" ON "tools" USING btree ("search_volume");
  CREATE INDEX "tools_updated_at_idx" ON "tools" USING btree ("updated_at");
  CREATE INDEX "tools_created_at_idx" ON "tools" USING btree ("created_at");
  CREATE INDEX "submission_events_tool_idx" ON "submission_events" USING btree ("tool_id");
  CREATE INDEX "submission_events_type_idx" ON "submission_events" USING btree ("type");
  CREATE INDEX "submission_events_updated_at_idx" ON "submission_events" USING btree ("updated_at");
  CREATE INDEX "submission_events_created_at_idx" ON "submission_events" USING btree ("created_at");
  CREATE INDEX "funnel_events_visitor_id_idx" ON "funnel_events" USING btree ("visitor_id");
  CREATE INDEX "funnel_events_step_idx" ON "funnel_events" USING btree ("step");
  CREATE INDEX "funnel_events_email_idx" ON "funnel_events" USING btree ("email");
  CREATE INDEX "funnel_events_updated_at_idx" ON "funnel_events" USING btree ("updated_at");
  CREATE INDEX "funnel_events_created_at_idx" ON "funnel_events" USING btree ("created_at");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_locked_documents_rels_accounts_id_idx" ON "payload_locked_documents_rels" USING btree ("accounts_id");
  CREATE INDEX "payload_locked_documents_rels_categories_id_idx" ON "payload_locked_documents_rels" USING btree ("categories_id");
  CREATE INDEX "payload_locked_documents_rels_tools_id_idx" ON "payload_locked_documents_rels" USING btree ("tools_id");
  CREATE INDEX "payload_locked_documents_rels_submission_events_id_idx" ON "payload_locked_documents_rels" USING btree ("submission_events_id");
  CREATE INDEX "payload_locked_documents_rels_funnel_events_id_idx" ON "payload_locked_documents_rels" USING btree ("funnel_events_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");`)

  /**
   * HAND-WRITTEN. Payload's collection config has no way to express a compound unique
   * index, so this statement exists in no schema push and in no generated migration —
   * regenerating this file will not reproduce it. Do not drop it.
   *
   * This index IS the funnel dedupe guarantee: one row per visitor per step. The
   * client's localStorage suppression is only an optimisation to save a round trip, and
   * a cleared cache, a second device, or a hand-crafted request all bypass it. Inserts
   * rely on this index raising a conflict, never on a stored counter.
   */
  await db.execute(sql`
  CREATE UNIQUE INDEX "funnel_events_visitor_id_step_idx" ON "funnel_events" USING btree ("visitor_id", "step");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "accounts" CASCADE;
  DROP TABLE "categories" CASCADE;
  DROP TABLE "tools" CASCADE;
  DROP TABLE "submission_events" CASCADE;
  DROP TABLE "funnel_events" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TYPE "public"."enum_tools_pricing";
  DROP TYPE "public"."enum_tools_status";
  DROP TYPE "public"."enum_tools_tier";
  DROP TYPE "public"."enum_tools_link_rel";
  DROP TYPE "public"."enum_tools_badge_render_mode";
  DROP TYPE "public"."enum_submission_events_type";
  DROP TYPE "public"."enum_submission_events_actor";
  DROP TYPE "public"."enum_funnel_events_step";
  DROP TYPE "public"."enum_media_kind";`)
}
