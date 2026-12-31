#!/usr/bin/env bash
set -Eeuo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
# shellcheck source=scripts/release.sh
source "$ROOT/scripts/release.sh"

assert() { [[ $1 == "$2" ]] || { printf 'assertion failed: expected <%s>, got <%s>\n' "$2" "$1" >&2; exit 1; }; }

target=$(git -C "$ROOT" rev-parse HEAD)
(
  git() { [[ $1 == cat-file || $1 == merge-base ]]; }
  validate_sha 0123456789abcdef0123456789abcdef01234567
)

if (validate_sha short 2>/dev/null); then
  printf 'validate_sha accepted a short SHA\n' >&2
  exit 1
fi

mapfile -t migrations < <(migration_files "$target")
assert "${#migrations[@]}" 13
assert "${migrations[0]}" 20260417171052_init
assert "${migrations[12]}" 20261222180000_add_publications
for name in "${migrations[@]}"; do
  checksum=$(migration_sha "$target" "$name")
  [[ $checksum =~ ^[0-9a-f]{64}$ ]]
done

printf 'release script unit checks passed (%s migrations)\n' "${#migrations[@]}"
