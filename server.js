/*
 * Servidor estático mínimo (zero dependências) para o Geoportal.
 * Serve os arquivos desta pasta. Pensado para rodar via PM2 na VPS,
 * atrás do proxy reverso (nginx) que já atende geoportal.sigpa.com.br.
 *
 * Porta: variável de ambiente PORT (default 8080). Use a MESMA porta
 * que o proxy espera para este subdomínio.
 *
 *   PORT=8080 pm2 start server.js --name geoportal
 */
"use strict";
var http = require("http");
var fs = require("fs");
var path = require("path");

var ROOT = __dirname;
var PORT = process.env.PORT || 8080;

var MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".png": "image/png", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2"
};

http.createServer(function (req, res) {
  var rel = decodeURIComponent(req.url.split("?")[0]);
  if (rel === "/" || rel === "") rel = "/index.html";
  var fp = path.join(ROOT, path.normalize(rel));

  // impede acesso fora da pasta do site
  if (fp !== ROOT && fp.indexOf(ROOT + path.sep) !== 0) {
    res.writeHead(403); return res.end("403");
  }

  fs.stat(fp, function (e, st) {
    if (!e && st.isDirectory()) fp = path.join(fp, "index.html");
    fs.readFile(fp, function (err, data) {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        return res.end("404 — arquivo não encontrado");
      }
      var ext = path.extname(fp).toLowerCase();
      // HTML/CSS/JS/dados: sempre revalida (deploy aparece no refresh normal).
      // Imagens/fontes: cache de 1 dia.
      var revalidate = [".html", ".css", ".js", ".json", ".geojson"].indexOf(ext) >= 0;
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": revalidate ? "no-cache" : "public, max-age=86400"
      });
      res.end(data);
    });
  });
}).listen(PORT, function () {
  console.log("Geoportal (estático) na porta " + PORT);
});
