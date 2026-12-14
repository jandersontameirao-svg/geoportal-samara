#!/usr/bin/env bash
# Deploy do Geoportal na VPS (atualiza o código e reinicia o processo PM2).
# Rode de dentro da pasta do projeto na VPS:  bash deploy.sh
set -e
cd "$(dirname "$0")"

# Nome do processo PM2 deste site (distinto do app "geoportal" de outro projeto)
APP="${APP:-geoportal-arqueo}"

echo "==> git pull (branch main)"
git pull --ff-only origin main

echo "==> reiniciando PM2 ($APP)"
pm2 restart "$APP" --update-env

echo "==> pronto. Status:"
pm2 describe "$APP" | grep -E "status|script path|exec cwd" || true
