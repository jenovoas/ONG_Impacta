#!/usr/bin/env bash
set -Eeuo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
target=$(git -C "$ROOT" rev-parse HEAD)
test_root=$(mktemp -d)
trap 'rm -rf "$test_root"' EXIT
mkdir -p "$test_root/bin" "$test_root/releases" "$test_root/active/infrastructure/fenix" "$test_root/tmp"
export PATH="$test_root/bin:$PATH" TMPDIR="$test_root/tmp"
export TEST_REPO_ROOT="$ROOT" TEST_TARGET="$target" TEST_STATE="$test_root/state"
export TEST_RELEASES="$test_root/releases" TEST_EVENTS="$test_root/events"
export FAKE_CURRENT_FRONT=impacta-frontend:old-front FAKE_CURRENT_BACK=impacta-backend:old-back
export FAKE_INITIAL_FRONT_COMPOSE="$test_root/active/infrastructure/fenix/compose.fenix.yaml"
export FAKE_INITIAL_BACK_COMPOSE="$test_root/active/infrastructure/fenix/compose.fenix.yaml"
mkdir -p "$TEST_STATE"
cp "$ROOT/infrastructure/fenix/compose.fenix.yaml" "$FAKE_INITIAL_FRONT_COMPOSE"
printf '\n# active-only change for plan test\n' >> "$FAKE_INITIAL_FRONT_COMPOSE"
cp "$ROOT/infrastructure/fenix/compose.fenix.yaml" "$test_root/active/backend-compose.yaml"
export FAKE_INITIAL_BACK_COMPOSE="$test_root/active/backend-compose.yaml"

cat > "$test_root/bin/git" <<'STUB'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ ${1:-} == fetch ]]; then exit 0; fi
if [[ ${1:-} == merge-base && ${2:-} == --is-ancestor ]]; then exit 0; fi
exec /usr/bin/git "$@"
STUB

cat > "$test_root/bin/ssh" <<'STUB'
#!/usr/bin/env bash
set -Eeuo pipefail
while [[ ${1:-} == -* ]]; do shift 2; done
[[ ${1:-} == fenix ]] || exit 90
shift
export FAKE_REMOTE=1
exec bash -c "$1"
STUB

cat > "$test_root/bin/sudo" <<'STUB'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ ${1:-} == -n ]]; then shift; else
  if [[ " $* " == *'/opt/impacta'* ]]; then
    echo 'Permission denied: /opt/impacta requires sudo -n' >&2
    exit 13
  fi
fi
if [[ ${FAKE_REMOTE:-0} == 1 ]]; then export FAKE_SUDO=1; fi
[[ ${1:-} == true ]] && exit 0
exec "$@"
STUB

cat > "$test_root/bin/docker" <<'STUB'
#!/usr/bin/env bash
set -Eeuo pipefail
log_event() { printf '%s\n' "$*" >> "$TEST_EVENTS"; }
image_id() { printf 'sha256:%064d\n' 7; }

case ${1:-} in
  build)
    log_event "build:$*"
    exit 0
    ;;
  save)
    log_event "save:$2"
    printf '%s\n' "$2"
    ;;
  load)
    image=$(cat)
    log_event "load:$image"
    printf '%s\n' "$image" >> "$TEST_STATE/loaded"
    printf 'Loaded image: %s\n' "$image"
    ;;
  image)
    [[ ${2:-} == inspect ]] || exit 91
    if [[ ${FAKE_REMOTE:-0} == 1 && ${FAKE_IMAGE_MISMATCH:-0} == 1 && ${5:-} == *impacta-backend:* ]]; then
      printf 'sha256:%064d\n' 8
    else
      image_id
    fi
    ;;
  inspect)
    format=${3:-}
    container=${4:-}
    if [[ $format == *project.config_files* ]]; then
      if [[ $container == impacta-frontend-1 ]]; then printf '%s\n' "$FAKE_INITIAL_FRONT_COMPOSE"; else printf '%s\n' "${FAKE_ACTIVE_COMPOSE:-$FAKE_INITIAL_BACK_COMPOSE}"; fi
    elif [[ $format == *'.Config.Image'* ]]; then
      if [[ $container == impacta-frontend-1 ]]; then printf '%s\n' "$(cat "$TEST_STATE/front" 2>/dev/null || printf '%s' "$FAKE_CURRENT_FRONT")"; else printf '%s\n' "$(cat "$TEST_STATE/back" 2>/dev/null || printf '%s' "$FAKE_CURRENT_BACK")"; fi
    elif [[ $format == *'.State.Health'* ]]; then
      log_event "health:$container"
      printf 'healthy\n'
    else
      exit 92
    fi
    ;;
  exec)
    log_event "exec:$*"
    container=${2:-}
    [[ $container == -i ]] && container=${3:-}
    if [[ $container == impacta-postgres-1 ]]; then
      if [[ -e $TEST_STATE/migrated ]]; then
        /usr/bin/git -C "$TEST_REPO_ROOT" ls-tree -r --name-only "$TEST_TARGET" backend/prisma/migrations |
          while IFS= read -r path; do
            [[ $path == */migration.sql ]] || continue
            name=${path#backend/prisma/migrations/}
            name=${name%/migration.sql}
            checksum=$(/usr/bin/git -C "$TEST_REPO_ROOT" show "$TEST_TARGET:$path" | sha256sum | cut -d' ' -f1)
            printf '%s|%s|true|false\n' "$name" "$checksum"
          done
      elif [[ " $* " == *'pg_dump'* ]]; then
        printf 'fake postgres archive\n'
      elif [[ " $* " == *'pg_restore'* ]]; then
        cat >/dev/null
      fi
    fi
    ;;
  compose)
    [[ ${FAKE_REMOTE:-0} != 1 || ${FAKE_SUDO:-0} == 1 ]] || { echo 'Permission denied: docker compose in /opt/impacta requires sudo -n' >&2; exit 13; }
    args="$*"
    if [[ $args == *' run '* && $args == *'prisma migrate deploy'* ]]; then
      [[ -f "$TEST_STATE/loaded" ]] || { echo 'migrate-before-load' >> "$TEST_EVENTS"; exit 93; }
      mapfile -t loaded < "$TEST_STATE/loaded"
      [[ ${#loaded[@]} -eq 2 ]] || { echo 'migrate-before-both-loads' >> "$TEST_EVENTS"; exit 94; }
      log_event 'migrate'
      : > "$TEST_STATE/migrated"
    elif [[ $args == *' up '* ]]; then
      env_file=''
      compose_file=''
      for ((i=1; i<=$#; i++)); do
        eval "arg=\${$i}"
        next_index=$((i+1))
        if [[ $arg == --env-file ]]; then eval "env_file=\${$next_index}"; fi
        if [[ $arg == -f ]]; then eval "compose_file=\${$next_index}"; fi
      done
      [[ -n $env_file && -n $compose_file && -r $env_file && -r $compose_file ]] || exit 95
      grep -q '^IMPACTA_FRONTEND_IMAGE=' "$env_file"
      grep -q '^IMPACTA_BACKEND_IMAGE=' "$env_file"
      front=$(sed -n 's/^IMPACTA_FRONTEND_IMAGE=//p' "$env_file")
      back=$(sed -n 's/^IMPACTA_BACKEND_IMAGE=//p' "$env_file")
      printf '%s\n' "$front" > "$TEST_STATE/front"
      if [[ " $args " == *' backend '* ]]; then printf '%s\n' "$back" > "$TEST_STATE/back"; fi
      if [[ " $args " == *' frontend '* ]]; then printf '%s\n' "$front" > "$TEST_STATE/front"; fi
      printf '%s\n' "$compose_file" > "$TEST_STATE/compose"
      export FAKE_ACTIVE_COMPOSE="$compose_file"
      log_event "up:$compose_file:$front:$back:$args"
    else
      exit 96
    fi
    ;;
  *)
    echo "unexpected docker invocation: $*" >&2
    exit 97
    ;;
esac
STUB

cat > "$test_root/bin/curl" <<'STUB'
#!/usr/bin/env bash
set -Eeuo pipefail
printf 'curl:%s\n' "$*" >> "$TEST_EVENTS"
printf '200'
STUB

chmod +x "$test_root/bin/"*
cat > "$test_root/release.conf" <<EOF
RELEASE_HOST=fenix
RELEASE_IMAGE_FRONTEND=impacta-frontend
RELEASE_IMAGE_BACKEND=impacta-backend
RELEASE_COMPOSE_PROJECT=impacta
RELEASE_RELEASES_DIR=$TEST_RELEASES
RELEASE_COMPOSE_FILE=compose.fenix.yaml
RELEASE_FRONTEND_SERVICE=frontend
RELEASE_BACKEND_SERVICE=backend
RELEASE_FRONTEND_CONTAINER=impacta-frontend-1
RELEASE_BACKEND_CONTAINER=impacta-backend-1
RELEASE_DB_CONTAINER=impacta-postgres-1
RELEASE_MIGRATIONS_DIR=backend/prisma/migrations
RELEASE_BACKUP_DIR=$test_root/backups
RELEASE_LOG=$test_root/releases.log
RELEASE_PUBLIC_BASE=https://impacta.invalid
RELEASE_PUBLIC_ROUTES=( '/ 200' '/api/health 200' )
EOF
export RELEASE_CONFIG="$test_root/release.conf"

if ("$ROOT/scripts/release.sh" plan short >/dev/null 2>&1); then
  printf 'plan accepted a short SHA\n' >&2
  exit 1
fi
plan_output=$("$ROOT/scripts/release.sh" plan "$target")
[[ $plan_output == *'Compose: CAMBIA respecto del compose activo'* ]]

export FAKE_IMAGE_MISMATCH=1
if "$ROOT/scripts/release.sh" publicar "$target" >/dev/null 2>&1; then
  printf 'publicar accepted an image ID mismatch\n' >&2
  exit 1
fi
if grep -q '^migrate$' "$TEST_EVENTS" || grep -q '^up:' "$TEST_EVENTS"; then
  printf 'mismatch check failed to stop before migrate/up\n' >&2
  exit 1
fi
[[ ! -e $TEST_STATE/migrated ]]
unset FAKE_IMAGE_MISMATCH
: > "$TEST_EVENTS"
if [[ -e $TEST_STATE/loaded ]]; then : > "$TEST_STATE/loaded"; fi

if ! "$ROOT/scripts/release.sh" publicar "$target"; then
  cat "$TEST_EVENTS" >&2 || true
  exit 1
fi
compose_dir="$TEST_RELEASES/$target/infrastructure/fenix"
[[ -f "$compose_dir/compose.fenix.yaml" ]]
cmp -s "$compose_dir/compose.fenix.yaml" "$ROOT/infrastructure/fenix/compose.fenix.yaml"
[[ $(cat "$compose_dir/.env") == $'IMPACTA_FRONTEND_IMAGE=impacta-frontend:'"$target"$'\nIMPACTA_BACKEND_IMAGE=impacta-backend:'"$target" ]]
[[ $(cat "$TEST_STATE/front") == "impacta-frontend:$target" ]]
[[ $(cat "$TEST_STATE/back") == "impacta-backend:$target" ]]
[[ $(cat "$test_root/release.previous") == $'impacta-frontend:old-front\nimpacta-backend:old-back\n'"$FAKE_INITIAL_FRONT_COMPOSE" ]]
grep -q '^build:build -f .*backend/Dockerfile' "$TEST_EVENTS"
load_front=$(grep -n "^load:impacta-frontend:$target$" "$TEST_EVENTS" | cut -d: -f1)
load_back=$(grep -n "^load:impacta-backend:$target$" "$TEST_EVENTS" | cut -d: -f1)
migrate_line=$(grep -n '^migrate$' "$TEST_EVENTS" | cut -d: -f1)
(( load_front < migrate_line && load_back < migrate_line ))
(( $(find "$test_root/tmp" -mindepth 1 -maxdepth 1 | wc -l) == 0 ))
grep -q '/etc/impacta/app.env' "$compose_dir/compose.fenix.yaml"
grep -q '/etc/impacta/postgres.env' "$compose_dir/compose.fenix.yaml"
grep -q '/etc/impacta/payments.env' "$compose_dir/compose.fenix.yaml"
grep -q 'impacta_uploads:/data/uploads' "$compose_dir/compose.fenix.yaml"
grep -q '127.0.0.1:8085:8080' "$compose_dir/compose.fenix.yaml"
grep -q 'no-new-privileges:true' "$compose_dir/compose.fenix.yaml"
grep -q 'cap_drop:' "$compose_dir/compose.fenix.yaml"
grep -q 'read_only: true' "$compose_dir/compose.fenix.yaml"
grep -q 'tmpfs:' "$compose_dir/compose.fenix.yaml"

"$ROOT/scripts/release.sh" volver
[[ $(cat "$TEST_STATE/front") == "$FAKE_CURRENT_FRONT" ]]
[[ $(cat "$TEST_STATE/back") == "$FAKE_CURRENT_BACK" ]]
rollback_env="$test_root/active/infrastructure/fenix/.env"
[[ $(cat "$rollback_env") == $'IMPACTA_FRONTEND_IMAGE='"$FAKE_CURRENT_FRONT"$'\nIMPACTA_BACKEND_IMAGE='"$FAKE_CURRENT_BACK" ]]
if ! grep -q "^up:.*:$FAKE_CURRENT_FRONT:$FAKE_CURRENT_BACK$" "$TEST_EVENTS"; then
  grep -q "^up:.*:$FAKE_CURRENT_FRONT:$FAKE_CURRENT_BACK:" "$TEST_EVENTS" || {
    cat "$TEST_EVENTS" >&2
    printf 'rollback did not persist the prior image tags in compose\n' >&2
    exit 1
  }
fi

# A frontend-only change with the active backend SHA in git and no pending
# Prisma migrations must neither build/load nor restart the backend.
: > "$TEST_EVENTS"
: > "$TEST_STATE/loaded"
: > "$TEST_STATE/migrated"
printf '%s\n' "$FAKE_CURRENT_FRONT" > "$TEST_STATE/front"
printf 'impacta-backend:%s\n' "$target" > "$TEST_STATE/back"
export FAKE_CURRENT_BACK="impacta-backend:$target"
if ! "$ROOT/scripts/release.sh" publicar "$target"; then cat "$TEST_EVENTS" >&2; exit 1; fi
if grep -q '^build:.*backend/Dockerfile' "$TEST_EVENTS" ||
   grep -q '^load:impacta-backend:' "$TEST_EVENTS" ||
   grep -q '^migrate$' "$TEST_EVENTS"; then
  printf 'frontend-only publish built/loaded backend or ran migrations\n' >&2
  exit 1
fi
grep -q '^up:.* frontend$' "$TEST_EVENTS"
if grep -q '^up:.* backend ' "$TEST_EVENTS"; then
  printf 'frontend-only publish restarted backend\n' >&2
  exit 1
fi
[[ $(cat "$TEST_STATE/back") == "$FAKE_CURRENT_BACK" ]]
"$ROOT/scripts/release.sh" volver
[[ $(cat "$TEST_STATE/front") == "$FAKE_CURRENT_FRONT" ]]
[[ $(cat "$TEST_STATE/back") == "$FAKE_CURRENT_BACK" ]] || { printf 'frontend-only rollback changed backend image\n' >&2; exit 1; }
grep -q "^up:.*:$FAKE_CURRENT_FRONT:$FAKE_CURRENT_BACK:.*--no-deps backend frontend$" "$TEST_EVENTS" || {
  cat "$TEST_EVENTS" >&2
  printf 'frontend-only rollback did not restore both saved image tags\n' >&2
  exit 1
}

grep -q '^build:.*backend/Dockerfile' "$TEST_EVENTS" && {
  printf 'frontend-only publish unexpectedly built backend\n' >&2
  exit 1
}

printf 'release end-to-end stub checks passed (sudo boundary, plan diff, image stream/order, migration, frontend-only publish, compose/env persistence, rollback)\n'
