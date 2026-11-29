#!/bin/sh
# First start of an empty database only (postgres image initdb hook). Recreates the layout Learn has in the AIO
# cluster's shared Postgres, so a pg_dump from there restores unchanged:
#   role learn       -> schema sarvaikam        (content, auth, progress; search_path sarvaikam)
#   role learn_reels -> schema sarvaikam_reels  (reels; search_path sarvaikam_reels)
# No `set -eu`: the image sources this file when it is not executable, and options would leak into its entrypoint.
: "${LEARN_DB_PASSWORD:?LEARN_DB_PASSWORD is required}" "${REELS_DB_PASSWORD:?REELS_DB_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v learn_pw="$LEARN_DB_PASSWORD" -v reels_pw="$REELS_DB_PASSWORD" <<'SQL'
CREATE ROLE learn LOGIN PASSWORD :'learn_pw';
CREATE ROLE learn_reels LOGIN PASSWORD :'reels_pw';
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA sarvaikam AUTHORIZATION learn;
CREATE SCHEMA sarvaikam_reels AUTHORIZATION learn_reels;
ALTER ROLE learn IN DATABASE learn SET search_path = sarvaikam, pg_catalog;
ALTER ROLE learn_reels IN DATABASE learn SET search_path = sarvaikam_reels, pg_catalog;
GRANT CONNECT ON DATABASE learn TO learn, learn_reels;
SQL
