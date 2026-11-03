#!/bin/sh
# Daily MySQL backup for Petra City, run by a cPanel cron job (see docs/HOSTING.md → Backups).
# Reads the database settings from ~/petra-api/.env on the server; the password never leaves the server
# and is never printed. Keeps the newest 14 dumps (retention approved by Mohamad, Q35).
# Any failure stops the script with a non-zero exit, and no partial dump is kept.
set -eu
umask 077
APP="$HOME/petra-api"
OUT="$HOME/backups/mysql"
KEEP=14
mkdir -p "$OUT"

# Value of KEY in .env, without surrounding single or double quotes.
val() {
  sed -n "s/^$1=//p" "$APP/.env" | tail -n 1 | sed "s/^'\(.*\)'\$/\1/; s/^\"\(.*\)\"\$/\1/"
}

DB=$(val DATABASE_NAME)
DB_USER=$(val DATABASE_USER)
SOCKET=$(val DATABASE_SOCKET)
[ -n "$DB" ] && [ -n "$DB_USER" ] || { echo "DATABASE_NAME and DATABASE_USER must be set in $APP/.env" >&2; exit 1; }

STAMP=$(date +%Y-%m-%d)
TARGET="$OUT/petracity-$STAMP.sql.gz"
SQL="$OUT/.petracity-$STAMP.sql.tmp"

# Credentials go into a private temporary option file (never on the command line). Everything temporary
# is removed on exit, including a half-written dump after a failure.
CNF=$(mktemp "$HOME/.petra-backup-XXXXXX")
trap 'rm -f "$CNF" "$SQL" "$TARGET.tmp"' EXIT
printf '[client]\nuser=%s\npassword="%s"\nsocket=%s\n' "$DB_USER" "$(val DATABASE_PASSWORD)" "${SOCKET:-/var/lib/mysql/mysql.sock}" > "$CNF"

# Shared hosting does not grant RELOAD, and mysqldump's --single-transaction runs FLUSH TABLES, which needs it
# ("Access denied … RELOAD", seen 2026-11-03). So the dump uses table locks instead (the database user has
# LOCK TABLES), which is consistent for a database this size. GTID output is turned off when supported.
GTID=""
if mysqldump --help 2>/dev/null | grep -q -- '--set-gtid-purged'; then GTID="--set-gtid-purged=OFF"; fi

# Dump to a file first (not a pipe), so a mysqldump failure stops the script instead of being hidden by gzip.
# shellcheck disable=SC2086
mysqldump --defaults-extra-file="$CNF" --lock-tables --quick --no-tablespaces $GTID "$DB" > "$SQL"
gzip -9 -c "$SQL" > "$TARGET.tmp"
mv "$TARGET.tmp" "$TARGET"

# Retention: keep the newest $KEEP dumps.
ls -1t "$OUT"/petracity-*.sql.gz 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r old; do rm -f "$old"; done
echo "$(date '+%Y-%m-%d %H:%M') backup written: $TARGET ($(wc -c < "$TARGET") bytes)"
