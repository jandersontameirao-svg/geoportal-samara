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
- **Classificação ainda em definição.** A planilha traz a coluna **Status** com 4 valores
  (Recadastrado 49, Pendente 54, Concluído 11, Em andamento 1). A arqueóloga (Sâmara) havia
  descrito **3 categorias** (Recadastrado / Não identificado / Não acessado). **Confirmar com ela
  qual classificação vale** antes de fechar as cores/legenda.
- Os valores de **Tipo de sítio** e **Cultura material** vêm com grafias inconsistentes na planilha
  (ex.: "Céu Aberto" vs "A céu aberto"). Pode valer padronizar.

---

## 5. Fotos dos sítios

1. Coloque os arquivos de imagem em `img/fotos/` (ex.: `img/fotos/MS-CP-28.jpg`).
2. No `data/sites.js`, preencha o campo `"foto"` do sítio com o nome do arquivo (ex.: `"foto": "MS-CP-28.jpg"`).
3. O popup mostra a foto automaticamente; se o campo estiver vazio ou o arquivo não existir,
   exibe "SEM FOTO CADASTRADA".

---

## 6. Como as cores por status funcionam

Em `js/app.js`, no topo:

```js
var STATUS_COLORS = {
  "Recadastrado": "#6fae5a",
  "Concluído":    "#3f8fd0",
  "Pendente":     "#d9a52f",
  "Em andamento": "#b06fd0"
};
```

A legenda e os marcadores são gerados a partir disso. Para trocar a classificação
(ex.: adotar as 3 categorias da Sâmara), basta mudar o valor de `status` em `data/sites.js`
e ajustar este objeto. Nada mais precisa mudar.

---

## 7. Bibliotecas (via CDN, sem instalação)

- [Leaflet 1.9.4](https://leafletjs.com/) — mapa
- [Leaflet.markercluster 1.5.3](https://github.com/Leaflet/Leaflet.markercluster) — agrupamento de pontos
- Base: **Esri World Imagery** (satélite) + camada de rótulos (gratuitas, sem chave de API)
- Fontes: Google Fonts — *Cormorant Garamond* (títulos) e *Barlow* (interface)

---

## 8. Deploy na VPS

É estático, então qualquer servidor web serve. Exemplos:

**Nginx** — copie a pasta para `/var/www/geoportal` e aponte um `server { root /var/www/geoportal; }`.

**Caddy (mais simples, HTTPS automático):**
```
seu-dominio.com.br {
    root * /var/www/geoportal
    file_server
}
```

**Teste rápido na VPS:** `py -m http.server 80` dentro da pasta (só para validar).

> Precisa de saída para a internet na VPS/navegador do usuário para baixar os *tiles* do satélite
> e as libs via CDN. Para uso 100% offline seria preciso baixar libs e tiles localmente (não feito aqui).

---

## 9. O que ainda falta

- [ ] Confirmar a classificação definitiva (Status da planilha vs 3 categorias da Sâmara)
- [ ] Coordenadas dos 8 sítios faltantes
- [ ] Fotos dos sítios
- [ ] (Opcional) Padronizar grafias de "Tipo de sítio" / "Cultura material"
- [ ] (Opcional) Limite oficial de MS / municípios (IBGE) como camada de contorno
- [ ] Registrar domínio e publicar na VPS
