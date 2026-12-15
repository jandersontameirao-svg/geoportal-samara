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

  function initMap() {
    map = L.map("map", { zoomControl: true, attributionControl: true }).setView([-20.5, -54.8], 6);

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: "Tiles &copy; Esri — Imagery" }
    ).addTo(map);
    // rótulos (nomes de cidades, rios, divisas) por cima do satélite
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, opacity: 0.9 }
    ).addTo(map);

    // Contorno oficial de Mato Grosso do Sul (IBGE)
    if (window.MS_UF) {
      L.geoJSON(window.MS_UF, {
        interactive: false,
        style: { color: "#f4efe6", weight: 1.6, opacity: 0.85, fill: false, dashArray: "5 5" }
      }).addTo(map);
    }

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
      var m = L.marker([s.lat, s.lon], { icon: icon });
      m.bindPopup(popupHtml(s), { maxWidth: 280, minWidth: 268 });
      m.site = s;
      allMarkers.push(m);
    });

    buildLegend();
    buildTipoFilter();
    buildSemCoord();
    buildThemes();
    applyFilters();
    setTimeout(fitAll, 80);
  }

  function buildThemes() {
    var ul = document.getElementById("layers");
    if (!ul) return;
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
        '<a class="leg" href="' + legend + '" target="_blank" rel="noopener" title="Abrir a legenda da camada">legenda</a>';
      li.querySelector("input").addEventListener("change", function (e) {
        if (e.target.checked) themeLayers[t.key].addTo(map);
        else map.removeLayer(themeLayers[t.key]);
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
    var coords = (s.lat != null && s.lon != null)
      ? '<div class="site-coords">' + Number(s.lat).toFixed(5) + ", " + Number(s.lon).toFixed(5) +
        (s.zona ? "  ·  UTM " + esc(s.zona) : "") + "</div>" : "";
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
      "</div>" + coords + "</div>"
    );
  }

  function applyFilters() {
    cluster.clearLayers();
    var shown = 0, q = searchText.trim().toLowerCase();
    allMarkers.forEach(function (m) {
      var s = m.site;
      if (hiddenCat[bucketOf(s.status)]) return;
      if (tipoFilter && s.tipo !== tipoFilter) return;
      if (q && String(s.nome).toLowerCase().indexOf(q) < 0 &&
               String(s.codigo).toLowerCase().indexOf(q) < 0) return;
      cluster.addLayer(m); shown++;
    });
    renderStats(shown);
  }

  function buildLegend() {
    // Conta por categoria (status fora das 3 categorias vira "Sem categoria")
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
      var cor = cat === SEM_CAT ? DEFAULT_COLOR : colorFor(cat);
      li.innerHTML = '<span class="dot" style="background:' + cor + '"></span>' +
        "<span>" + esc(cat) + '</span><span class="count">' + counts[cat] + "</span>";
      li.addEventListener("click", function () {
        hiddenCat[cat] = !hiddenCat[cat];
        li.classList.toggle("off", !!hiddenCat[cat]);
        applyFilters();
      });
      ul.appendChild(li);
    });
  }

  function buildTipoFilter() {
    var tipos = {};
    SITES.forEach(function (s) { if (s.tipo) tipos[s.tipo] = true; });
    var sel = document.getElementById("tipo-filter");
    Object.keys(tipos).sort().forEach(function (t) {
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
