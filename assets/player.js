/*
  Webplayer für das Songs-Repo. Kein Build-Schritt, keine Abhängigkeiten.

  Woher die Songliste kommt:
  1. Der Ordner songs/ wird über die GitHub-API gelesen. Jede Audiodatei darin
     erscheint automatisch, sortiert nach Dateiname.
  2. songs.json (optional) ergänzt Titel, Notiz und Cover pro Datei.
     Klappt die API nicht (z. B. Limit erreicht, lokal geöffnet), dient
     songs.json als Liste.
*/
(function () {
  "use strict";

  var AUDIO = ["mp3", "m4a", "aac", "ogg", "oga", "opus", "wav", "flac", "webm"];
  var BILD = ["jpg", "jpeg", "png", "webp", "gif"];
  var ORDNER = "songs/";
  var CACHE_MIN = 2;
  var MIME = {
    mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/mp4", ogg: "audio/ogg", oga: "audio/ogg",
    opus: "audio/ogg; codecs=opus", wav: "audio/wav", flac: "audio/flac", webm: "audio/webm"
  };

  var $ = function (id) { return document.getElementById(id); };
  var audio = $("audio");
  var body = document.body;
  var el = {
    titel: $("titel"), notiz: $("notiz"), cover: $("cover"),
    zeit: $("zeit"), dauer: $("dauer"), position: $("position"),
    abspielen: $("abspielen"), zurueck: $("zurueck"), weiter: $("weiter"),
    zufall: $("zufall"), wiederholen: $("wiederholen"), eins: $("eins"),
    laut: $("laut"), liste: $("liste"), status: $("status"), anzahl: $("anzahl")
  };

  var songs = [];
  var reihenfolge = [];   // Indizes in songs, ggf. gemischt
  var aktuell = -1;       // Index in songs
  var wiederholen = "aus"; // aus | alle | einer
  var ziehen = false;

  /* ---------- Hilfen ---------- */

  function endung(name) {
    var i = name.lastIndexOf(".");
    return i < 0 ? "" : name.slice(i + 1).toLowerCase();
  }
  function basis(name) {
    var i = name.lastIndexOf(".");
    return i < 0 ? name : name.slice(0, i);
  }
  function titelAusDatei(name) {
    return basis(name)
      .replace(/^\d+\s*[-_.)]\s*/, "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim() || name;
  }
  function slug(name) {
    return basis(name).toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  function zeit(s) {
    if (!isFinite(s) || s < 0) return "0:00";
    s = Math.floor(s);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sek = s % 60;
    var mm = h ? String(m).padStart(2, "0") : String(m);
    return (h ? h + ":" : "") + mm + ":" + String(sek).padStart(2, "0");
  }
  function mb(bytes) {
    return bytes ? (bytes / 1048576).toFixed(1).replace(".", ",") + " MB" : "";
  }
  function pfad(datei) {
    return ORDNER + datei.split("/").map(encodeURIComponent).join("/");
  }
  function speicher(art, key, wert) {
    try {
      var s = art === "lokal" ? window.localStorage : window.sessionStorage;
      if (wert === undefined) return s.getItem(key);
      s.setItem(key, wert);
    } catch (e) { return null; }
  }
  function status(text, fehler) {
    el.status.textContent = text || "";
    el.status.classList.toggle("fehler", !!fehler);
  }

  /* ---------- Repo erkennen ---------- */

  function repoAusAdresse() {
    var owner = body.dataset.owner, repo = body.dataset.repo;
    var host = location.hostname;
    if (!owner && /\.github\.io$/i.test(host)) owner = host.split(".")[0];
    if (!repo && /\.github\.io$/i.test(host)) {
      var teil = location.pathname.split("/").filter(Boolean)[0];
      repo = teil && !/\.html?$/.test(teil) ? teil : host;
    }
    return owner && repo ? { owner: owner, repo: repo } : null;
  }

  /* ---------- Daten laden ---------- */

  function ladeManifest() {
    return fetch("songs.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return null;
        var liste = Array.isArray(j) ? j : j.songs;
        return Array.isArray(liste) ? liste.filter(function (s) { return s && s.datei; }) : null;
      })
      .catch(function () { return null; });
  }

  function ladeOrdner() {
    var r = repoAusAdresse();
    if (!r) return Promise.resolve(null);
    var key = "songs-ordner:" + r.owner + "/" + r.repo;
    var cache = speicher("sitzung", key);
    if (cache) {
      try {
        var c = JSON.parse(cache);
        if (Date.now() - c.zeit < CACHE_MIN * 60000) return Promise.resolve(c.daten);
      } catch (e) { /* neu laden */ }
    }
    var url = "https://api.github.com/repos/" + r.owner + "/" + r.repo + "/contents/" + ORDNER.slice(0, -1);
    return fetch(url, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (res) {
        if (res.status === 404) return [];
        if (!res.ok) throw new Error("GitHub-API " + res.status);
        return res.json();
      })
      .then(function (daten) {
        var dateien = (Array.isArray(daten) ? daten : [])
          .filter(function (d) { return d.type === "file"; })
          .map(function (d) { return { name: d.name, groesse: d.size, sha: d.sha }; });
        // leere Liste nicht merken, damit ein frischer Upload sofort erscheint
        if (dateien.length) speicher("sitzung", key, JSON.stringify({ zeit: Date.now(), daten: dateien }));
        return dateien;
      })
      .catch(function () { return null; });
  }

  function zusammenfuehren(dateien, manifest) {
    var meta = {};
    (manifest || []).forEach(function (m) { meta[m.datei] = m; });

    var basisliste;
    if (dateien) {
      var bilder = {};
      dateien.forEach(function (d) {
        if (BILD.indexOf(endung(d.name)) >= 0) bilder[basis(d.name)] = d.name;
      });
      basisliste = dateien
        .filter(function (d) { return AUDIO.indexOf(endung(d.name)) >= 0; })
        .sort(function (a, b) { return a.name.localeCompare(b.name, "de", { numeric: true, sensitivity: "base" }); })
        .map(function (d) {
          return { datei: d.name, groesse: d.groesse, sha: d.sha, autoCover: bilder[basis(d.name)] };
        });
    } else if (manifest) {
      basisliste = manifest.map(function (m) { return { datei: m.datei }; });
    } else {
      return null;
    }

    return basisliste.map(function (s) {
      var m = meta[s.datei] || {};
      var cover = m.cover || s.autoCover;
      return {
        datei: s.datei,
        // ?v= ändert sich mit jeder neuen Fassung der Datei und umgeht so alte Zwischenspeicher
        url: pfad(s.datei) + (s.sha ? "?v=" + s.sha.slice(0, 8) : ""),
        titel: m.titel || titelAusDatei(s.datei),
        notiz: m.notiz || "",
        cover: cover ? pfad(cover) : "",
        groesse: s.groesse || 0,
        slug: slug(s.datei)
      };
    }).filter(function (s) { return !(meta[s.datei] && meta[s.datei].versteckt); });
  }

  /* ---------- Liste ---------- */

  function zeichneListe() {
    el.liste.textContent = "";
    var download = body.dataset.download !== "nein";
    songs.forEach(function (s, i) {
      var li = document.createElement("li");
      li.id = "song-" + s.slug;

      var knopf = document.createElement("button");
      knopf.type = "button";
      knopf.className = "eintrag";
      var text = document.createElement("span");
      var name = document.createElement("span");
      name.className = "name";
      name.textContent = s.titel;
      var unter = document.createElement("span");
      unter.className = "unter";
      unter.textContent = s.notiz;
      text.appendChild(name);
      text.appendChild(unter);
      knopf.appendChild(text);
      knopf.addEventListener("click", function () {
        if (i === aktuell) umschalten(); else spiele(i, true);
      });
      li.appendChild(knopf);

      if (download) {
        var a = document.createElement("a");
        a.className = "laden";
        a.href = s.url;
        a.setAttribute("download", s.datei);
        a.title = "Herunterladen" + (s.groesse ? " (" + mb(s.groesse) + ")" : "");
        a.textContent = "↓";
        a.setAttribute("aria-label", s.titel + " herunterladen");
        li.appendChild(a);
      }
      el.liste.appendChild(li);
    });
    el.anzahl.textContent = songs.length === 1 ? "1 Song" : songs.length + " Songs";
  }

  function markiere() {
    Array.prototype.forEach.call(el.liste.children, function (li, i) {
      li.classList.toggle("aktiv", i === aktuell);
      var b = li.querySelector(".eintrag");
      if (i === aktuell) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
  }

  /* ---------- Abspielen ---------- */

  function mische() {
    reihenfolge = songs.map(function (_, i) { return i; });
    if (el.zufall.getAttribute("aria-pressed") === "true") {
      for (var i = reihenfolge.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = reihenfolge[i]; reihenfolge[i] = reihenfolge[j]; reihenfolge[j] = t;
      }
      // aktueller Song bleibt vorne, damit „weiter“ nicht ihn wiederholt
      if (aktuell >= 0) {
        reihenfolge.splice(reihenfolge.indexOf(aktuell), 1);
        reihenfolge.unshift(aktuell);
      }
    }
  }

  function lade(i) {
    var s = songs[i];
    if (!s) return;
    aktuell = i;
    neuVersucht = -1;
    audio.src = s.url;
    el.titel.textContent = s.titel;
    el.notiz.textContent = s.notiz;
    el.cover.style.backgroundImage = s.cover ? "url(\"" + s.cover + "\")" : "";
    el.cover.classList.toggle("bild", !!s.cover);
    el.abspielen.disabled = false;
    el.position.disabled = false;
    el.position.value = 0;
    fuelle(el.position, 0);
    el.zeit.textContent = "0:00";
    el.dauer.textContent = "0:00";
    document.title = s.titel + " · Sound of Null · ZEN-ZER0-NULL";
    if (location.hash !== "#" + s.slug) history.replaceState(null, "", "#" + s.slug);
    markiere();
    mediaSession(s);
  }

  function spiele(i, sofort) {
    lade(i);
    if (sofort) {
      var p = audio.play();
      if (p && p.catch) p.catch(function () { /* Autoplay blockiert, Nutzer muss klicken */ });
    }
  }

  function umschalten() {
    if (aktuell < 0) { if (songs.length) spiele(reihenfolge[0], true); return; }
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  }

  function schritt(richtung, automatisch) {
    if (!songs.length) return;
    if (aktuell < 0) { spiele(reihenfolge[0], true); return; }
    if (richtung < 0 && audio.currentTime > 3) { audio.currentTime = 0; return; }
    var pos = reihenfolge.indexOf(aktuell) + richtung;
    if (pos >= reihenfolge.length) {
      if (automatisch && wiederholen === "aus") { audio.pause(); audio.currentTime = 0; return; }
      pos = 0;
    }
    if (pos < 0) pos = reihenfolge.length - 1;
    spiele(reihenfolge[pos], true);
  }

  function fuelle(input, anteil) {
    input.style.setProperty("--fuellung", (anteil * 100).toFixed(2) + "%");
  }

  function mediaSession(s) {
    if (!("mediaSession" in navigator)) return;
    try {
      var art = s.cover ? [{ src: new URL(s.cover, location.href).href }] : [];
      navigator.mediaSession.metadata = new MediaMetadata({ title: s.titel, artist: "ZEN-ZER0-NULL", artwork: art });
    } catch (e) { /* ältere Browser */ }
  }

  /* ---------- Ereignisse ---------- */

  audio.addEventListener("play", function () { body.classList.add("spielt"); el.abspielen.title = "Pause (Leertaste)"; });
  audio.addEventListener("pause", function () { body.classList.remove("spielt"); el.abspielen.title = "Abspielen (Leertaste)"; });
  audio.addEventListener("loadedmetadata", function () { el.dauer.textContent = zeit(audio.duration); });
  audio.addEventListener("timeupdate", function () {
    if (ziehen || !audio.duration) return;
    var anteil = audio.currentTime / audio.duration;
    el.position.value = Math.round(anteil * 1000);
    fuelle(el.position, anteil);
    el.zeit.textContent = zeit(audio.currentTime);
  });
  audio.addEventListener("ended", function () {
    if (wiederholen === "einer") { audio.currentTime = 0; audio.play(); return; }
    schritt(1, true);
  });
  var neuVersucht = -1;
  audio.addEventListener("error", function () {
    if (aktuell < 0 || !audio.getAttribute("src")) return;
    var s = songs[aktuell];

    // 1. Versuch: Datei frisch anfordern, falls der Zwischenspeicher von GitHub Pages
    //    noch einen Stand vor dem Upload hält
    if (neuVersucht !== aktuell) {
      neuVersucht = aktuell;
      audio.src = pfad(s.datei) + "?t=" + Date.now();
      audio.play().catch(function () {});
      return;
    }

    // 2. Ursache herausfinden und verständlich melden
    var typ = MIME[endung(s.datei)];
    if (typ && !audio.canPlayType(typ)) {
      status("Dein Browser kann ." + endung(s.datei) + "-Dateien nicht abspielen. MP3 oder M4A laufen überall.", true);
      return;
    }
    fetch(pfad(s.datei) + "?t=" + Date.now(), { method: "HEAD", cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) {
          status("„" + s.titel + "“ ist gerade erst hochgeladen und noch nicht veröffentlicht. In 1–2 Minuten neu laden.", true);
        } else {
          status("„" + s.titel + "“ ließ sich nicht abspielen (Fehler " + (audio.error ? audio.error.code : "?") + "). Datei eventuell beschädigt, als MP3 oder M4A neu exportieren.", true);
        }
      })
      .catch(function () { status("„" + s.titel + "“ ließ sich nicht laden. Internetverbindung prüfen.", true); });
  });
  audio.addEventListener("playing", function () { if (el.status.classList.contains("fehler")) status(""); });

  el.position.addEventListener("input", function () {
    ziehen = true;
    var anteil = el.position.value / 1000;
    fuelle(el.position, anteil);
    el.zeit.textContent = zeit(anteil * (audio.duration || 0));
  });
  el.position.addEventListener("change", function () {
    if (audio.duration) audio.currentTime = (el.position.value / 1000) * audio.duration;
    ziehen = false;
  });

  el.abspielen.addEventListener("click", umschalten);
  el.zurueck.addEventListener("click", function () { schritt(-1); });
  el.weiter.addEventListener("click", function () { schritt(1); });

  el.zufall.addEventListener("click", function () {
    var an = el.zufall.getAttribute("aria-pressed") !== "true";
    el.zufall.setAttribute("aria-pressed", String(an));
    speicher("lokal", "songs-zufall", an ? "1" : "0");
    mische();
  });

  el.wiederholen.addEventListener("click", function () {
    wiederholen = { aus: "alle", alle: "einer", einer: "aus" }[wiederholen];
    setzeWiederholen();
    speicher("lokal", "songs-wiederholen", wiederholen);
  });
  function setzeWiederholen() {
    el.wiederholen.setAttribute("aria-pressed", String(wiederholen !== "aus"));
    el.eins.hidden = wiederholen !== "einer";
    el.wiederholen.title = "Wiederholen: " + { aus: "aus", alle: "alle Songs", einer: "dieser Song" }[wiederholen] + " (R)";
  }

  el.laut.addEventListener("input", function () {
    audio.volume = el.laut.value / 100;
    fuelle(el.laut, audio.volume);
    speicher("lokal", "songs-lautstaerke", el.laut.value);
  });

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    var tippen = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    if (e.key === " " && !tippen && t.tagName !== "BUTTON" && t.tagName !== "A") {
      e.preventDefault(); umschalten();
    } else if (tippen) {
      return;
    } else if (e.key === "ArrowRight" && e.shiftKey) { schritt(1); }
    else if (e.key === "ArrowLeft" && e.shiftKey) { schritt(-1); }
    else if (e.key === "ArrowRight" && audio.duration) { audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); }
    else if (e.key === "ArrowLeft" && audio.duration) { audio.currentTime = Math.max(0, audio.currentTime - 5); }
    else if (e.key === "s" || e.key === "S") { el.zufall.click(); }
    else if (e.key === "r" || e.key === "R") { el.wiederholen.click(); }
  });

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", function () { audio.play(); });
      navigator.mediaSession.setActionHandler("pause", function () { audio.pause(); });
      navigator.mediaSession.setActionHandler("previoustrack", function () { schritt(-1); });
      navigator.mediaSession.setActionHandler("nexttrack", function () { schritt(1); });
    } catch (e) { /* nicht unterstützt */ }
  }

  /* ---------- Start ---------- */

  (function einstellungen() {
    var v = speicher("lokal", "songs-lautstaerke");
    if (v !== null && v !== "") el.laut.value = v;
    audio.volume = el.laut.value / 100;
    fuelle(el.laut, audio.volume);
    if (speicher("lokal", "songs-zufall") === "1") el.zufall.setAttribute("aria-pressed", "true");
    var w = speicher("lokal", "songs-wiederholen");
    if (w === "alle" || w === "einer") wiederholen = w;
    setzeWiederholen();
  })();

  Promise.all([ladeOrdner(), ladeManifest()]).then(function (e) {
    var liste = zusammenfuehren(e[0], e[1]);
    if (liste === null) {
      status("Songliste konnte nicht geladen werden. Seite in ein paar Minuten neu laden.", true);
      return;
    }
    songs = liste;
    if (!songs.length) {
      status("Noch keine Songs. Audiodateien in den Ordner songs/ hochladen.");
      el.anzahl.textContent = "";
      return;
    }
    status("");
    zeichneListe();
    mische();
    var ziel = decodeURIComponent(location.hash.slice(1));
    var start = songs.findIndex(function (s) { return s.slug === ziel; });
    if (start >= 0) {
      lade(start);
      var li = $("song-" + songs[start].slug);
      if (li) li.scrollIntoView({ block: "center" });
    }
  });
})();
