# Kleurenbus

Een kleurenpuzzel met bussen voor jonge kinderen (vanaf ongeveer 6 jaar), als PWA.

Tik op een bus om hem uit de parkeerplaats te laten rijden. De mensjes in de rij stappen in
de bus met hun eigen kleur. Als de bus vol is, rijdt hij weg.

- 60 levels die rustig moeilijker worden
- Je kunt niet verliezen: zit je vast, dan krijg je een extra vak (tot 7)
- Hint na een paar seconden niets doen, of via het lampje
- Kleur én vormpje op elke bus, geluidjes, werkt offline
- Geen reclame, geen aankopen, geen account

Spelen: https://hopeisdope.github.io/Kleurenbus/

## Bestanden

- `index.html`: het hele spel (canvas + JavaScript, geen build-stap)
- `sw.js`: service worker voor offline spelen; verhoog `VERSION` als je bestanden wijzigt
- `stats.js`: speelstatistiek voor de ouder. Alleen op de live site gaan anonieme speeltijd per
  blok van 10 levels en de tellers (gestart, gehaald, extra vak) naar de eigen Home Assistant van
  de ouder (Nabu Casa-webhook); geen naam of ID, nooit onder automatisering. Gegenereerd uit
  `src/play-stats.ts` van DozenDoolhof; zelfde module als in LuMi2d en RekenWereld. De
  webhook-URL is noodgedwongen openbaar (HA controleert en begrenst; bij misbruik roteren).
- `manifest.webmanifest` en de `icon-*.png`: installeren op het beginscherm
