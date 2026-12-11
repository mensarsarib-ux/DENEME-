/* Hesabım Muhasebe tanıtım sitesi: tüm sayfalarda ortak davranışlar (uygulama modunda çalışmaz) */
(function () {
  if (!document.documentElement.classList.contains("is-site")) return;

  // Eski tek sayfa bağlantıları (/#fiyatlar gibi) yeni sayfalara yönlenir
  var ESKI = { "#ozellikler": "/ozellikler/", "#nasil": "/nasil-calisir", "#guvenlik": "/guvenlik", "#fiyatlar": "/fiyatlar", "#sss": "/sss", "#neden": "/ozellikler/" };
  if (location.pathname === "/" && ESKI[location.hash]) { location.replace(ESKI[location.hash]); return; }

  // Telefon menüsü
  var menuBtn = document.querySelector(".menu-btn");
  var menu = document.getElementById("menu");
  function setMenu(open) {
    if (!menuBtn || !menu) return;
    menu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    menuBtn.setAttribute("aria-label", open ? "Menüyü kapat" : "Menüyü aç");
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener("click", function () { setMenu(menu.hidden); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
    window.addEventListener("pageshow", function () { setMenu(false); });
  }

  var IOS = "https://apps.apple.com/tr/app/id6826814944";
  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var sheet = document.getElementById("indir");
  var lastFocus = null;

  function openSheet() {
    lastFocus = document.activeElement;
    sheet.hidden = false;
    var x = sheet.querySelector("[data-close]");
    if (x) x.focus();
  }
  function closeSheet() {
    sheet.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // "Uygulamayı indir": iPhone'da doğrudan App Store; Android'de (sürüm yakında) ve bilgisayarda indirme penceresi
  document.querySelectorAll(".js-store").forEach(function (a) {
    if (isIOS) a.href = IOS;
    a.addEventListener("click", function (e) {
      if (isIOS) return;
      e.preventDefault();
      openSheet();
    });
  });
  sheet.addEventListener("click", function (e) {
    if (e.target === sheet || e.target.hasAttribute("data-close")) closeSheet();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !sheet.hidden) closeSheet();
  });

  /*
   * Çerez tercihleri (KVKK Çerez Rehberi): zorunlu çerezler dışında hiçbir ölçüm/reklam aracı onaysız çalışmaz.
   * OPTIONAL listesi boşken açılışta bant gösterilmez (site yalnızca zorunlu çerez kullanır); bir araç eklenince
   * ilk ziyarette bant çıkar, "Tümünü reddet" ve "Tümünü kabul et" eşit görünür, kutular önceden işaretli değildir.
   */
  var OPTIONAL = []; // ör. { kategori: "pazarlama", yukle: function () { /* Meta Pikseli */ } }
  var KEY = "hesabim:cerez";
  var box = document.getElementById("cerez");
  var opts = box.querySelector(".cookie-opts");
  var saveBtn = box.querySelector('[data-cookie="save"]');
  var analiz = document.getElementById("cerez-analiz");
  var pazarlama = document.getElementById("cerez-pazarlama");
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; }
  }
  function apply(choice) {
    OPTIONAL.forEach(function (t) { if (choice && choice[t.kategori] && !t.yuklendi) { t.yuklendi = true; t.yukle(); } });
  }
  function store(choice) {
    choice.tarih = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (e) {}
    box.hidden = true;
    apply(choice);
  }
  function show(withPrefs) {
    var c = read() || {};
    analiz.checked = !!c.analiz;
    pazarlama.checked = !!c.pazarlama;
    opts.hidden = !withPrefs;
    saveBtn.hidden = !withPrefs;
    box.querySelector('[data-cookie="prefs"]').hidden = !!withPrefs;
    box.hidden = false;
  }
  box.addEventListener("click", function (e) {
    var act = e.target.getAttribute && e.target.getAttribute("data-cookie");
    if (act === "reject") store({ analiz: false, pazarlama: false });
    else if (act === "accept") store({ analiz: true, pazarlama: true });
    else if (act === "prefs") show(true);
    else if (act === "save") store({ analiz: analiz.checked, pazarlama: pazarlama.checked });
  });
  document.querySelectorAll(".js-cookie-prefs").forEach(function (b) {
    b.addEventListener("click", function () { show(true); });
  });
  var saved = read();
  if (saved) apply(saved);
  else if (OPTIONAL.length) show(false);
})();
