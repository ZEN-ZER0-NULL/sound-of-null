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

Hier liegen die Songs von **ZEN-ZER0-NULL**, zusammen mit einem eigenen Webplayer. Keine Playlist, keine Titel, kein Ablenken: Play drücken, zuhören. Die Songs laufen immer in zufälliger Reihenfolge, im Hintergrund zoomt das Bild langsam, Licht atmet, Funken steigen auf und Wellen ziehen vorbei. Nach ein paar Sekunden ohne Eingabe blendet die Bedienung aus.

## Der Player

| | |
|---|---|
| **Play / Pause** | großer Knopf in der Mitte oder `Leertaste` |
| **Weiter** | nächster zufälliger Song, oder `→` |
| **Lautstärke** | Regler darunter, wird gemerkt |
| **Handy** | Steuerung auch über Sperrbildschirm und Kopfhörertasten |
| **Regen** | leises Regenrauschen dazuschalten, läuft auch ohne Musik |
| **Sleeptimer** | Mond antippen: 15, 30, 60 oder 90 Minuten, danach wird es leiser und stoppt |
| **Animationen** | Zoom, Lichtpunkte, atmendes Licht und Wellen einzeln an- und ausschaltbar, die Wahl wird gemerkt |

Jeder Song läuft einmal, bevor neu gemischt wird. Gebaut aus einfachem HTML, CSS und JavaScript, ohne Abhängigkeiten, ohne Tracking und ohne Build-Schritt. Gehostet auf GitHub Pages.

## Songs hinzufügen

1. Den Ordner [`songs/`](songs/) öffnen.
2. **Add file → Upload files** und die Audiodatei hineinziehen.
3. **Commit changes**. Etwa eine Minute später ist der Song im Zufallsmix.

Dateinamen sind egal, sie werden im Player nicht angezeigt. Formate und Grenzen stehen in der [Anleitung](ANLEITUNG.md).

## Aufbau

```
sound-of-null/
├── index.html      Webplayer
├── assets/         Aussehen, Player-Logik mit Wellen, Icon, Banner
├── klang/         Regenrauschen (selbst erzeugt, frei nutzbar)
├── songs/          die Songs (mp3, m4a, ogg, wav, flac)
├── songs.json      optional: Songs aus dem Mix nehmen
└── ANLEITUNG.md    alles zum Pflegen
```

## Lizenz

Alle Songs und der Player stehen unter **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de)** ([Volltext](LICENSE)). Du darfst sie anhören, teilen, remixen, in eigenen Projekten und Videos verwenden, auch kommerziell. Einzige Bedingung: Nenne den Urheber.

So geht die Namensnennung:

> „Songtitel“ von ZEN-ZER0-NULL, https://zen-zer0-null.github.io/sound-of-null/, lizenziert unter CC BY 4.0. Bei Änderungen zusätzlich: „bearbeitet“.
