#!/bin/sh
set -eu
cd "$(git rev-parse --show-toplevel)"
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
  echo 'Use a full clone to review history.' >&2
  exit 1
fi
commit=$(git rev-parse --verify "${1:-HEAD}^{commit}")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/source"
git archive --format=tar -o "$work/source.tar" "$commit"
tar -xf "$work/source.tar" -C "$work/source"
gitleaks git --redact --log-opts="--all $commit" .
gitleaks dir --redact "$work/source"
(cd "$work/source" && node --test)
printf 'Reviewed commit %s\n' "$commit"
