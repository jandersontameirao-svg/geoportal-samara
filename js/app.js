(function () {
  "use strict";

  var SITES = (window.SITES || []);

  /* Classificação oficial (Sâmara): 3 categorias. */
  var CATEGORIES = ["Recadastrado", "Não identificado", "Não acessado"];
  var STATUS_COLORS = {
    "Recadastrado": "#6fae5a",     // verde — sítio recadastrado em campo
    "Não identificado": "#c9524b", // vermelho — não localizado/identificado
    "Não acessado": "#d9a52f"      // âmbar — não foi possível acessar
  };
  var SEM_CAT = "Sem categoria";
  var DEFAULT_COLOR = "#9aa7a0";   // cinza — status antigo ainda não reclassificado
  function colorFor(s) { return STATUS_COLORS[s] || DEFAULT_COLOR; }

  /* Camadas temáticas WMS (IBGE) — pedido IPHAN: hidrografia, geomorfologia, pedologia */
  var WMS_BASE = "https://geoservicos.ibge.gov.br/geoserver/ows";
  var THEMES = [
    { key: "hidro",   label: "Hidrografia",   layer: "CCAR:BC250_2025_hid_trecho_drenagem_l" },
    { key: "geomorf", label: "Geomorfologia", layer: "CREN:Geomorfologia_area_Brasil" },
    { key: "pedo",    label: "Pedologia",     layer: "CREN:Pedologia_area_Brasil" }
  ];
  var themeLayers = {};
  // Agrupa qualquer status fora das 3 categorias em "Sem categoria"
  function bucketOf(s) { return STATUS_COLORS[s] ? s : SEM_CAT; }

  /* Normalização de tipologia — consolida grafias duplicadas no filtro,
     preservando o dado bruto em cada sítio. */
  function canonTipo(t) {
    var s = String(t == null ? "" : t).trim().replace(/\s+/g, " ");
    if (!s) return "";
    var low = s.toLowerCase();
    if (/céu\s+aberto/.test(low) || /ceu\s+aberto/.test(low)) return "Céu aberto";
    if (/^aterro\s*\(cap[aã]o-de-mato\)/.test(low)) return "Aterro (capão-de-mato)";
    return s;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------- Abertura ---------- */
  var hero = document.getElementById("hero");
  var app = document.getElementById("app");
  var mapReady = false;

  document.getElementById("start-btn").addEventListener("click", function () {
    hero.classList.add("hidden");
    app.classList.remove("hidden");
    if (!mapReady) { initMap(); mapReady = true; }
    else { setTimeout(function () { map.invalidateSize(); fitAll(); }, 60); }
  });
  document.getElementById("home-btn").addEventListener("click", function () {
    app.classList.add("hidden");
    hero.classList.remove("hidden");
  });

  /* ---------- Mapa ---------- */
  var map, cluster, allMarkers = [];
  var hiddenCat = {}, tipoFilter = "", searchText = "";
  var bases = {}, baseSat = {}, currentBase = "sat";
  var ltLayer = null;

  var ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";

  function initMap() {
    map = L.map("map", { zoomControl: true, attributionControl: true }).setView([-20.5, -54.8], 6);

    // Bases alternáveis (satélite / terreno / ruas) — mesmo provedor (Esri)
    baseSat.img = L.tileLayer(ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: "Imagens &copy; Esri" });
    baseSat.lbl = L.tileLayer(ESRI + "Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, opacity: 0.9 });
    bases.sat  = L.layerGroup([baseSat.img, baseSat.lbl]);
    bases.topo = L.tileLayer(ESRI + "World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: "&copy; Esri, USGS, NOAA" });
    bases.ruas = L.tileLayer(ESRI + "World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: "&copy; Esri, HERE, Garmin" });
    bases[currentBase].addTo(map);

    // Contorno oficial de Mato Grosso do Sul (IBGE)
    if (window.MS_UF) {
      L.geoJSON(window.MS_UF, {
        interactive: false,
        style: { color: "#f4efe6", weight: 1.6, opacity: 0.85, fill: false, dashArray: "5 5" }
      }).addTo(map);
    }

    buildLT(); // traçado da LT 230 kV, se o arquivo estiver presente

    cluster = L.markerClusterGroup({
      maxClusterRadius: 48,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: function (c) {
        return L.divIcon({
          html: "<div>" + c.getChildCount() + "</div>",
          className: "marker-cluster-custom",
          iconSize: L.point(40, 40)
        });
      }
    });
    map.addLayer(cluster);

    SITES.forEach(function (s) {
      if (s.lat == null || s.lon == null) return;
      var cor = colorFor(s.status);
      var icon = L.divIcon({
        className: "site-marker",
        html: '<span class="halo" style="background:' + cor + '"></span>' +
              '<span class="ring" style="background:' + cor + '"></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
      var m = L.marker([s.lat, s.lon], { icon: icon, keyboard: true, title: s.nome || "" });
      m.bindPopup(popupHtml(s), { maxWidth: 300, minWidth: 268 });
      m.site = s;
      allMarkers.push(m);
    });

    buildBaseSwitch();
    buildLegend();
    buildTipoFilter();
    buildSemCoord();
    buildThemes();
    buildTools();
    applyFilters();
    setTimeout(fitAll, 80);
  }

  function setBase(k) {
    if (k === currentBase || !bases[k]) return;
    map.removeLayer(bases[currentBase]);
    bases[k].addTo(map);
    // mantém a base no fundo
    if (k === "sat") { baseSat.lbl.bringToBack(); baseSat.img.bringToBack(); }
    else bases[k].bringToBack();
    currentBase = k;
  }

  function buildBaseSwitch() {
    var host = document.getElementById("camadas-block");
    if (!host) return;
    var block = document.createElement("div");
    block.className = "panel-block";
    block.innerHTML = '<span class="panel-label">Base do mapa</span>' +
      '<div class="base-switch" role="radiogroup" aria-label="Base do mapa">' +
      '<button type="button" class="base-opt is-on" data-b="sat" role="radio" aria-checked="true">Satélite</button>' +
      '<button type="button" class="base-opt" data-b="topo" role="radio" aria-checked="false">Terreno</button>' +
      '<button type="button" class="base-opt" data-b="ruas" role="radio" aria-checked="false">Ruas</button>' +
      '</div>';
    block.querySelectorAll(".base-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        setBase(b.getAttribute("data-b"));
        block.querySelectorAll(".base-opt").forEach(function (o) {
          var on = o === b;
          o.classList.toggle("is-on", on);
          o.setAttribute("aria-checked", on ? "true" : "false");
        });
      });
    });
    host.parentNode.insertBefore(block, host);
  }

  /* ---------- Traçado da LT 230 kV (opcional) ----------
     Para ativar, crie data/lt_230kv.js com:
        window.LT_230KV = { "type":"FeatureCollection", ... }  // LineString/MultiLineString
     O mapa passa a exibir o traçado, um botão de camada e a distância de cada sítio à LT. */
  function ltGeometries() {
    var g = window.LT_230KV;
    if (!g) return [];
    var feats = g.type === "FeatureCollection" ? g.features
      : g.type === "Feature" ? [g] : [{ geometry: g }];
    var lines = [];
    feats.forEach(function (f) {
      var geom = f.geometry || f;
      if (!geom) return;
      if (geom.type === "LineString") lines.push(geom.coordinates);
      else if (geom.type === "MultiLineString") geom.coordinates.forEach(function (c) { lines.push(c); });
    });
    return lines;
  }

  function buildLT() {
    var lines = ltGeometries();
    if (!lines.length) return;
    ltLayer = L.geoJSON(window.LT_230KV, {
      style: { color: "#e9b949", weight: 3, opacity: 0.95, dashArray: "1 6", lineCap: "round" }
    });
  }

  // distância (km) de um ponto ao traçado da LT; null se não houver traçado
  function distToLT(lat, lon) {
    var lines = ltGeometries();
    if (!lines.length) return null;
    var lat0 = lat * Math.PI / 180, kx = Math.cos(lat0) * 111.320, ky = 110.574;
    var px = lon * kx, py = lat * ky, best = Infinity;
    lines.forEach(function (coords) {
      for (var i = 1; i < coords.length; i++) {
        var ax = coords[i - 1][0] * kx, ay = coords[i - 1][1] * ky;
        var bx = coords[i][0] * kx, by = coords[i][1] * ky;
        var d = segDist(px, py, ax, ay, bx, by);
        if (d < best) best = d;
      }
    });
    return best === Infinity ? null : best;
  }
  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    var t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    var cx = ax + t * dx, cy = ay + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  function buildThemes() {
    var ul = document.getElementById("layers");
    if (!ul) return;

    // Toggle do traçado da LT (só aparece se houver arquivo)
    if (ltLayer) {
      var liLT = document.createElement("li");
      liLT.className = "lt-row";
      liLT.innerHTML = '<label><input type="checkbox" id="lt-toggle" checked /> ' +
        '<span class="lt-swatch"></span> LT 230 kV — traçado</label>';
      liLT.querySelector("input").addEventListener("change", function (e) {
        if (e.target.checked) ltLayer.addTo(map); else map.removeLayer(ltLayer);
      });
      ul.appendChild(liLT);
      ltLayer.addTo(map);
    }

    THEMES.forEach(function (t) {
      themeLayers[t.key] = L.tileLayer.wms(WMS_BASE, {
        layers: t.layer, format: "image/png", transparent: true, version: "1.1.1",
        opacity: 0.6, zIndex: 300, attribution: "Camadas: IBGE"
      });
      var legend = WMS_BASE + "?service=WMS&version=1.1.1&request=GetLegendGraphic" +
        "&format=image/png&layer=" + encodeURIComponent(t.layer);
      var li = document.createElement("li");
      li.innerHTML =
        '<label><input type="checkbox" data-k="' + t.key + '" /> ' + esc(t.label) + "</label>" +
        '<a class="leg" href="' + legend + '" target="_blank" rel="noopener" title="Abrir a legenda em nova aba">legenda</a>' +
        '<div class="leg-img hidden"><img loading="lazy" alt="Legenda ' + esc(t.label) + '" src="' + legend + '" /></div>';
      var legBox = li.querySelector(".leg-img");
      li.querySelector("input").addEventListener("change", function (e) {
        if (e.target.checked) { themeLayers[t.key].addTo(map); legBox.classList.remove("hidden"); }
        else { map.removeLayer(themeLayers[t.key]); legBox.classList.add("hidden"); }
      });
      ul.appendChild(li);
    });
  }

  function buildSemCoord() {
    var sem = SITES.filter(function (s) { return s.lat == null || s.lon == null; });
    var block = document.getElementById("semcoord-block");
    if (!block) return;
    if (!sem.length) { block.classList.add("hidden"); return; }
    block.classList.remove("hidden");
    document.getElementById("semcoord-n").textContent = sem.length;
    var ul = document.getElementById("semcoord-list"); ul.innerHTML = "";
    sem.forEach(function (s) {
      var li = document.createElement("li");
      li.textContent = s.nome || "Sem nome";
      ul.appendChild(li);
    });
  }

  function popupHtml(s) {
    var cat = bucketOf(s.status);
    var color = colorFor(s.status);
    var photo = s.foto
      ? '<img class="photo" src="img/fotos/' + esc(s.foto) + '" alt="Foto do sítio" ' +
        'onerror="this.outerHTML=\'<div class=&quot;no-photo&quot;>SEM FOTO CADASTRADA</div>\'" />'
      : '<div class="no-photo">SEM FOTO CADASTRADA</div>';
    function row(k, v) {
      if (!v) return "";
      return '<div class="row"><span class="k">' + k + '</span><span class="v">' + esc(v) + "</span></div>";
    }
    var dkm = (s.lat != null && s.lon != null) ? distToLT(s.lat, s.lon) : null;
    var distRow = (dkm != null)
      ? '<div class="row"><span class="k">Distância à LT</span><span class="v">' +
        dkm.toFixed(dkm < 10 ? 2 : 1).replace(".", ",") + " km</span></div>" : "";

    var coords = "";
    if (s.lat != null && s.lon != null) {
      var ll = Number(s.lat).toFixed(5) + ", " + Number(s.lon).toFixed(5);
      var utm = (s.zona && s.utm_e != null && s.utm_n != null)
        ? "UTM " + esc(s.zona) + " · " + s.utm_e + " E / " + s.utm_n + " N" : "";
      coords =
        '<div class="site-coords">' +
          '<div class="cc-ll">' + ll + "</div>" +
          (utm ? '<div class="cc-utm">' + utm + "</div>" : "") +
          '<div class="cc-actions">' +
            '<button type="button" class="cc-btn" data-copy="' + ll + '" title="Copiar coordenadas">Copiar</button>' +
            '<a class="cc-btn" target="_blank" rel="noopener" ' +
              'href="https://www.google.com/maps?q=' + s.lat + "," + s.lon + '">Google Maps</a>' +
          "</div>" +
        "</div>";
    }
    return (
      '<div class="site-pop">' + photo +
      '<div class="accent" style="background:' + color + '"></div>' +
      "<h3>" + esc(s.nome || "Sem nome") + "</h3>" +
      '<div class="body">' +
      '<div class="row"><span class="k">Classificação</span><span class="v">' +
        '<span class="badge" style="background:' + color + '">' + esc(cat) + "</span></span></div>" +
      row("Tipologia", s.tipo) +
      row("Cultura material", s.cultura) +
      row("Código SICG", s.codigo || "Não atribuído") +
      distRow +
      "</div>" + coords + "</div>"
    );
  }

  // copiar coordenadas (delegação — popups são recriados pelo Leaflet)
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".cc-btn[data-copy]") : null;
    if (!b) return;
    var txt = b.getAttribute("data-copy");
    var done = function () { b.classList.add("ok"); b.textContent = "Copiado"; setTimeout(function () { b.classList.remove("ok"); b.textContent = "Copiar"; }, 1400); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, done);
    else { try { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); done(); } catch (_) {} }
  });

  // conjunto de sítios que passam nos filtros atuais (coord opcional) — usado no export
  function matchFilters(s) {
    if (hiddenCat[bucketOf(s.status)]) return false;
    if (tipoFilter && canonTipo(s.tipo) !== tipoFilter) return false;
    var q = searchText.trim().toLowerCase();
    if (q && String(s.nome).toLowerCase().indexOf(q) < 0 &&
             String(s.codigo).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }

  function applyFilters() {
    cluster.clearLayers();
    var shown = 0;
    allMarkers.forEach(function (m) {
      if (!matchFilters(m.site)) return;
      cluster.addLayer(m); shown++;
    });
    renderStats(shown);
  }

  function buildLegend() {
    var counts = {};
    SITES.forEach(function (s) {
      var b = bucketOf(s.status); counts[b] = (counts[b] || 0) + 1;
    });
    var order = CATEGORIES.slice();
    if (counts[SEM_CAT]) order.push(SEM_CAT);
    var ul = document.getElementById("legend"); ul.innerHTML = "";
    order.forEach(function (cat) {
      if (!counts[cat]) return;
      var li = document.createElement("li");
      li.setAttribute("tabindex", "0");
      li.setAttribute("role", "button");
      li.setAttribute("aria-pressed", "false");
      li.setAttribute("aria-label", "Mostrar ou ocultar " + cat);
      var cor = cat === SEM_CAT ? DEFAULT_COLOR : colorFor(cat);
      li.innerHTML = '<span class="dot" style="background:' + cor + '"></span>' +
        "<span>" + esc(cat) + '</span><span class="count">' + counts[cat] + "</span>";
      var toggle = function () {
        hiddenCat[cat] = !hiddenCat[cat];
        li.classList.toggle("off", !!hiddenCat[cat]);
        li.setAttribute("aria-pressed", hiddenCat[cat] ? "true" : "false");
        applyFilters();
      };
      li.addEventListener("click", toggle);
      li.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
      });
      ul.appendChild(li);
    });
  }

  function buildTipoFilter() {
    var tipos = {};
    SITES.forEach(function (s) { var c = canonTipo(s.tipo); if (c) tipos[c] = true; });
    var sel = document.getElementById("tipo-filter");
    Object.keys(tipos).sort(function (a, b) { return a.localeCompare(b, "pt"); }).forEach(function (t) {
      var o = document.createElement("option"); o.value = t; o.textContent = t; sel.appendChild(o);
    });
    sel.addEventListener("change", function () { tipoFilter = sel.value; applyFilters(); });
  }

  function renderStats(shown) {
    var semCoord = SITES.length - allMarkers.length;
    document.getElementById("stats").innerHTML =
      "Total de sítios: <b>" + SITES.length + "</b><br/>" +
      "Georreferenciados: <b>" + allMarkers.length + "</b><br/>" +
      "Exibidos no mapa: <b>" + shown + "</b>" +
      (semCoord ? "<br/>Sem coordenadas: <b>" + semCoord + "</b>" : "");
  }

  function fitAll() {
    var layers = cluster.getLayers();
    if (layers.length) map.fitBounds(L.featureGroup(layers).getBounds().pad(0.08));
  }

  /* ---------- Exportar / Imprimir ---------- */
  function filteredSites() {
    return SITES.filter(matchFilters);
  }

  function buildTools() {
    var fit = document.getElementById("fit-btn");
    if (!fit) return;
    var box = document.createElement("div");
    box.className = "panel-block tools-block";
    box.innerHTML = '<span class="panel-label">Exportar sítios filtrados</span>' +
      '<div class="tool-row">' +
      '<button type="button" id="csv-btn" class="pill ghost small">Baixar CSV</button>' +
      '<button type="button" id="print-btn" class="pill ghost small">Imprimir / PDF</button>' +
      "</div>";
    fit.parentNode.insertBefore(box, fit);
    document.getElementById("csv-btn").addEventListener("click", exportCSV);
    document.getElementById("print-btn").addEventListener("click", printSites);
  }

  var CSV_COLS = [
    ["nome", "Nome do sítio"], ["codigo", "Código SICG"], ["status", "Status"],
    ["_cat", "Classificação"], ["tipo", "Tipo de sítio"], ["cultura", "Cultura material"],
    ["zona", "Zona UTM"], ["utm_e", "UTM E (m)"], ["utm_n", "UTM N (m)"],
    ["lat", "Latitude"], ["lon", "Longitude"], ["_dist", "Distância à LT (km)"]
  ];
  function cellValue(s, key) {
    if (key === "_cat") return bucketOf(s.status);
    if (key === "_dist") { var d = (s.lat != null && s.lon != null) ? distToLT(s.lat, s.lon) : null; return d == null ? "" : d.toFixed(3); }
    var v = s[key];
    return v == null ? "" : v;
  }
  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "_" + p(d.getHours()) + p(d.getMinutes());
  }
  function exportCSV() {
    var rows = filteredSites();
    var hasLT = ltGeometries().length > 0;
    var cols = CSV_COLS.filter(function (c) { return hasLT || c[0] !== "_dist"; });
    var out = [cols.map(function (c) { return c[1]; }).join(";")];
    rows.forEach(function (s) {
      out.push(cols.map(function (c) {
        var v = String(cellValue(s, c[0]));
        return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(";"));
    });
    var blob = new Blob(["﻿" + out.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "geoportal_sitios_" + stamp() + ".csv";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function printSites() {
    var rows = filteredSites();
    var hasLT = ltGeometries().length > 0;
    var area = document.getElementById("print-area") || (function () {
      var d = document.createElement("div"); d.id = "print-area"; document.body.appendChild(d); return d;
    })();
    var th = "<tr><th>#</th><th>Nome do sítio</th><th>Código SICG</th><th>Status</th><th>Tipo</th><th>Coordenadas</th>" + (hasLT ? "<th>Dist. LT</th>" : "") + "</tr>";
    var trs = rows.map(function (s, i) {
      var ll = (s.lat != null && s.lon != null) ? Number(s.lat).toFixed(5) + ", " + Number(s.lon).toFixed(5) : "—";
      var d = hasLT ? (function () { var x = (s.lat != null && s.lon != null) ? distToLT(s.lat, s.lon) : null; return x == null ? "—" : x.toFixed(2).replace(".", ",") + " km"; })() : null;
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(s.nome || "") + "</td><td>" + esc(s.codigo || "—") +
        "</td><td>" + esc(s.status || "") + "</td><td>" + esc(s.tipo || "") + "</td><td>" + ll + "</td>" +
        (hasLT ? "<td>" + d + "</td>" : "") + "</tr>";
    }).join("");
    area.innerHTML =
      '<div class="print-head"><h1>Geoportal Arqueológico — Mato Grosso do Sul</h1>' +
      "<p>Sítios arqueológicos — levantamento SICG / TAC LT 230 kV · " + rows.length + " sítios · " +
      new Date().toLocaleDateString("pt-BR") + "</p></div>" +
      "<table>" + th + trs + "</table>" +
      '<p class="print-foot">Base: Esri World Imagery · Dados: SICG / TAC LT 230 kV · Neoenergia · Grupo Arqueo · IPHAN</p>';
    window.print();
  }

  /* ---------- UI ---------- */
  document.getElementById("search").addEventListener("input", function (e) {
    searchText = e.target.value; if (mapReady) applyFilters();
  });
  document.getElementById("fit-btn").addEventListener("click", fitAll);

  var panel = document.getElementById("panel");
  document.getElementById("filter-toggle").addEventListener("click", function () {
    panel.classList.toggle("closed");
  });
  document.getElementById("panel-close").addEventListener("click", function () {
    panel.classList.add("closed");
  });
})();
