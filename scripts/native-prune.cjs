#!/usr/bin/env node
/*
 * Telefon uygulaması paketinden tanıtım sitesini çıkarır.
 * dist klasörü hem web sitesini hem uygulamayı içerir; uygulama yalnızca aşağıdaki dosyaları kullanır.
 * Yalnızca telefon derlemelerinde, "npm run build" ile "npx cap sync" arasında çalıştırılır.
 * Web sitesi yayını (Cloudflare Pages) bu betiği çalıştırmaz; site dosyalarına dokunulmaz.
 */
const fs = require("node:fs");
const path = require("node:path");

const DIST = path.resolve(process.argv[2] || "dist");
/** Uygulamanın kullandığı dosya ve klasörler (dist köküne göre) */
const KEEP = new Set([
  "index.html",
  "assets",
  "tanitim",
  "site",
  "logo.svg",
  "sw.js",
  "app.webmanifest",
  "app-icon-192.png",
  "app-icon-512.png",
  "apple-touch-icon.png",
  "favicon.ico",
  "favicon-48.png",
  "favicon-96.png",
]);
/** site klasöründen yalnızca index.html'in yüklediği stil ve betik kalır */
const KEEP_SITE = new Set(["site.css", "site.js"]);

function size(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((sum, name) => sum + size(path.join(p, name)), 0);
}
const mb = (n) => (n / 1024 / 1024).toFixed(2) + " MB";

if (!fs.existsSync(path.join(DIST, "index.html")) || !fs.existsSync(path.join(DIST, "assets"))) {
  console.error("native-prune: dist/index.html ya da dist/assets yok; önce 'npm run build' çalıştırın.");
  process.exit(1);
}

const before = size(DIST);
const remove = (p) => fs.rmSync(p, { recursive: true, force: true });

for (const name of fs.readdirSync(DIST)) {
  if (!KEEP.has(name)) remove(path.join(DIST, name));
}
for (const name of fs.readdirSync(path.join(DIST, "site"))) {
  if (!KEEP_SITE.has(name)) remove(path.join(DIST, "site", name));
}
// tanitim: dil klasörleri (tanıtım kartları) kalır; kökteki görseller yalnızca web sitesinde kullanılır
for (const name of fs.readdirSync(path.join(DIST, "tanitim"))) {
  const p = path.join(DIST, "tanitim", name);
  if (!fs.statSync(p).isDirectory()) remove(p);
}

const after = size(DIST);
console.log(`native-prune: ${mb(before)} -> ${mb(after)} (${mb(before - after)} azaldı)`);
