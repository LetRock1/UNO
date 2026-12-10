DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'enum_games_status' AND pg_type_is_visible(oid)
  ) THEN
    CREATE TYPE "enum_games_status" AS ENUM ('completed', 'forfeit', 'cancelled');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'enum_game_players_result' AND pg_type_is_visible(oid)
  ) THEN
    CREATE TYPE "enum_game_players_result" AS ENUM ('won', 'lost');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "username" VARCHAR(50) NOT NULL UNIQUE,
  "password_hash" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "users_username_lower_unique" ON "users" (LOWER("username"));

CREATE TABLE IF NOT EXISTS "games" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "room_code" VARCHAR(6) NOT NULL,
  "status" "enum_games_status" NOT NULL,
  "started_at" TIMESTAMPTZ NOT NULL,
  "finished_at" TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS "game_players" (
  "game_id" UUID NOT NULL REFERENCES "games" ("id") ON DELETE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "result" "enum_game_players_result",
  "cards_remaining" INTEGER NOT NULL,
  PRIMARY KEY ("game_id", "user_id")
);

CREATE INDEX IF NOT EXISTS "game_players_user_id_idx" ON "game_players" ("user_id");
