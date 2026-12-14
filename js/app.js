(function () {
  "use strict";

  var SITES = (window.SITES || []);

  var STATUS_COLORS = {
    "Recadastrado": "#6fae5a",
    "Concluído": "#3f8fd0",
    "Pendente": "#d9a52f",
    "Em andamento": "#b06fd0"
  };
  var DEFAULT_COLOR = "#9aa7a0";
  function colorFor(s) { return STATUS_COLORS[s] || DEFAULT_COLOR; }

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
  var hiddenStatus = {}, tipoFilter = "", searchText = "";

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
      var icon = L.divIcon({
        className: "site-marker",
        html: '<span class="ring" style="background:' + colorFor(s.status) + '"></span>',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      var m = L.marker([s.lat, s.lon], { icon: icon });
      m.bindPopup(popupHtml(s), { maxWidth: 280, minWidth: 268 });
      m.site = s;
      allMarkers.push(m);
    });

    buildLegend();
    buildTipoFilter();
    applyFilters();
    setTimeout(fitAll, 80);
  }

  function popupHtml(s) {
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
      "<h3>" + esc(s.nome || "Sem nome") + "</h3>" +
      '<div class="body">' +
      '<div class="row"><span class="k">Status</span><span class="v">' +
        '<span class="badge" style="background:' + color + '">' + esc(s.status || "—") + "</span></span></div>" +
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
      if (hiddenStatus[s.status]) return;
      if (tipoFilter && s.tipo !== tipoFilter) return;
      if (q && String(s.nome).toLowerCase().indexOf(q) < 0 &&
               String(s.codigo).toLowerCase().indexOf(q) < 0) return;
      cluster.addLayer(m); shown++;
    });
    renderStats(shown);
  }

  function buildLegend() {
    var counts = {};
    SITES.forEach(function (s) { counts[s.status] = (counts[s.status] || 0) + 1; });
    var order = ["Recadastrado", "Concluído", "Em andamento", "Pendente"];
    Object.keys(counts).forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });
    var ul = document.getElementById("legend"); ul.innerHTML = "";
    order.forEach(function (st) {
      if (!counts[st]) return;
      var li = document.createElement("li");
      li.innerHTML = '<span class="dot" style="background:' + colorFor(st) + '"></span>' +
        "<span>" + esc(st) + '</span><span class="count">' + counts[st] + "</span>";
      li.addEventListener("click", function () {
        hiddenStatus[st] = !hiddenStatus[st];
        li.classList.toggle("off", !!hiddenStatus[st]);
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
