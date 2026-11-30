<p align="center">
  <img src="assets/banner.svg" alt="Sound of Null – Songs von ZEN-ZER0-NULL" width="100%">
</p>

<p align="center">
  <a href="https://zen-zer0-null.github.io/sound-of-null/"><b>▶ Jetzt anhören</b></a>
  &nbsp;·&nbsp;
  <a href="songs/">Songordner</a>
  &nbsp;·&nbsp;
  <a href="ANLEITUNG.md">Anleitung</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/ZEN-ZER0-NULL">Profil</a>
</p>

---

Hier liegen die Songs von **ZEN-ZER0-NULL**, zusammen mit einem eigenen Webplayer. Der Player läuft direkt im Browser, am Rechner wie am Handy, ohne App und ohne Anmeldung.

## Der Player

| | |
|---|---|
| **Playlist** | Alle Songs auf einen Blick, Direktlink zu jedem einzelnen |
| **Steuerung** | Zufall, Wiederholen, Lautstärke, Vor- und Zurückspulen |
| **Handy** | Steuerung über Sperrbildschirm und Kopfhörertasten |
| **Tastatur** | `Leertaste` Play/Pause · `←` `→` 5 s spulen · `Shift` + `←` `→` Song wechseln · `S` Zufall · `R` Wiederholen |

Gebaut aus einfachem HTML, CSS und JavaScript, ohne Abhängigkeiten, ohne Tracking und ohne Build-Schritt. Gehostet auf GitHub Pages.

## Songs hinzufügen

1. Den Ordner [`songs/`](songs/) öffnen.
2. **Add file → Upload files** und die Audiodatei hineinziehen.
3. **Commit changes**. Etwa eine Minute später ist der Song im Player.

Die Reihenfolge ergibt sich aus dem Dateinamen: `01 - Titel.mp3`, `02 - Titel.mp3` und so weiter. Ein Bild mit gleichem Namen (`01 - Titel.jpg`) wird zum Cover. Formate, eigene Titel und Grenzen stehen in der [Anleitung](ANLEITUNG.md).

## Aufbau

```
sound-of-null/
├── index.html      Webplayer
├── assets/         Aussehen, Player-Logik, Icon, Banner
├── songs/          die Songs (mp3, m4a, ogg, wav, flac) und Cover
├── songs.json      optional: Titel, Notizen, ausgeblendete Songs
└── ANLEITUNG.md    alles zum Pflegen
```

## Lizenz

Alle Songs und der Player stehen unter **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de)** ([Volltext](LICENSE)). Du darfst sie anhören, teilen, remixen, in eigenen Projekten und Videos verwenden, auch kommerziell. Einzige Bedingung: Nenne den Urheber.

So geht die Namensnennung:

> „Songtitel“ von ZEN-ZER0-NULL, https://zen-zer0-null.github.io/sound-of-null/, lizenziert unter CC BY 4.0. Bei Änderungen zusätzlich: „bearbeitet“.
