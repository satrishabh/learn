#!/bin/sh
# Restores the dumps from export-from-cluster.ps1 into the self-hosted stack's database. Run it on the host,
# with the app container STOPPED (the database running). It replaces both schemas completely.
#
#   sh restore.sh <db-container> <dump-dir>
#   e.g. sh restore.sh "$(docker ps -qf label=com.docker.compose.service=db -f name=learn)" ~/learn-cutover
set -eu
container="$1"
dir="$2"

for pair in sarvaikam:learn sarvaikam_reels:learn_reels; do
  schema="${pair%%:*}"
  role="${pair##*:}"
  [ -s "$dir/$schema.sql" ] || { echo "missing $dir/$schema.sql" >&2; exit 1; }
  docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U learn_admin -d learn -q \
    -c "DROP SCHEMA IF EXISTS $schema CASCADE" -c "CREATE SCHEMA $schema AUTHORIZATION $role"
  # Objects are created as the app role, so the app owns its tables exactly as in the cluster.
  # The schema already exists (owned by the role), so the dump's CREATE SCHEMA is dropped.
  { echo "SET ROLE $role;"; sed '/^CREATE SCHEMA /d' "$dir/$schema.sql"; } \
    | docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U learn_admin -d learn -q
  echo "restored $schema as $role"
done

docker exec -i "$container" psql -U learn_admin -d learn -tA -c \
  "select table_schema, count(*) from information_schema.tables where table_schema in ('sarvaikam','sarvaikam_reels') group by 1"
