#!/bin/sh
# Daily MySQL backup for Petra City, run by a cPanel cron job (see docs/HOSTING.md → Backups).
# Reads the database settings from ~/petra-api/.env on the server; the password never leaves the server
# and is never printed. Keeps the newest 14 dumps (retention approved by Mohamad, Q35).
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

# Credentials go into a private temporary option file (never on the command line), removed on exit.
CNF=$(mktemp "$HOME/.petra-backup-XXXXXX")
trap 'rm -f "$CNF"' EXIT
printf '[client]\nuser=%s\npassword="%s"\nsocket=%s\n' "$DB_USER" "$(val DATABASE_PASSWORD)" "${SOCKET:-/var/lib/mysql/mysql.sock}" > "$CNF"

STAMP=$(date +%Y-%m-%d)
TARGET="$OUT/petracity-$STAMP.sql.gz"
mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --routines --no-tablespaces "$DB" | gzip -9 > "$TARGET.tmp"
mv "$TARGET.tmp" "$TARGET"

# Retention: keep the newest $KEEP dumps.
ls -1t "$OUT"/petracity-*.sql.gz 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r old; do rm -f "$old"; done
echo "$(date '+%Y-%m-%d %H:%M') backup written: $TARGET ($(wc -c < "$TARGET") bytes)"
