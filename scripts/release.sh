#!/usr/bin/env bash
set -Eeuo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
CONFIG=${RELEASE_CONFIG:-"$ROOT/scripts/release-impacta.conf"}
[[ -r $CONFIG ]] || { printf 'ERROR: no se puede leer la configuración: %s\n' "$CONFIG" >&2; exit 2; }
# shellcheck source=/dev/null
source "$CONFIG"

error() { printf 'ERROR: %s\n' "$*" >&2; }
need_commands() {
  local command_name
  for command_name in "$@"; do
    command -v "$command_name" >/dev/null 2>&1 || { error "falta el comando $command_name"; return 2; }
  done
}
remote() { ssh -o BatchMode=yes "$RELEASE_HOST" "$@"; }
remote_shell() { remote "sudo -n bash -s -- $(printf '%q ' "$@")"; }
image_tag() { printf '%s:%s' "$1" "$2"; }
compose_dir_for() { printf '%s/%s/infrastructure/fenix' "$RELEASE_RELEASES_DIR" "$1"; }
compose_path_for() { printf '%s/%s' "$(compose_dir_for "$1")" "$RELEASE_COMPOSE_FILE"; }
commit_for_image() {
  local sha=${1##*:}
  if git cat-file -e "$sha^{commit}" 2>/dev/null; then git rev-parse "$sha^{commit}"; fi
}
fetch_origin_main() { git fetch origin main --quiet; }

validate_sha() {
  [[ ${1:-} =~ ^[0-9a-f]{40}$ ]] || { error 'se requiere un SHA completo de 40 caracteres en minúsculas'; return 2; }
  git cat-file -e "$1^{commit}" 2>/dev/null || { error "SHA no disponible localmente: $1"; return 2; }
  git merge-base --is-ancestor "$1" origin/main || { error "$1 no pertenece a origin/main"; return 2; }
}

migration_files() {
  local ref=$1 path name
  while IFS= read -r path; do
    [[ $path == "$RELEASE_MIGRATIONS_DIR/"*/migration.sql ]] || continue
    name=${path#"$RELEASE_MIGRATIONS_DIR/"}
    name=${name%/migration.sql}
    [[ $name =~ ^[0-9]{14}_[a-z0-9_]+$ ]] && printf '%s\n' "$name"
  done < <(git ls-tree -r --name-only "$ref" "$RELEASE_MIGRATIONS_DIR") | LC_ALL=C sort
}

migration_sha() { git show "$1:$RELEASE_MIGRATIONS_DIR/$2/migration.sql" | sha256sum | cut -d' ' -f1; }

running_images() {
  remote_shell "$RELEASE_FRONTEND_CONTAINER" "$RELEASE_BACKEND_CONTAINER" <<'REMOTE'
set -euo pipefail
docker inspect --format '{{.Config.Image}}' "$1"
docker inspect --format '{{.Config.Image}}' "$2"
REMOTE
}

active_compose_info() {
  remote_shell "$RELEASE_FRONTEND_CONTAINER" "$RELEASE_BACKEND_CONTAINER" <<'REMOTE'
set -euo pipefail
frontend=$1 backend=$2
frontend_files=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$frontend")
backend_files=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$backend")
frontend_path=${frontend_files%%,*}
backend_path=${backend_files%%,*}
[[ -r $frontend_path && -r $backend_path ]]
printf '%s\n' "$frontend_path" "$(sha256sum "$frontend_path" | cut -d' ' -f1)" \
  "$backend_path" "$(sha256sum "$backend_path" | cut -d' ' -f1)"
REMOTE
}

stage_release_compose() {
  local target=$1 path
  path=$(compose_path_for "$target")
  git show "$target:infrastructure/fenix/$RELEASE_COMPOSE_FILE" |
    remote "sudo -n install -D -m 0644 /dev/stdin $(printf '%q' "$path")"
}

show_compose_diff() {
  local target=$1 active_path=$2 active_tmp target_tmp rc=0
  active_tmp=$(mktemp)
  target_tmp=$(mktemp)
  if ! remote "sudo -n cat $(printf '%q' "$active_path")" > "$active_tmp"; then
    rm -f "$active_tmp" "$target_tmp"
    return 1
  fi
  git show "$target:infrastructure/fenix/$RELEASE_COMPOSE_FILE" > "$target_tmp"
  diff -u --label "fenix:$active_path" --label "target:$target/infrastructure/fenix/$RELEASE_COMPOSE_FILE" "$active_tmp" "$target_tmp" || rc=$?
  rm -f "$active_tmp" "$target_tmp"
  (( rc <= 1 ))
}

read_prisma_migrations() {
  remote_shell "$RELEASE_DB_CONTAINER" <<'REMOTE'
set -euo pipefail
container=$1
docker exec "$container" sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -c "SELECT migration_name, checksum, (finished_at IS NOT NULL)::text, (rolled_back_at IS NOT NULL)::text FROM _prisma_migrations ORDER BY migration_name"'
REMOTE
}

check_migrations() {
  local target=$1 registry name checksum finished rolled pending=0
  registry=$(read_prisma_migrations) || { error 'no se pudo leer _prisma_migrations en fenix'; return 1; }
  declare -A applied=()
  while IFS='|' read -r name checksum finished rolled; do
    [[ -n $name ]] || continue
    if [[ $rolled == true ]]; then continue; fi
    if [[ $finished != true ]]; then error "hay una migración Prisma incompleta: $name"; return 1; fi
    applied[$name]=$checksum
  done <<< "$registry"

  while IFS= read -r name; do
    [[ -n $name ]] || continue
    checksum=$(migration_sha "$target" "$name") || return 1
    if [[ -n ${applied[$name]:-} ]]; then
      [[ ${applied[$name]} == "$checksum" ]] || { error "checksum Prisma distinto para migración aplicada: $name"; return 1; }
      unset 'applied[$name]'
    else
      pending=$((pending + 1))
      printf 'Pendiente: %s (%s)\n' "$name" "$checksum"
    fi
  done < <(migration_files "$target")
  if (( ${#applied[@]} > 0 )); then
    local name
    for name in "${!applied[@]}"; do error "la base tiene aplicada una migración ausente del objetivo: $name"; done
    return 1
  fi
  (( pending > 0 )) || printf 'Ninguna; las migraciones aplicadas coinciden con el objetivo.\n'
  MIGRATIONS_PENDING=$pending
}

plan_release() {
  local target=$1 images frontend_sha backend_sha frontend_commit backend_commit compose_info \
    active_front active_front_sha active_back active_back_sha target_compose_sha backend_changed
  need_commands git ssh || return $?
  fetch_origin_main || return 1
  validate_sha "$target" || return $?
  images=$(running_images) || { error 'no se pudieron consultar ambas imágenes activas'; return 1; }
  frontend_sha=${images%%$'\n'*}
  backend_sha=${images#*$'\n'}
  printf 'En fenix:\n  frontend: %s\n  backend:  %s\nObjetivo:  %s\n' "$frontend_sha" "$backend_sha" "$target"
  frontend_commit=$(commit_for_image "$frontend_sha" 2>/dev/null || true)
  backend_commit=$(commit_for_image "$backend_sha" 2>/dev/null || true)
  if [[ -n $frontend_commit ]]; then printf '  frontend SHA: %s\n' "$frontend_commit"; else printf '  frontend SHA: no se pudo resolver localmente\n'; fi
  if [[ -n $backend_commit ]]; then printf '  backend SHA:  %s\n' "$backend_commit"; else printf '  backend SHA: no se pudo resolver localmente\n'; fi
  if [[ -n $frontend_commit ]]; then
    printf '\nCommits desde la imagen frontend al objetivo:\n'
    git log --oneline "$frontend_commit..$target" || true
  else
    printf '\nNo se pudo relacionar la etiqueta frontend con un commit local.\n'
  fi
  compose_info=$(active_compose_info) || { error 'no se pudo leer el compose activo desde las etiquetas de los servicios'; return 1; }
  active_front=$(sed -n '1p' <<< "$compose_info")
  active_front_sha=$(sed -n '2p' <<< "$compose_info")
  active_back=$(sed -n '3p' <<< "$compose_info")
  active_back_sha=$(sed -n '4p' <<< "$compose_info")
  target_compose_sha=$(git show "$target:infrastructure/fenix/$RELEASE_COMPOSE_FILE" | sha256sum | cut -d' ' -f1)
  printf '\nCompose del objetivo: %s (%s)\n' "$(compose_path_for "$target")" "$target_compose_sha"
  printf 'Compose activo frontend: %s (%s)\n' "$active_front" "$active_front_sha"
  printf 'Compose activo backend:  %s (%s)\n' "$active_back" "$active_back_sha"
  if [[ $target_compose_sha == "$active_front_sha" && $target_compose_sha == "$active_back_sha" ]]; then
    printf 'Compose: sin cambios respecto de ambos servicios activos.\n'
  else
    printf 'Compose: CAMBIA respecto del compose activo; la publicación usará el archivo del SHA objetivo.\n'
  fi
  printf '\nDiff compose activo de backend -> objetivo:\n'
  show_compose_diff "$target" "$active_back" || { error 'no se pudo comparar el compose activo con el objetivo'; return 1; }
  check_migrations "$target"
  if [[ -n $backend_commit ]] && (( MIGRATIONS_PENDING == 0 )) &&
     [[ $target_compose_sha == "$active_back_sha" ]] &&
     git diff --quiet "$backend_commit" "$target" -- backend; then
    backend_changed=0
    printf 'Backend: omitido; sin cambios desde %s y sin migraciones nuevas.\n' "$backend_commit"
  else
    backend_changed=1
    printf 'Backend: se recompila (cambios en backend/compose, SHA activo no disponible o migraciones nuevas).\n'
  fi
}

verify_registry_for_target() { check_migrations "$1" >/dev/null; }

backup_database() {
  local path=$1
  remote_shell "$path" "$RELEASE_DB_CONTAINER" <<'REMOTE'
set -euo pipefail
path=$1 container=$2
sudo -n install -d -m 0700 "$(dirname "$path")"
tmp="$path.tmp.$$"
trap 'sudo -n rm -f "$tmp"' EXIT
docker exec "$container" sh -c 'exec pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' | sudo -n tee "$tmp" >/dev/null
sudo -n chmod 0600 "$tmp"
sudo -n cat "$tmp" | docker exec -i "$container" sh -c 'pg_restore -l >/dev/null; rc=$?; cat >/dev/null; exit $rc'
sudo -n mv "$tmp" "$path"
REMOTE
}

build_images() {
  (
    set -Eeuo pipefail
    local target=$1 include_backend=${2:-1} stage epoch frontend backend
    need_commands docker git tar || return $?
    stage=$(mktemp -d)
    trap 'rm -rf "$stage"' EXIT
    epoch=$(git show -s --format=%ct "$target")
    git archive "$target" | tar -x -C "$stage"
    frontend=$(image_tag "$RELEASE_IMAGE_FRONTEND" "$target")
    backend=$(image_tag "$RELEASE_IMAGE_BACKEND" "$target")
    docker build -f "$stage/infrastructure/fenix/Dockerfile.frontend" --label "org.opencontainers.image.revision=$target" -t "$frontend" "$stage"
    if (( include_backend )); then
      docker build -f "$stage/backend/Dockerfile" --label "org.opencontainers.image.revision=$target" --build-arg "SOURCE_DATE_EPOCH=$epoch" -t "$backend" "$stage/backend"
    fi
  )
}

transfer_image() {
  local image=$1 local_id remote_id
  local_id=$(docker image inspect --format '{{.Id}}' "$image") || return 1
  docker save "$image" | gzip -1 | remote "gunzip | docker load >/dev/null" || return 1
  remote_id=$(remote "docker image inspect --format '{{.Id}}' $(printf '%q' "$image")") || return 1
  [[ $local_id == "$remote_id" ]] || { error "imagen $image llegó con ID distinto"; return 1; }
  printf 'Imagen verificada: %s %s\n' "$image" "$local_id"
}

remote_compose_images() {
  local compose_dir=$1 frontend=$2 backend=$3 service=${4:-both}
  remote_shell "$compose_dir" "$RELEASE_COMPOSE_FILE" "$RELEASE_COMPOSE_PROJECT" "$RELEASE_FRONTEND_SERVICE" "$RELEASE_BACKEND_SERVICE" "$frontend" "$backend" "$service" <<'REMOTE'
set -euo pipefail
dir=$1 file=$2 project=$3 front_service=$4 back_service=$5 front_image=$6 back_image=$7 service=$8
cd "$dir"
env_file="$dir/.env"
sudo -n install -d -m 0755 "$dir"
sudo -n sh -c 'umask 022; printf "IMPACTA_FRONTEND_IMAGE=%s\nIMPACTA_BACKEND_IMAGE=%s\n" "$2" "$3" > "$1.tmp"; mv "$1.tmp" "$1"' sh "$env_file" "$front_image" "$back_image"
if [[ $service == frontend ]]; then
  docker compose -p "$project" --env-file "$env_file" -f "$file" up -d --no-deps "$front_service"
else
  docker compose -p "$project" --env-file "$env_file" -f "$file" up -d --no-deps "$back_service" "$front_service"
fi
REMOTE
}

wait_healthy() {
  local container=$1 status attempt
  for ((attempt=0; attempt<24; attempt++)); do
    status=$(remote "docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' $(printf '%q' "$container")" 2>/dev/null || true)
    [[ $status == healthy ]] && return 0
    if [[ $status == unhealthy || $status == no-healthcheck ]]; then error "$container reportó $status"; return 1; fi
    sleep 5
  done
  error "$container no quedó sano en 120 segundos (estado: ${status:-desconocido})"
  return 1
}

check_public_routes() {
  local entry path expected code url
  for entry in "${RELEASE_PUBLIC_ROUTES[@]}"; do
    read -r path expected <<< "$entry"
    url="${RELEASE_PUBLIC_BASE%/}$path"
    code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$url" || true)
    [[ $code == "$expected" ]] || { error "ruta $path: esperado $expected, recibido ${code:-sin respuesta}"; return 1; }
  done
}

record_release() {
  remote_shell "$RELEASE_LOG" "$@" <<'REMOTE'
set -euo pipefail
log=$1; shift
event=$1; shift
log_dir=$(dirname "$log")
sudo -n install -d -m 0750 "$log_dir"
if [[ $event == attempt ]]; then
  previous="$log_dir/release.previous"
  tmp="$previous.tmp.$$"
  trap 'sudo -n rm -f "$tmp"' EXIT
  printf '%s\n%s\n%s\n' "$2" "$3" "$6" | sudo -n tee "$tmp" >/dev/null
  sudo -n chmod 0600 "$tmp"
  sudo -n mv "$tmp" "$previous"
  trap - EXIT
fi
{ printf '%s\t%s' "$event" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"; printf '\t%s' "$@"; printf '\n'; } | sudo -n tee -a "$log" >/dev/null
REMOTE
}

publish_release() {
  local target=$1 images previous_frontend previous_backend previous_compose previous_compose_sha active_info frontend backend pending backup compose_dir backend_changed backend_commit activation_failed
  need_commands git ssh docker gzip curl sha256sum || return $?
  fetch_origin_main || return 1
  validate_sha "$target" || return $?
  verify_registry_for_target "$target" || return 1
  pending=$MIGRATIONS_PENDING
  images=$(running_images) || return 1
  previous_frontend=${images%%$'\n'*}
  previous_backend=${images#*$'\n'}
  active_info=$(active_compose_info) || { error 'no se pudo guardar la referencia al compose activo para rollback'; return 1; }
  previous_compose=$(sed -n '3p' <<< "$active_info")
  previous_compose_sha=$(sed -n '4p' <<< "$active_info")
  printf 'Compose activo backend: %s (%s)\n' "$previous_compose" "$previous_compose_sha"

  backend_changed=1
  backend_commit=$(commit_for_image "$previous_backend" 2>/dev/null || true)
  local target_compose_sha
  target_compose_sha=$(git show "$target:infrastructure/fenix/$RELEASE_COMPOSE_FILE" | sha256sum | cut -d' ' -f1)
  if [[ -n $backend_commit ]] && (( pending == 0 )) && [[ $target_compose_sha == "$previous_compose_sha" ]] &&
     git diff --quiet "$backend_commit" "$target" -- backend; then
    backend_changed=0
  fi

  build_images "$target" "$backend_changed" || return 1
  frontend=$(image_tag "$RELEASE_IMAGE_FRONTEND" "$target")
  backend=$previous_backend
  if (( backend_changed )); then backend=$(image_tag "$RELEASE_IMAGE_BACKEND" "$target"); fi
  transfer_image "$frontend" || return 1
  if (( backend_changed )); then transfer_image "$backend" || return 1; fi
  stage_release_compose "$target" || { error 'no se pudo instalar en fenix el compose del SHA objetivo'; return 1; }
  compose_dir=$(compose_dir_for "$target")

  if (( pending > 0 )); then
    backup="$RELEASE_BACKUP_DIR/impacta-$(date -u +%Y%m%dT%H%M%SZ).dump"
    backup_database "$backup" || { error 'respaldo ausente o inválido; no se migró ni se cambiaron imágenes'; return 1; }
    remote_shell "$compose_dir" "$RELEASE_COMPOSE_FILE" "$RELEASE_COMPOSE_PROJECT" "$RELEASE_BACKEND_SERVICE" "$backend" <<'REMOTE'
set -euo pipefail
dir=$1 file=$2 project=$3 service=$4 image=$5
cd "$dir"
IMPACTA_BACKEND_IMAGE="$image" docker compose -p "$project" -f "$file" run --rm --no-deps "$service" ./node_modules/.bin/prisma migrate deploy
REMOTE
    verify_registry_for_target "$target" || { error 'Prisma terminó, pero el registro no coincide con el objetivo; no se cambiaron imágenes'; return 1; }
  fi

  record_release attempt "$target" "$previous_frontend" "$previous_backend" "$frontend" "$backend" "$previous_compose"
  local compose_service=both
  if (( ! backend_changed )); then compose_service=frontend; fi
  activation_failed=0
  remote_compose_images "$compose_dir" "$frontend" "$backend" "$compose_service" || activation_failed=1
  if (( backend_changed )) && ! wait_healthy "$RELEASE_BACKEND_CONTAINER"; then activation_failed=1; fi
  if (( activation_failed == 0 )); then
    wait_healthy "$RELEASE_FRONTEND_CONTAINER" || activation_failed=1
  fi
  if (( activation_failed == 0 )); then check_public_routes || activation_failed=1; fi
  if (( activation_failed )); then
    if (( pending > 0 )); then
      error 'migraciones Prisma ya aplicadas; no se revierten automáticamente. Usa scripts/release.sh volver para restaurar solo las imágenes.'
      return 1
    fi
    remote_compose_images "$(dirname "$previous_compose")" "$previous_frontend" "$previous_backend" || true
    wait_healthy "$RELEASE_BACKEND_CONTAINER" || true
    wait_healthy "$RELEASE_FRONTEND_CONTAINER" || true
    error 'verificación fallida; se intentó restaurar ambas imágenes anteriores'
    return 1
  fi

  record_release release "$target" "$previous_frontend" "$previous_backend" "$frontend" "$backend" "$previous_compose"
  printf 'Publicación correcta: %s (frontend %s, backend %s)\n' "$target" "$frontend" "$backend"
}

rollback_release() {
  local values previous_frontend previous_backend previous_compose
  need_commands ssh || return $?
  values=$(remote_shell "$RELEASE_LOG" <<'REMOTE'
set -euo pipefail
previous="$(dirname "$1")/release.previous"
sudo -n test -r "$previous"
sudo -n cat "$previous"
REMOTE
) || { error 'no hay una publicación completa registrada para volver'; return 1; }
  previous_frontend=${values%%$'\n'*}
  values=${values#*$'\n'}
  previous_backend=${values%%$'\n'*}
  previous_compose=${values#*$'\n'}
  printf 'Volviendo a frontend %s y backend %s. No se revierten migraciones Prisma.\n' "$previous_frontend" "$previous_backend"
  remote_compose_images "$(dirname "$previous_compose")" "$previous_frontend" "$previous_backend" || return 1
  wait_healthy "$RELEASE_BACKEND_CONTAINER" && wait_healthy "$RELEASE_FRONTEND_CONTAINER"
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  case ${1:-} in
    plan) [[ $# == 2 ]] || { error 'uso: scripts/release.sh plan <sha>'; exit 2; }; plan_release "$2" ;;
    publicar) [[ $# == 2 ]] || { error 'uso: scripts/release.sh publicar <sha>'; exit 2; }; publish_release "$2" ;;
    volver) [[ $# == 1 ]] || { error 'uso: scripts/release.sh volver'; exit 2; }; rollback_release ;;
    *) error 'uso: scripts/release.sh plan <sha> | publicar <sha> | volver'; exit 2 ;;
  esac
fi
