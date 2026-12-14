#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

for env in server/.env web/.env; do
  if [ ! -f "$env" ]; then
    cp "$env.example" "$env"
    echo "Created $env from $env.example"
  fi
done

if grep -q '^BETTER_AUTH_SECRET=$' server/.env; then
  secret=$(openssl rand -hex 32)
  sed -i.bak "s/^BETTER_AUTH_SECRET=\$/BETTER_AUTH_SECRET=$secret/" server/.env
  rm server/.env.bak
  echo "Generated BETTER_AUTH_SECRET in server/.env"
fi

bun install
bun run db:up
bun run db:migrate
