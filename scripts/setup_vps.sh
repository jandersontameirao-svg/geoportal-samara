#!/usr/bin/env bash
#
# Setup completo do Geoportal na VPS, em um comando só.
# Faz: clona/atualiza o código, sobe no PM2 numa porta livre, cria o server block
# do nginx para o domínio e recarrega. (HTTPS fica como passo final manual.)
#
# Uso (como root na VPS):
#   curl -fsSL https://raw.githubusercontent.com/jandersontameirao-svg/geoportal-samara/main/scripts/setup_vps.sh | bash
#   (ou baixe e rode: bash setup_vps.sh)
#
# Para usar outro domínio/porta:  DOMAIN=arqueologia.sigpa.com.br bash setup_vps.sh
#
set -euo pipefail

APP="${APP:-geoportal-arqueo}"
DOMAIN="${DOMAIN:-}"
DIR="${DIR:-/var/www/geoportal-arqueo}"
REPO="${REPO:-https://github.com/jandersontameirao-svg/geoportal-samara}"

# O domínio é OBRIGATÓRIO e deve ser um subdomínio NOVO deste projeto.
# NÃO use geoportal.sigpa.com.br — esse é de outro site.
if [ -z "$DOMAIN" ] || [ "$DOMAIN" = "geoportal.sigpa.com.br" ]; then
  echo "!! Informe um subdomínio NOVO (geoportal.sigpa.com.br é de outro site):"
  echo "   DOMAIN=arqueologia.sigpa.com.br bash $0"
  exit 1
fi

echo "== Geoportal Arqueológico — setup VPS =="
echo "   app=$APP  dominio=$DOMAIN  pasta=$DIR"

# 1) O domínio já está em uso em algum server block? Não sobrescrever às cegas.
if grep -rqs --include='*' "server_name[^;]*${DOMAIN}" /etc/nginx/ 2>/dev/null; then
  echo "!! ATENÇÃO: $DOMAIN já aparece num server_name do nginx:"
  grep -rns "${DOMAIN}" /etc/nginx/ 2>/dev/null || true
  echo "   Parando para você verificar. Se for de OUTRO site, rode de novo com outro domínio:"
  echo "   DOMAIN=arqueologia.sigpa.com.br bash $0"
  exit 1
fi

# 2) Escolhe uma porta livre a partir de 3100 (pula as já ocupadas, inclusive a do próprio app).
PORT="${PORT:-3100}"
while ss -tlnH "sport = :$PORT" 2>/dev/null | grep -q .; do PORT=$((PORT + 1)); done
echo "-> porta livre: $PORT"

# 3) Código (clona ou atualiza, sempre branch main).
if [ -d "$DIR/.git" ]; then
  echo "-> atualizando repo em $DIR"
  git -C "$DIR" fetch origin main
  git -C "$DIR" checkout main
  git -C "$DIR" pull --ff-only origin main
else
  echo "-> clonando em $DIR"
  mkdir -p "$DIR"
  git clone -b main "$REPO" "$DIR"
fi

# 4) PM2 (processo próprio, separado de qualquer outro).
cd "$DIR"
if pm2 describe "$APP" >/dev/null 2>&1; then
  PORT="$PORT" pm2 restart "$APP" --update-env
else
  PORT="$PORT" pm2 start server.js --name "$APP"
fi
pm2 save

# 5) nginx: cria o server block (suporta layout sites-available ou conf.d).
read -r -d '' BLOCK <<NGINX || true
server {
    listen 80;
    server_name ${DOMAIN};
    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX

if [ -d /etc/nginx/sites-enabled ]; then
  CONF="/etc/nginx/sites-available/${APP}"
  printf '%s\n' "$BLOCK" > "$CONF"
  ln -sf "$CONF" "/etc/nginx/sites-enabled/${APP}"
else
  CONF="/etc/nginx/conf.d/${APP}.conf"
  printf '%s\n' "$BLOCK" > "$CONF"
fi
echo "-> server block em $CONF"

nginx -t && systemctl reload nginx
echo
echo "== HTTP no ar. Falta só o HTTPS (certificado): =="
echo "   certbot --nginx -d ${DOMAIN}"
echo
echo "Depois acesse:  https://${DOMAIN}"
