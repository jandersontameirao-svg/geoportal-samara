# -*- coding: utf-8 -*-
"""
Gera um HTML unico e autossuficiente (geoportal.html) com CSS, dados e JS embutidos.
Abre com duplo-clique em qualquer PC (precisa de internet para mapa/libs via CDN).

Uso (na raiz do projeto):
    py -X utf8 scripts/build_single.py
"""
import os, io, base64

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def ler(p): return io.open(os.path.join(RAIZ, p), encoding="utf-8").read()
def b64(p):
    with open(os.path.join(RAIZ, p), "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")

css   = ler("css/style.css")
msuf  = ler("data/ms_uf.js")
dados = ler("data/sites.js")
appjs = ler("js/app.js")
try:
    ltjs = ler("data/lt_230kv.js")
except Exception:
    ltjs = "window.LT_230KV = null;"
LOGO_NEO = b64("img/logos/neoenergia.png")
LOGO_ARQ = b64("img/logos/grupo-arqueo.png")
LOGO_IPHAN = b64("img/logos/iphan.png")

html = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Geoportal Arqueológico — Mato Grosso do Sul</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=Barlow:wght@300;400;500;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css" />
  <style>
""" + css + """
  </style>
</head>
<body>
  <section id="hero">
    <div class="hero-topo"></div>
    <div class="hero-inner">
      <div class="hero-kicker">Patrimônio Arqueológico</div>
      <h1 class="hero-title">Geoportal<br/><span>Arqueológico</span></h1>
      <div class="hero-rule"></div>
      <p class="hero-sub">Mato Grosso do Sul</p>
      <p class="hero-text">Embarque em uma jornada pelos sítios arqueológicos mapeados no estado. Explore a localização, o status de recadastramento e as informações de cada sítio em um mapa interativo.</p>
      <button id="start-btn" class="hero-btn">Iniciar Jornada</button>
    </div>
    <div class="hero-logos">
      <img class="logo-neo" src=\"""" + LOGO_NEO + """\" alt="Neoenergia" />
      <span class="logo-sep"></span>
      <img class="logo-arq" src=\"""" + LOGO_ARQ + """\" alt="Grupo Arqueo" />
      <span class="logo-sep"></span>
      <span class="logo-iphan-plate"><img class="logo-iphan" src=\"""" + LOGO_IPHAN + """\" alt="IPHAN — Ministério da Cultura" /></span>
    </div>
    <div class="hero-foot">115 sítios cadastrados · Levantamento SICG / TAC LT 230kV</div>
  </section>

  <div id="app" class="hidden">
    <header id="topbar">
      <div class="brand">
        <span class="brand-mark"></span>
        <div class="brand-text"><strong>Geoportal Arqueológico</strong><small>Mato Grosso do Sul</small></div>
      </div>
      <div class="top-actions">
        <div class="search-wrap"><input type="text" id="search" placeholder="Buscar sítio por nome ou código…" autocomplete="off" /></div>
        <button id="filter-toggle" class="pill">Filtrar sítios</button>
        <button id="home-btn" class="pill ghost" title="Voltar à abertura">Início</button>
      </div>
    </header>
    <main id="map"></main>
    <aside id="panel" class="open">
      <button id="panel-close" aria-label="Fechar painel">×</button>
      <h2 class="overlay-title">Explore o mapa<br/>e descubra</h2>
      <div class="panel-block">
        <span class="panel-label">Classificação — clique para filtrar</span>
        <ul id="legend"></ul>
      </div>
      <div class="panel-block">
        <label class="panel-label" for="tipo-filter">Tipo de sítio</label>
        <select id="tipo-filter"><option value="">Todos os tipos</option></select>
      </div>
      <div class="panel-block" id="camadas-block">
        <span class="panel-label">Camadas temáticas — IBGE</span>
        <ul id="layers"></ul>
      </div>
      <div class="panel-block" id="stats"></div>
      <button id="fit-btn" class="pill wide">Enquadrar todos os sítios</button>
      <div class="panel-logos"><img class="logo-neo" src=\"""" + LOGO_NEO + """\" alt="Neoenergia" /><img class="logo-arq" src=\"""" + LOGO_ARQ + """\" alt="Grupo Arqueo" /></div>
      <div class="panel-iphan"><span class="logo-iphan-plate"><img class="logo-iphan" src=\"""" + LOGO_IPHAN + """\" alt="IPHAN — Ministério da Cultura" /></span></div>
      <p class="credit">Base: Esri World Imagery · Dados: SICG / TAC LT 230kV</p>
    </aside>
  </div>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script src="https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"></script>
  <script>
""" + msuf + """
  </script>
  <script>
""" + dados + """
  </script>
  <script>
""" + ltjs + """
  </script>
  <script>
""" + appjs + """
  </script>
</body>
</html>
"""

saida = os.path.join(RAIZ, "geoportal.html")
with io.open(saida, "w", encoding="utf-8") as f:
    f.write(html)
print("Gerado:", saida, "(", len(html), "bytes )")
