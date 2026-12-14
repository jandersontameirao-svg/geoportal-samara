#!/usr/bin/env bash
# Deploy do Geoportal na VPS (atualiza o código e reinicia o processo PM2).
# Rode de dentro da pasta do projeto na VPS:  bash deploy.sh
set -e
cd "$(dirname "$0")"

echo "==> git pull (branch main)"
git pull --ff-only origin main

echo "==> reiniciando PM2 (geoportal)"
pm2 restart geoportal --update-env

echo "==> pronto. Status:"
pm2 describe geoportal | grep -E "status|script path|exec cwd" || true
