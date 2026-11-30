# Anleitung: Songs hinzufügen

Der Player liest den Ordner `songs/` selbst aus. Eine Datei hochladen genügt, eine Liste musst du nicht pflegen. Nach dem Commit dauert es etwa eine Minute, bis GitHub Pages die Datei ausliefert. Der Player merkt sich die Liste 2 Minuten pro Browser-Tab, ein neuer Tab zeigt neue Songs sofort.

## Song hochladen (im Browser)

1. Im Repo den Ordner `songs/` öffnen.
2. **Add file → Upload files**, Audiodatei hineinziehen.
3. **Commit changes** klicken. Fertig.

Über den Browser lädt GitHub höchstens **25 MB pro Datei** hoch. Größere Dateien (bis 100 MB) gehen nur mit Git oder GitHub Desktop.

## Dateinamen

Der Player zeigt keine Namen an und spielt immer zufällig. Dateinamen sind also nur für dich. Jeder Song läuft einmal, bevor neu gemischt wird.

## Formate

| Format | Empfehlung |
|---|---|
| MP3 (192–320 kbit/s) | läuft überall, erste Wahl |
| M4A / AAC | läuft überall, etwas kleiner bei gleicher Qualität |
| OGG / Opus | sehr klein, Safari auf älteren iPhones spielt es nicht |
| WAV, FLAC | verlustfrei, aber 5- bis 10-mal so groß. Nur wenn nötig |

Grobe Größe: Ein 4-Minuten-Song als MP3 mit 320 kbit/s hat etwa 9 MB, als WAV etwa 40 MB.

## Song aus dem Mix nehmen (optional)

Statt zu löschen kannst du einen Song in `songs.json` ausblenden:

```json
{
  "songs": [
    { "datei": "alt.mp3", "versteckt": true }
  ]
}
```

`datei` ist der Dateiname in `songs/`, exakt mit Endung und Leerzeichen. Die Datei bleibt öffentlich abrufbar. Ein Komma zu viel oder zu wenig macht die Datei ungültig, dann wird sie ignoriert.

## Song löschen

Datei in `songs/` öffnen, drei Punkte oben rechts → **Delete file** oder Stift → Name ändern. Achtung: Gelöschte Dateien bleiben im Git-Verlauf und belegen weiter Speicher (siehe unten).

## Grenzen

| Grenze | Wert |
|---|---|
| Upload im Browser | 25 MB pro Datei |
| Datei per Git | Warnung ab 50 MB, Sperre ab 100 MB |
| Repo-Größe | GitHub empfiehlt unter 1 GB, deutlich darüber kann GitHub nachfragen |
| GitHub Pages | Website höchstens 1 GB, 100 GB Übertragung pro Monat (weiches Limit) |
| Git LFS | Funktioniert **nicht** mit Pages. Pages liefert dann nur eine kleine Platzhalterdatei statt des Songs |
| Songliste per GitHub-API | 60 Abrufe pro Stunde je Besucher-IP, durch den Zwischenspeicher reicht das. Höchstens 1000 Dateien in `songs/` |

Faustregel: Mit MP3 passen etwa 100 Songs in 1 GB. Jede neue Fassung eines Songs zählt zusätzlich, weil Git alle Versionen aufhebt.

## Öffentlich heißt herunterladbar

Das Repo ist öffentlich. Wer die Adresse einer Datei kennt oder ins Repo schaut, kann jeden Song herunterladen, auch wenn der Player keine Namen und keinen Download-Knopf zeigt. Das passt zur Lizenz CC BY 4.0.

## Lizenz ändern

Alles im Repo steht unter CC BY 4.0 (`LICENSE`). Eine andere Lizenz gilt nur für künftige Uploads, bereits veröffentlichte Songs bleiben unter CC BY 4.0 nutzbar, weil die Lizenz unwiderruflich ist. Zum Wechseln `LICENSE` ersetzen und den Hinweis in `README.md` und im Fuß von `index.html` anpassen.

Lade nur Songs hoch, an denen du alle Rechte hast. Fremde Samples, Beats oder Gesangsspuren dürfen nur rein, wenn deren Lizenz eine Weitergabe unter CC BY erlaubt.
