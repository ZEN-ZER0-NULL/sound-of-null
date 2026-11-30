/*
  Sound of Null – minimaler Zufallsplayer.

  - Jede Audiodatei im Ordner songs/ wird über die GitHub-API gefunden.
  - Abgespielt wird immer zufällig: erst wenn alle Songs einmal liefen,
    wird neu gemischt. Songnamen werden nirgends angezeigt.
  - songs.json (optional): { "songs": [ { "datei": "x.mp3", "versteckt": true } ] }
    nimmt einzelne Songs aus der Wiedergabe.
*/
(function () {
  "use strict";

  var AUDIO = ["mp3", "m4a", "aac", "ogg", "oga", "opus", "wav", "flac", "webm"];
  var ORDNER = "songs/";
  var CACHE_MIN = 2;
  var NAME = "Sound of Null";

  var $ = function (id) { return document.getElementById(id); };

  // Passt die Seite nicht zu diesem Skript (Browser hält noch eine alte index.html),
  // einmal frisch laden statt still zu scheitern.
  if (!$("abspielen") || !$("weiter") || !$("laut") || !$("status") || !$("welle") || !$("funken")) {
    try {
      if (!sessionStorage.getItem("sound-of-null-neu")) {
        sessionStorage.setItem("sound-of-null-neu", "1");
        location.replace(location.pathname + "?neu=" + Date.now());
      }
    } catch (e) { /* nichts */ }
    return;
  }
  var audio = $("audio");
  var body = document.body;
  var knopfPlay = $("abspielen");
  var knopfWeiter = $("weiter");
  var laut = $("laut");
  var statusEl = $("status");

  var songs = [];      // { datei, url }
  var stapel = [];     // noch nicht gespielte Songs (Indizes), gemischt
  var aktuell = -1;
  var neuVersucht = -1;
  var fehlerInFolge = 0;

  /* ---------- Hilfen ---------- */

  function endung(n) { var i = n.lastIndexOf("."); return i < 0 ? "" : n.slice(i + 1).toLowerCase(); }
  function pfad(datei) { return ORDNER + datei.split("/").map(encodeURIComponent).join("/"); }
  function speicher(key, wert) {
    try {
      if (wert === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, wert);
    } catch (e) { return null; }
  }
  function sitzung(key, wert) {
    try {
      if (wert === undefined) return window.sessionStorage.getItem(key);
      window.sessionStorage.setItem(key, wert);
    } catch (e) { return null; }
  }
  function status(text, fehler) {
    statusEl.textContent = text || "";
    statusEl.classList.toggle("fehler", !!fehler);
  }
  function fuelle(input) {
    input.style.setProperty("--fuellung", input.value + "%");
  }

  /* ---------- Songs finden ---------- */

  function repo() {
    var host = location.hostname;
    if (!/\.github\.io$/i.test(host)) return null;
    var teil = location.pathname.split("/").filter(Boolean)[0];
    return { owner: host.split(".")[0], repo: teil && !/\.html?$/.test(teil) ? teil : host };
  }

  function ladeManifest() {
    return fetch("songs.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var l = j && (Array.isArray(j) ? j : j.songs);
        return Array.isArray(l) ? l.filter(function (s) { return s && s.datei; }) : null;
      })
      .catch(function () { return null; });
  }

  function ladeOrdner() {
    var r = repo();
    if (!r) return Promise.resolve(null);
    var key = "sound-of-null:" + r.owner + "/" + r.repo;
    try {
      var c = JSON.parse(sitzung(key) || "null");
      if (c && Date.now() - c.zeit < CACHE_MIN * 60000) return Promise.resolve(c.daten);
    } catch (e) { /* neu laden */ }
    return fetch("https://api.github.com/repos/" + r.owner + "/" + r.repo + "/contents/songs",
      { headers: { Accept: "application/vnd.github+json" } })
      .then(function (res) {
        if (res.status === 404) return [];
        if (!res.ok) throw new Error(res.status);
        return res.json();
      })
      .then(function (d) {
        var dateien = (Array.isArray(d) ? d : [])
          .filter(function (x) { return x.type === "file"; })
          .map(function (x) { return { name: x.name, sha: x.sha }; });
        if (dateien.length) {
          sitzung(key, JSON.stringify({ zeit: Date.now(), daten: dateien }));
          speicher(key, JSON.stringify(dateien));   // Reserve, falls die API später streikt
        }
        return dateien;
      })
      .catch(function () {
        // API nicht erreichbar oder Limit (60 Abrufe pro Stunde) erreicht:
        // zuletzt bekannte Liste aus diesem Browser nehmen
        try { return JSON.parse(speicher(key) || "null"); } catch (e) { return null; }
      });
  }

  function baueListe(dateien, manifest) {
    if (!dateien && !(manifest && manifest.length)) return null;
    var versteckt = {};
    (manifest || []).forEach(function (m) { if (m.versteckt) versteckt[m.datei] = true; });
    var quelle = dateien || manifest.map(function (m) { return { name: m.datei }; });
    return quelle
      .filter(function (d) { return AUDIO.indexOf(endung(d.name)) >= 0 && !versteckt[d.name]; })
      .map(function (d) {
        return { datei: d.name, url: pfad(d.name) + (d.sha ? "?v=" + d.sha.slice(0, 8) : "") };
      });
  }

  /* ---------- Zufall ---------- */

  function naechsterIndex() {
    if (!stapel.length) {
      stapel = songs.map(function (_, i) { return i; });
      for (var i = stapel.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = stapel[i]; stapel[i] = stapel[j]; stapel[j] = t;
      }
      // nach dem Neumischen nicht denselben Song zweimal hintereinander
      if (stapel.length > 1 && stapel[stapel.length - 1] === aktuell) {
        stapel.unshift(stapel.pop());
      }
    }
    return stapel.pop();
  }

  /* ---------- Wellen ---------- */

  var welle = (function () {
    var canvas = $("welle");
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return { setze: function () {}, aktiv: function () {} };
    var w = 0, h = 0, laeuft = false, rafId = 0;
    var zeit = 0, letzte = 0;
    var staerke = 0;   // 0 = Pause, 1 = spielt (weich übergeblendet)
    var ziel = 0;

    // Schichten: Höhe (Anteil), Amplitude (px), Wellenlänge (px), Tempo, Deckkraft, Linienbreite
    var schichten = [
      { y: .66, a: 34, l: 900, v: .10, o: .55, d: 2 },
      { y: .69, a: 26, l: 640, v: -.14, o: .35, d: 1.5 },
      { y: .72, a: 40, l: 1200, v: .07, o: .22, d: 1.5 },
      { y: .75, a: 22, l: 520, v: -.18, o: .14, d: 1 },
      { y: .78, a: 30, l: 1500, v: .05, o: .09, d: 1 }
    ];

    function groesse() {
      var dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 800 ? 1 : 1.5);   // weiche Formen brauchen keine volle Auflösung, spart Akku und Rechenzeit
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      zeichne();
    }

    function y(s, x, amp) {
      var k = (Math.PI * 2) / s.l;
      var rand = Math.sin(Math.PI * Math.min(1, Math.max(0, x / w)));  // an den Rändern flacher
      return h * s.y + amp * s.a * (0.4 + 0.6 * rand) *
        (0.65 * Math.sin(x * k + zeit * s.v * 6) + 0.35 * Math.sin(x * k * 1.9 - zeit * s.v * 4 + 1.3));
    }

    function zeichne() {
      ctx.clearRect(0, 0, w, h);
      var amp = (0.35 + 0.65 * staerke) * Math.min(1.4, Math.max(0.7, h / 800));
      for (var i = schichten.length - 1; i >= 0; i--) {
        var s = schichten[i];
        ctx.beginPath();
        for (var x = 0; x <= w + 8; x += 8) {
          var yy = y(s, x, amp);
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.strokeStyle = "rgba(203,166,247," + (s.o * (0.6 + 0.4 * staerke)).toFixed(3) + ")";
        ctx.lineWidth = s.d;
        ctx.stroke();
        if (i === 0) {
          // sanfter Schimmer unter der vordersten Welle
          ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
          var g = ctx.createLinearGradient(0, h * s.y - s.a, 0, h);
          g.addColorStop(0, "rgba(203,166,247," + (0.07 + 0.05 * staerke).toFixed(3) + ")");
          g.addColorStop(1, "rgba(203,166,247,0)");
          ctx.fillStyle = g;
          ctx.fill();
        }
      }
    }

    var gemalt = 0;
    function schleife(jetzt) {
      if (!laeuft) return;
      rafId = requestAnimationFrame(schleife);
      if (jetzt - gemalt < 33) return;            // ~30 Bilder pro Sekunde reichen für ruhige Wellen
      gemalt = jetzt;
      var dt = letzte ? Math.min(0.1, (jetzt - letzte) / 1000) : 0;
      letzte = jetzt;
      staerke += (ziel - staerke) * Math.min(1, dt * 0.8);
      zeit += dt * (0.35 + 0.65 * staerke);
      zeichne();
    }

    window.addEventListener("resize", groesse);
    groesse();

    return {
      setze: function (v) { ziel = v; },
      aktiv: function (an) {
        if (an === laeuft) return;
        laeuft = an; letzte = 0;
        if (an) rafId = requestAnimationFrame(schleife);
        else { cancelAnimationFrame(rafId); ctx.clearRect(0, 0, w, h); }
      }
    };
  })();

  /* ---------- Aufsteigende Lichtpunkte ---------- */

  // Kleine lila Funken lösen sich aus der Baumkrone und steigen langsam auf,
  // wie die Blütenblätter im Bild. Beim Abspielen etwas mehr, bei Pause weniger.
  var funken = (function () {
    var canvas = $("funken");
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return { setze: function () {}, aktiv: function () {} };
    var laeuft = false, rafId = 0;

    var BILD_W = 2752, BILD_H = 1536;      // Maße des Hintergrundbilds
    var KRONE = { x: 0.62, y: 0.2 };       // Mitte der Baumkrone im Bild (Anteil)
    var w = 0, h = 0, krone = { x: 0, y: 0, r: 0 };
    var teile = [], letzte = 0, gemalt = 0, staerke = 0, ziel = 0, guthaben = 0;

    // ein weicher Leuchtpunkt, einmal vorgezeichnet
    var punkt = document.createElement("canvas");
    punkt.width = punkt.height = 32;
    var pc = punkt.getContext("2d");
    var g = pc.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(245,235,255,1)");
    g.addColorStop(0.25, "rgba(203,166,247,.8)");
    g.addColorStop(1, "rgba(203,166,247,0)");
    pc.fillStyle = g; pc.fillRect(0, 0, 32, 32);

    function groesse() {
      var dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 800 ? 1 : 1.5);   // weiche Formen brauchen keine volle Auflösung, spart Akku und Rechenzeit
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // gleiche Rechnung wie background-size: cover mit background-position
      var posX = w > 800 ? 0.5 : 0.58, posY = 0.35;
      var sk = Math.max(w / BILD_W, h / BILD_H);
      var bw = BILD_W * sk, bh = BILD_H * sk;
      krone.x = (w - bw) * posX + KRONE.x * bw;
      krone.y = (h - bh) * posY + KRONE.y * bh;
      krone.r = 0.14 * bw;
    }

    function neu() {
      var a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random());
      return {
        x: krone.x + Math.cos(a) * d * krone.r,
        y: krone.y + Math.sin(a) * d * krone.r * 0.55,
        vy: 8 + Math.random() * 12,                 // px pro Sekunde nach oben
        phase: Math.random() * Math.PI * 2,
        schwanken: 6 + Math.random() * 14,
        groesse: 4 + Math.random() * 6,
        alter: 0,
        leben: 9 + Math.random() * 9
      };
    }

    function schleife(jetzt) {
      if (!laeuft) return;
      rafId = requestAnimationFrame(schleife);
      if (jetzt - gemalt < 33) return;              // ~30 Bilder pro Sekunde reichen
      var dt = letzte ? Math.min(0.1, (jetzt - letzte) / 1000) : 0;
      letzte = jetzt; gemalt = jetzt;
      staerke += (ziel - staerke) * Math.min(1, dt * 0.6);

      // Funken pro Sekunde: in Pause wenige, beim Abspielen etwas mehr
      var max = w < 600 ? 30 : 55;
      guthaben += dt * (1.2 + 2.0 * staerke);
      while (guthaben >= 1) { guthaben--; if (teile.length < max) teile.push(neu()); }

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (var i = teile.length - 1; i >= 0; i--) {
        var t = teile[i];
        t.alter += dt;
        if (t.alter > t.leben) { teile.splice(i, 1); continue; }
        t.y -= t.vy * dt;
        var x = t.x + Math.sin(t.phase + t.alter * 0.5) * t.schwanken;
        var anteil = t.alter / t.leben;
        // weich ein- und ausblenden, leichtes Flackern
        var licht = Math.sin(Math.PI * anteil) * (0.75 + 0.25 * Math.sin(t.alter * 2.3 + t.phase));
        ctx.globalAlpha = Math.min(1, Math.max(0, licht) * (0.7 + 0.3 * staerke));
        var s = t.groesse * 2.2;
        ctx.drawImage(punkt, x - s / 2, t.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    window.addEventListener("resize", groesse);
    groesse();
    return {
      setze: function (v) { ziel = v; },
      aktiv: function (an) {
        if (an === laeuft) return;
        laeuft = an; letzte = 0;
        if (an) rafId = requestAnimationFrame(schleife);
        else { cancelAnimationFrame(rafId); teile = []; ctx.clearRect(0, 0, w, h); }
      }
    };
  })();

  /* ---------- Kerzenlicht in den Fenstern ---------- */

  // Jedes der ~110 Fenster hat seinen eigenen, zufälligen Flacker-Rhythmus: drei
  // überlagerte Schwingungen mit eigener Frequenz und Phase, dazu ab und zu ein kurzes,
  // weiches Absinken wie bei einer Kerzenflamme. Gezeichnet wird ein kleiner Leuchtfleck
  // pro Fenster aus einem Bildatlas, mit ~20 Bildern pro Sekunde in einfacher Auflösung.
  var kerzen = (function () {
    var canvas = $("kerzen");
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx || !window.fetch) return { aktiv: function () {} };
    var atlas = new Image(), daten = null, fenster = [];
    var laeuft = false, rafId = 0, gemalt = 0, bereit = false;
    var w = 0, h = 0, sk = 1, ox = 0, oy = 0;

    function zufall(a, b) { return a + Math.random() * (b - a); }

    function groesse() {
      w = window.innerWidth; h = window.innerHeight;
      // halbe Auflösung reicht für weiches Licht und spart am Handy viel Rechenzeit
      canvas.width = Math.round(w / 2); canvas.height = Math.round(h / 2);
      ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
      if (!daten) return;
      // wie background-size: cover, Bild ist im Atlas auf daten.bild skaliert
      var bw = daten.bild[0], bh = daten.bild[1];
      var posX = w > 800 ? 0.5 : 0.58, posY = 0.35;
      sk = Math.max(w / bw, h / bh);
      ox = (w - bw * sk) * posX; oy = (h - bh * sk) * posY;
    }

    function male(jetzt) {
      var t = jetzt / 1000;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (var i = 0; i < fenster.length; i++) {
        var f = fenster[i];
        var v = 0.3 + 0.035 * Math.sin(t * f.f1 + f.p1) + 0.022 * Math.sin(t * f.f2 + f.p2) +
                0.03 * Math.sin(t * f.f3 + f.p3);
        if (t > f.dipBis) {
          if (Math.random() < 0.004) { f.dipVon = t; f.dipBis = t + zufall(0.25, 0.7); }
        } else {
          v -= 0.09 * Math.sin(Math.PI * (t - f.dipVon) / (f.dipBis - f.dipVon));
        }
        ctx.globalAlpha = Math.max(0, Math.min(1, v));
        ctx.drawImage(atlas, f.ax, f.ay, f.w, f.h, ox + f.ix * sk, oy + f.iy * sk, f.w * sk, f.h * sk);
      }
      ctx.globalAlpha = 1;
    }

    function schleife(jetzt) {
      if (!laeuft) return;
      rafId = requestAnimationFrame(schleife);
      if (jetzt - gemalt < 66) return;              // ~15 Bilder pro Sekunde, Kerzen sind langsam
      gemalt = jetzt;
      male(jetzt);
    }

    function starten() {
      if (laeuft && bereit && !rafId) rafId = requestAnimationFrame(schleife);
    }

    fetch("assets/fenster.json").then(function (r) { return r.json(); }).then(function (d) {
      daten = d;
      fenster = d.f.map(function (z) {
        return {
          ax: z[0], ay: z[1], w: z[2], h: z[3], ix: z[4], iy: z[5],
          f1: zufall(3.5, 9), f2: zufall(10, 19), f3: zufall(0.7, 1.9),
          p1: zufall(0, 7), p2: zufall(0, 7), p3: zufall(0, 7),
          dipVon: 0, dipBis: 0
        };
      });
      atlas.onload = function () { bereit = true; groesse(); starten(); };
      atlas.src = "assets/fenster-atlas.jpg";
    }).catch(function () {});

    window.addEventListener("resize", groesse);
    groesse();
    return {
      aktiv: function (an) {
        laeuft = an;
        if (an) starten();
        else { cancelAnimationFrame(rafId); rafId = 0; ctx.clearRect(0, 0, w, h); }
      }
    };
  })();

  /* ---------- Schalter für die Animationen ---------- */

  // Jede Animation lässt sich einzeln an- und ausschalten, die Wahl merkt sich der Browser.
  // Bei „Bewegung reduzieren“ im System sind anfangs alle aus.
  (function () {
    var reduziert = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var stand = { zoom: !reduziert, funken: !reduziert, licht: !reduziert, wellen: !reduziert };
    try {
      var gemerkt = JSON.parse(speicher("sound-of-null-effekte") || "null");
      if (gemerkt) Object.keys(stand).forEach(function (k) { if (typeof gemerkt[k] === "boolean") stand[k] = gemerkt[k]; });
    } catch (e) { /* Standard */ }

    var knoepfe = document.querySelectorAll(".schalter[data-effekt]");
    function anwenden() {
      Object.keys(stand).forEach(function (k) { body.classList.toggle("ohne-" + k, !stand[k]); });
      welle.aktiv(stand.wellen);
      funken.aktiv(stand.funken);
      kerzen.aktiv(stand.licht);
      Array.prototype.forEach.call(knoepfe, function (b) {
        b.setAttribute("aria-pressed", String(!!stand[b.dataset.effekt]));
      });
    }
    Array.prototype.forEach.call(knoepfe, function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.effekt;
        stand[k] = !stand[k];
        speicher("sound-of-null-effekte", JSON.stringify(stand));
        anwenden();
      });
    });
    anwenden();
  })();

  /* ---------- Abspielen ---------- */

  function spieleNaechsten() {
    if (!songs.length) return;
    aktuell = naechsterIndex();
    neuVersucht = -1;
    audio.src = songs[aktuell].url;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {});
  }

  function umschalten() {
    if (!songs.length) return;
    if (aktuell < 0) { spieleNaechsten(); return; }
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  }

  audio.addEventListener("play", function () {
    body.classList.add("spielt");
    knopfPlay.setAttribute("aria-label", "Pause");
    knopfPlay.title = "Pause (Leertaste)";
    welle.setze(1);
    funken.setze(1);
  });
  audio.addEventListener("pause", function () {
    body.classList.remove("spielt");
    knopfPlay.setAttribute("aria-label", "Abspielen");
    knopfPlay.title = "Abspielen (Leertaste)";
    welle.setze(0);
    funken.setze(0);
  });
  audio.addEventListener("playing", function () { fehlerInFolge = 0; status(""); });
  audio.addEventListener("ended", spieleNaechsten);

  audio.addEventListener("error", function () {
    if (aktuell < 0 || !audio.getAttribute("src")) return;
    // einmal frisch anfordern (Pages-Zwischenspeicher direkt nach einem Upload)
    if (neuVersucht !== aktuell) {
      neuVersucht = aktuell;
      audio.src = pfad(songs[aktuell].datei) + "?t=" + Date.now();
      audio.play().catch(function () {});
      return;
    }
    // sonst still zum nächsten Song, aber nicht endlos
    fehlerInFolge++;
    if (fehlerInFolge >= Math.min(songs.length, 5)) {
      status("Die Songs lassen sich gerade nicht laden. Später noch einmal versuchen.", true);
      return;
    }
    spieleNaechsten();
  });

  knopfPlay.addEventListener("click", umschalten);
  knopfWeiter.addEventListener("click", spieleNaechsten);

  laut.addEventListener("input", function () {
    audio.volume = laut.value / 100;
    regen.volume = audio.volume;
    fuelle(laut);
    speicher("sound-of-null-lautstaerke", laut.value);
  });

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target.tagName;
    if (e.key === " " && t !== "BUTTON" && t !== "A" && t !== "INPUT") { e.preventDefault(); umschalten(); }
    else if (e.key === "ArrowRight" && t !== "INPUT") { spieleNaechsten(); }
  });

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: NAME, artist: "ZEN-ZER0-NULL",
        artwork: [{ src: new URL("assets/icon.svg", location.href).href, type: "image/svg+xml" }]
      });
      navigator.mediaSession.setActionHandler("play", umschalten);
      navigator.mediaSession.setActionHandler("pause", function () { audio.pause(); });
      navigator.mediaSession.setActionHandler("nexttrack", spieleNaechsten);
    } catch (e) { /* nicht unterstützt */ }
  }

  /* ---------- Steuerung ausblenden ---------- */

  // Während der Musik blendet die Bedienung nach ein paar Sekunden ohne Eingabe aus.
  // Maus, Touch, Tastatur oder Scrollen holen sie zurück. Ein Tipp auf die
  // unsichtbare Fläche blendet nur ein und löst keinen Knopf aus.
  var RUHE_MS = 4000;
  var ruheTimer = 0;
  var tippSchlucken = false;

  function ruhig() { return body.classList.contains("ruhe"); }
  function wach() {
    body.classList.remove("ruhe");
    clearTimeout(ruheTimer);
    if (!audio.paused) ruheTimer = setTimeout(function () { body.classList.add("ruhe"); }, RUHE_MS);
  }

  document.addEventListener("pointerdown", function () { tippSchlucken = ruhig(); wach(); }, true);
  document.addEventListener("click", function (e) {
    if (tippSchlucken) { tippSchlucken = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener("keydown", function (e) {
    // Leertaste & Co. funktionieren auch bei ausgeblendeter Steuerung
    wach();
  }, true);
  ["pointermove", "wheel", "focusin"].forEach(function (ev) {
    document.addEventListener(ev, wach, { passive: true });
  });
  audio.addEventListener("play", wach);
  audio.addEventListener("pause", function () { clearTimeout(ruheTimer); body.classList.remove("ruhe"); });

  /* ---------- Regen ---------- */

  // Selbst erzeugtes Regenrauschen (klang/regen.wav, frei nutzbar), läuft als Endlosschleife
  // und unabhängig von der Musik. Leise abgemischt, weil am iPhone keine Lautstärke
  // per Webseite einstellbar ist.
  var regen = new Audio();
  regen.loop = true;
  regen.preload = "none";
  var knopfRegen = $("regen");
  function regenAn(an) {
    knopfRegen.setAttribute("aria-pressed", String(an));
    if (an) {
      if (!regen.getAttribute("src")) regen.src = "klang/regen.wav";
      regen.play().catch(function () { regenAn(false); });
    } else {
      regen.pause();
    }
  }
  knopfRegen.addEventListener("click", function () {
    regenAn(knopfRegen.getAttribute("aria-pressed") !== "true");
  });

  /* ---------- Sleeptimer ---------- */

  // Jeder Tipp schaltet weiter: aus → 15 → 30 → 60 → 90 Minuten → aus.
  // Am Ende wird leiser geblendet (wo der Browser das erlaubt) und alles pausiert.
  var STUFEN = [0, 15, 30, 60, 90];
  var stufe = 0, ende = 0, ausblenden = 0;
  var knopfTimer = $("timer"), timerText = $("timer-text");

  function timerAnzeigen() {
    var rest = ende ? Math.max(0, ende - Date.now()) : 0;
    var min = Math.ceil(rest / 60000);
    knopfTimer.setAttribute("aria-pressed", String(!!ende));
    timerText.hidden = !ende;
    timerText.textContent = min;
    knopfTimer.title = ende ? "Sleeptimer: noch " + min + " Min." : "Sleeptimer: aus";
  }
  function timerAus() {
    stufe = 0; ende = 0;
    clearInterval(ausblenden); ausblenden = 0;
    timerAnzeigen();
  }
  function schlafen() {
    var start = Date.now(), dauer = 20000;
    var vonMusik = audio.volume, vonRegen = regen.volume;
    ende = 0; stufe = 0;
    if (laut.closest(".lautstaerke").hidden) {
      // iPhone: Lautstärke nicht steuerbar, daher direkt pausieren
      audio.pause(); regenAn(false); timerAnzeigen();
      return;
    }
    ausblenden = setInterval(function () {
      var k = Math.min(1, (Date.now() - start) / dauer);
      audio.volume = vonMusik * (1 - k);
      regen.volume = vonRegen * (1 - k);
      if (k >= 1) {
        clearInterval(ausblenden); ausblenden = 0;
        audio.pause(); regenAn(false);
        audio.volume = vonMusik; regen.volume = vonRegen;
      }
    }, 200);
    timerAnzeigen();
  }
  function timerPruefen() {
    if (!ende) return;
    if (Date.now() >= ende) schlafen(); else timerAnzeigen();
  }
  knopfTimer.addEventListener("click", function () {
    if (ausblenden) { timerAus(); return; }
    stufe = (stufe + 1) % STUFEN.length;
    ende = STUFEN[stufe] ? Date.now() + STUFEN[stufe] * 60000 : 0;
    timerAnzeigen();
  });
  // Timer läuft auch bei gesperrtem Bildschirm: timeupdate kommt weiter, solange Ton läuft
  setInterval(timerPruefen, 5000);
  audio.addEventListener("timeupdate", timerPruefen);
  regen.addEventListener("timeupdate", timerPruefen);
  timerAnzeigen();

  /* ---------- Start ---------- */

  // iPhone und iPad (alle Browser dort, auch Brave und Chrome) erlauben Webseiten nicht,
  // die Lautstärke zu ändern. Dort den Regler ausblenden, es gelten die Tasten am Gerät.
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var probe = document.createElement("audio");
  try { probe.volume = 0.5; } catch (e) { /* schreibgeschützt */ }
  if (ios || Math.abs(probe.volume - 0.5) > 0.01) {
    laut.closest(".lautstaerke").hidden = true;
  } else {
    var v = speicher("sound-of-null-lautstaerke");
    if (v !== null && v !== "") laut.value = v;
    audio.volume = laut.value / 100;
    regen.volume = audio.volume;
    fuelle(laut);
  }

  Promise.all([ladeOrdner(), ladeManifest()]).then(function (e) {
    var liste = baueListe(e[0], e[1]);
    if (liste === null) { status("Die Songliste ist gerade nicht abrufbar (GitHub erlaubt 60 Abrufe pro Stunde). In ein paar Minuten neu laden.", true); return; }
    songs = liste;
    if (!songs.length) { status("Noch keine Songs."); return; }
    status("");
    knopfPlay.disabled = false;
    knopfWeiter.disabled = false;
  });
})();
