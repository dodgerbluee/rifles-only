#!/bin/sh
# Data from earlier versions belongs to root. Hand over the files the lobby and the game
# write, by name, then run without root. People keep other things in this folder too (a
# compose file, .env, another container's data), and those never change owner.
set -e
app_user=app
data="${DATA_DIR:-/data}"
accounts="${ACCOUNTS_PATH:-$data/accounts.json}"
career="${CAREER_PATH:-$data/career.json}"

as_app() { su-exec "$app_user" "$@"; }
warn() { echo "WARNING: $*" >&2; }

# own_files DIR NAME...: root's regular files with these names, directly in DIR.
# Links are not followed, and a PostgreSQL folder is never entered.
own_files() {
  dir=$1; shift
  if [ -L "$dir" ] || [ ! -d "$dir" ] || [ -e "$dir/PG_VERSION" ]; then return 0; fi
  for pattern; do
    find "$dir" -xdev -mindepth 1 -maxdepth 1 -type f -user 0 -name "$pattern" \
      -exec chown -h "$app_user:$app_user" {} + 2>/dev/null || true
  done
}
# own_folder DIR NAME...: a subfolder the app itself made, and its files.
own_folder() {
  if [ -L "$1" ] || [ ! -d "$1" ] || [ -e "$1/PG_VERSION" ]; then return 0; fi
  find "$1" -xdev -maxdepth 0 -user 0 -exec chown -h "$app_user:$app_user" {} + 2>/dev/null || true
  own_files "$@"
}
# A test file is the only sure check: a read-only disk still looks writable to root.
can_write() {
  as_app sh -c 'f=$(mktemp "$1/.write-XXXXXX") && rm -f "$f"' sh "$1" 2>/dev/null
}

[ "$(id -u)" = 0 ] || exec "$@"

mkdir -p "$data" "$(dirname "$accounts")" "$(dirname "$career")"
data=$(readlink -f "$data") # The data folder itself may be a link.
accounts_dir=$(readlink -f "$(dirname "$accounts")")
career_dir=$(readlink -f "$(dirname "$career")")
accounts_name=$(basename "$accounts")
career_name=$(basename "$career")

# Asked before anything changes owner: under cap_drop ALL, root needs to keep the files.
if ! as_app true 2>/dev/null; then
  warn "this container may not change user, so it keeps running as root. Allow CHOWN, DAC_OVERRIDE, SETGID and SETUID, or set user: \"10001:10001\" and give it $data."
  exec "$@"
fi

# --- What the lobby and the game write ---
for dir in "$data" "$accounts_dir" "$career_dir"; do
  can_write "$dir" || chown -h "$app_user:$app_user" "$dir" 2>/dev/null || true
done
own_files "$accounts_dir" "$accounts_name"
own_files "$career_dir" "$career_name"
own_files "$data" ingest-token sessions.json studio-draft.json
own_folder "$data/studio-maps" '*.json'
# -----------------------------------------

for dir in "$data" "$accounts_dir" "$career_dir"; do
  if ! can_write "$dir"; then
    warn "user $app_user cannot write to $dir, so this keeps running as root. Give that folder and the game's files in it to user 10001."
    exec "$@"
  fi
done
for file in "$accounts_dir/$accounts_name" "$career_dir/$career_name" "$data/ingest-token" "$data/sessions.json" "$data/studio-draft.json"; do
  if [ -f "$file" ] && ! as_app sh -c '[ -r "$1" ] && : >>"$1"' sh "$file" 2>/dev/null; then
    warn "user $app_user cannot use $file, so this keeps running as root. Give that file to user 10001."
    exec "$@"
  fi
done
exec su-exec "$app_user" "$@"
