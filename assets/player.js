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
  if (!$("abspielen") || !$("weiter") || !$("laut") || !$("status") || !$("welle")) {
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
    if (!ctx) return { setze: function () {} };
    var ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var w = 0, h = 0;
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
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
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

    function schleife(jetzt) {
      var dt = letzte ? Math.min(0.1, (jetzt - letzte) / 1000) : 0;
      letzte = jetzt;
      staerke += (ziel - staerke) * Math.min(1, dt * 0.8);
      zeit += dt * (0.35 + 0.65 * staerke);
      zeichne();
      requestAnimationFrame(schleife);
    }

    window.addEventListener("resize", groesse);
    groesse();
    if (!ruhig) requestAnimationFrame(schleife);

    return {
      setze: function (v) {
        ziel = v;
        if (ruhig) { staerke = v; zeichne(); }   // ohne Bewegung: nur Zustand wechseln
      }
    };
  })();

  /* ---------- Verzerrtes Hintergrundbild (WebGL) ---------- */

  // Das Bild wird wie durch leicht bewegtes Wasser gezeichnet. Ohne WebGL, bei
  // „Bewegung reduzieren“ oder wenn das Bild nicht lädt, bleibt das ruhige
  // CSS-Hintergrundbild stehen.
  var verzerrung = (function () {
    var aus = { setze: function () {} };
    var AN = false;   // vorerst abgeschaltet: Effekt war zu unruhig
    if (!AN) return aus;
    var canvas = $("verzerrung");
    var ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!canvas || ruhig) return aus;
    var gl;
    try {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" }) ||
           canvas.getContext("experimental-webgl");
    } catch (e) { gl = null; }
    if (!gl) return aus;

    var VS = "attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x+1.0,1.0-a.y)*0.5;gl_Position=vec4(a,0.0,1.0);}";
    var FS = [
      "precision mediump float;",
      "uniform sampler2D bild;uniform vec2 aufl;uniform vec2 gr;uniform vec2 pos;uniform float t;uniform float s;",
      "varying vec2 v;",
      "void main(){",
      "  vec2 p=v;",
      // unten (Wolken, Wasserfälle) etwas stärker als oben
      "  float amp=(0.0022+0.0038*s)*(0.55+0.9*smoothstep(0.25,1.0,p.y));",
      "  vec2 d;",
      "  d.x=0.6*sin(p.y*17.0+t*0.9)+0.4*sin(p.y*29.0-t*0.6+p.x*6.0);",
      "  d.y=0.6*cos(p.x*13.0-t*0.7)+0.4*sin(p.x*22.0+t*0.5+p.y*8.0);",
      "  p+=d*amp;",
      // wie background-size: cover mit background-position
      "  float rs=aufl.x/aufl.y, ri=gr.x/gr.y;",
      "  vec2 sk=rs>ri?vec2(1.0,ri/rs):vec2(rs/ri,1.0);",
      "  gl_FragColor=texture2D(bild,pos*(1.0-sk)+p*sk);",
      "}"
    ].join("\n");

    function shader(typ, quelle) {
      var sh = gl.createShader(typ);
      gl.shaderSource(sh, quelle);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }
    var vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return aus;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return aus;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var aLoc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);

    var u = {};
    ["bild", "aufl", "gr", "pos", "t", "s"].forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });

    var schmal = window.matchMedia("(max-width: 800px)").matches;
    var bild = new Image();
    var bereit = false, zeit = 0, letzte = 0, gemalt = 0, staerke = 0, ziel = 0;

    function groesse() {
      // bewusst niedrige Auflösung: die Verzerrung ist weich, das spart Akku
      var f = Math.min(window.devicePixelRatio || 1, schmal ? 1.25 : 1);
      canvas.width = Math.round(window.innerWidth * f);
      canvas.height = Math.round(window.innerHeight * f);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (bereit) male();
    }

    function male() {
      var breit = window.innerWidth > 800;
      gl.uniform2f(u.aufl, canvas.width, canvas.height);
      gl.uniform2f(u.gr, bild.naturalWidth, bild.naturalHeight);
      gl.uniform2f(u.pos, breit ? 0.5 : 0.58, 0.35);
      gl.uniform1f(u.t, zeit);
      gl.uniform1f(u.s, staerke);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function schleife(jetzt) {
      requestAnimationFrame(schleife);
      if (jetzt - gemalt < 33) return;            // höchstens ~30 Bilder pro Sekunde
      var dt = letzte ? Math.min(0.1, (jetzt - letzte) / 1000) : 0;
      letzte = jetzt; gemalt = jetzt;
      staerke += (ziel - staerke) * Math.min(1, dt * 0.6);
      zeit += dt * (0.25 + 0.45 * staerke);
      male();
    }

    bild.onload = function () {
      var tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bild);
      } catch (e) { return; }
      gl.uniform1i(u.bild, 0);
      bereit = true;
      groesse();
      canvas.classList.add("bereit");
      requestAnimationFrame(schleife);
    };
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); canvas.classList.remove("bereit"); });
    window.addEventListener("resize", groesse);
    groesse();
    bild.src = "assets/hintergrund.webp";

    return { setze: function (v) { ziel = v; } };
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
    verzerrung.setze(1);
  });
  audio.addEventListener("pause", function () {
    body.classList.remove("spielt");
    knopfPlay.setAttribute("aria-label", "Abspielen");
    knopfPlay.title = "Abspielen (Leertaste)";
    welle.setze(0);
    verzerrung.setze(0);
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

  /* ---------- Start ---------- */

  var v = speicher("sound-of-null-lautstaerke");
  if (v !== null && v !== "") laut.value = v;
  audio.volume = laut.value / 100;
  fuelle(laut);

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
