# Geoportal Arqueológico — Mato Grosso do Sul

Mapa interativo dos sítios arqueológicos do Mato Grosso do Sul (levantamento SICG / TAC LT 230kV).
Inspirado visualmente na [Plataforma Capivara / Summa Arqueológica](http://www.plataformacapivara.org/Summa/summa/summa.xhtml).

Site **100% estático** (HTML + CSS + JavaScript puro, sem build). Basta servir a pasta.

---

## 1. Como rodar localmente

Não precisa de Node nem instalar nada. Só um servidor estático simples (por causa do carregamento dos arquivos `data/` e dos *tiles*):

**Python (já vem no Windows via `py`):**
```powershell
py -m http.server 5500
```
Depois abra: http://localhost:5500

**Node (alternativa):**
```powershell
npx serve -l 5500
```

> Abrir o `index.html` com duplo-clique (file://) também funciona, mas usar um servidor local é mais fiel ao ambiente de produção.

---

## 1b. Versão de arquivo único (abrir sem servidor)

`geoportal.html` na raiz é uma versão **autossuficiente** (CSS, dados e JS embutidos). Abre com
**duplo-clique** em qualquer PC — só precisa de internet para o mapa (Esri) e as libs (CDN).
Para regenerá-lo após editar os fontes: `py -X utf8 scripts/build_single.py`.

---

## 2. Estrutura do projeto

```
geoportal-samara/
├── index.html              # Página única (versão modular): tela de abertura + mapa
├── geoportal.html          # VERSÃO DE ARQUIVO ÚNICO (gerada por scripts/build_single.py)
├── css/
│   └── style.css           # Todo o visual (tema escuro, serifa, painéis de vidro)
├── js/
│   └── app.js              # Lógica: mapa, marcadores, clusters, filtros, busca, popup
├── data/
│   ├── sites.js            # OS DADOS -> window.SITES = [ {...}, ... ]  (consumido pelo mapa)
│   └── fonte/
│       └── Sitios_TAC_LT230kV_SICG_Status_Cartografia_14_12.xlsx  # planilha original
├── img/
│   └── fotos/              # fotos dos sítios vão aqui (ver seção 5)
└── .claude/
    └── launch.json         # config pra rodar o preview no Claude Code
```

---

## 3. De onde vêm os dados

Os dados saíram da planilha `data/fonte/*.xlsx` (aba "Sítios", 115 registros) e foram
exportados para `data/sites.js`. Cada sítio é um objeto:

```js
{
  "nome":    "Córrego Barreiro I",          // Nome do Sítio Arqueológico
  "codigo":  "MS-5008008-BA-ST-00008",       // Código SICG ("" quando não atribuído)
  "status":  "Recadastrado",                 // Recadastrado | Pendente | Concluído | Em andamento
  "tipo":    "Céu Aberto",                   // Tipo de sítio
  "cultura": "lito-cerâmico",                // Cultura material
  "zona":    "21K",                          // Zona UTM
  "utm_e":   617000, "utm_n": 7723000,       // UTM E/N (metros)
  "lat":     -20.58150, "lon": -55.04817,    // graus decimais (WGS84)
  "foto":    ""                              // nome do arquivo em img/fotos/ (vazio = sem foto)
}
```

### Regenerar `data/sites.js` a partir do Excel
Quando a Sâmara mandar a planilha atualizada, substitua o `.xlsx` em `data/fonte/` e rode:

```powershell
py -X utf8 scripts/gerar_sites.py
```

(o script está em `scripts/gerar_sites.py` — ver seção 6).

---

## 4. Situação dos dados (IMPORTANTE para quem continuar)

- **115 sítios** no total; **107 têm coordenadas** e aparecem no mapa.
- **8 sítios estão SEM coordenadas** (não plotados): `Aquidauana-01 / MS-AQ-01`, `MS-PA-01`,
  `Córrego Laranjeira 1 (LR1)`, `Maria Coelho`, `MS-CP-47`, `MS -CP -056`, `Pedra de Jatobá`, `MS -CP -057`.
- **Classificação DEFINIDA (Sâmara, 14/12):** são **3 categorias** — **Recadastrado /
  Não identificado / Não acessado**. A simbologia, a legenda e o popup já usam essas 3.
  A planilha enviada em 14/12 ainda traz a coluna **Status** antiga de 4 valores
  (Recadastrado 49, Pendente 54, Concluído 11, Em andamento 1); os 66 sítios que não são
  "Recadastrado" aparecem em **cinza ("Sem categoria")** até a **planilha atualizada** (prometida
  para o dia seguinte) trazer a categoria correta por sítio na coluna `status`.
- Os valores de **Tipo de sítio** e **Cultura material** vêm com grafias inconsistentes na planilha
  (ex.: "Céu Aberto" vs "A céu aberto"). Pode valer padronizar.

---

## 5. Fotos dos sítios

1. Coloque os arquivos de imagem em `img/fotos/` (ex.: `img/fotos/MS-CP-28.jpg`).
   Use nomes **sem espaço nem acento** (ex.: `corrego-barreiro-i.jpg`), por causa do deploy.
2. No `data/sites.js`, preencha o campo `"foto"` do sítio com o nome do arquivo (ex.: `"foto": "corrego-barreiro-i.jpg"`).
3. O popup mostra a foto automaticamente; se o campo estiver vazio ou o arquivo não existir,
   exibe "SEM FOTO CADASTRADA".

> **Já cadastradas (6 fotos enviadas pela Sâmara em 14/12):** Córrego Barreiro I, Córrego do Prosa 1,
> Sítio Lajedo (MS-CP-03), MS-MA-040, Ribas do Rio Pardo-02 e Ribas do Rio Pardo-03.
> O `scripts/gerar_sites.py` **preserva o campo `foto`** ao regerar (casa por código SICG ou nome),
> então atualizar a planilha não apaga as fotos já associadas.

---

## 6. Como as cores por status funcionam

Em `js/app.js`, no topo:

```js
var CATEGORIES = ["Recadastrado", "Não identificado", "Não acessado"];
var STATUS_COLORS = {
  "Recadastrado":     "#6fae5a",  // verde
  "Não identificado": "#c9524b",  // vermelho
  "Não acessado":     "#d9a52f"   // âmbar
};
```

A legenda e os marcadores são gerados a partir disso. Qualquer valor de `status` em
`data/sites.js` fora dessas 3 categorias é agrupado como **"Sem categoria"** (cinza).
Quando a planilha atualizada chegar com a categoria por sítio, basta regerar `data/sites.js`
(`py -X utf8 scripts/gerar_sites.py`) — nada mais precisa mudar no código.

---

## 7. Bibliotecas (via CDN, sem instalação)

- [Leaflet 1.9.4](https://leafletjs.com/) — mapa
- [Leaflet.markercluster 1.5.3](https://github.com/Leaflet/Leaflet.markercluster) — agrupamento de pontos
- Base: **Esri World Imagery** (satélite) + camada de rótulos (gratuitas, sem chave de API)
- Fontes: Google Fonts — *Cormorant Garamond* (títulos) e *Barlow* (interface)

---

## 8. Deploy na VPS

O site é estático. A VPS (sigpa) roda apps Node via **PM2** atrás de um proxy reverso
(nginx). ⚠️ Já existem um app PM2 chamado `geoportal` **e** o subdomínio
`geoportal.sigpa.com.br` que são **de OUTRO projeto** — não mexer neles.
Este site usa um **subdomínio NOVO só dele** (ex.: `arqueologia.sigpa.com.br`) e entra como
processo PM2 separado `geoportal-arqueo`. Serve via `server.js` (zero dependências).

> Troque `SEU-SUBDOMINIO` abaixo pelo subdomínio novo que você criar no DNS.

### Setup em um comando (recomendado)
```bash
DOMAIN=SEU-SUBDOMINIO.sigpa.com.br bash <(curl -fsSL https://raw.githubusercontent.com/jandersontameirao-svg/geoportal-samara/main/scripts/setup_vps.sh)
certbot --nginx -d SEU-SUBDOMINIO.sigpa.com.br
```

### Ou manualmente
```bash
# 1. PORTA LIVRE (confira o que já está em uso):
ss -tlnp | grep -E ':30|:80|:443|:8'    # escolha uma livre (ex.: 3100)

# 2. Clone o código (branch main!):
git clone -b main https://github.com/jandersontameirao-svg/geoportal-samara /var/www/geoportal-arqueo
cd /var/www/geoportal-arqueo

# 3. Suba no PM2 com nome e porta próprios:
PORT=<porta-livre> pm2 start server.js --name geoportal-arqueo
pm2 save

# 4. server block nginx para SEU-SUBDOMINIO.sigpa.com.br -> 127.0.0.1:<porta>
#    (veja o exemplo abaixo), teste e recarregue:
nginx -t && systemctl reload nginx
certbot --nginx -d SEU-SUBDOMINIO.sigpa.com.br
```

Exemplo de server block nginx (`/etc/nginx/sites-available/geoportal-arqueo`, com symlink em `sites-enabled/`):
```nginx
server {
    listen 80;
    server_name SEU-SUBDOMINIO.sigpa.com.br;
    location / {
        proxy_pass http://127.0.0.1:<porta>;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Atualizações (planilha/fotos novas)
```bash
cd /var/www/geoportal-arqueo && bash deploy.sh
```
`deploy.sh` faz `git pull` + `pm2 restart geoportal-arqueo`.

### Alternativa (VPS limpa, sem PM2/nginx)
Servir a pasta direto com Caddy (HTTPS automático): um bloco
`geoportal.sigpa.com.br { root * /var/www/geoportal; file_server }` no `/etc/caddy/Caddyfile`.

> Precisa de saída para a internet na VPS/navegador para os *tiles* do satélite (Esri) e as
> libs via CDN. O contorno de MS (`data/ms_uf.js`) é local e funciona offline.

---

## 9. O que ainda falta

- [x] Classificação definitiva: **3 categorias** (Recadastrado / Não identificado / Não acessado) — simbologia já aplicada
- [ ] Receber a planilha atualizada com a categoria por sítio e regerar `data/sites.js`
- [ ] Coordenadas dos 8 sítios faltantes (Sâmara citou 7; na planilha de 14/12 são 8)
- [x] Fotos dos sítios: 6 cadastradas (14/12); demais sítios provavelmente ficarão sem foto
- [ ] (Opcional) Padronizar grafias de "Tipo de sítio" / "Cultura material"
- [ ] (Opcional) Limite oficial de MS / municípios (IBGE) como camada de contorno
- [ ] Registrar domínio e publicar na VPS
