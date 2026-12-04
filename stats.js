// Speelstatistiek voor de ouder (Kleurenbus). Gegenereerd uit src/play-stats.ts van DozenDoolhof
// (daar unit-getest) met tsc, met Nederlands commentaar; zelfde logica als in DozenDoolhof, LuMi2d
// en RekenWereld. Pas het TS-bestand aan en genereer opnieuw, niet dit bestand met de hand.
// Gebruik: window.PlayStats.start('kleurenbus', 'kleurenbus.playstats') -> { setPart, count, flush }.
(function () {
  'use strict';
  /**
   * Speelstatistiek voor de ouder: actieve speeltijd, sessies en een paar tellers, verstuurd naar
   * de eigen Home Assistant van de ouder als het scherm verdwijnt. Hetzelfde bestand staat in elk
   * spel (DozenDoolhof, Kleurenbus, LuMi2d, RekenWereld); alleen commentaar en spelnaam verschillen.
   *
   * - Actieve tijd: de tijd tussen twee aanrakingen of toetsen telt alleen als het gat hoogstens
   *   `IDLE_MS` is; een langer gat telt niet. Verborgen tijd telt nooit.
   * - Een sessie begint als het scherm zichtbaar wordt na meer dan `SESSION_GAP_MS` stilte.
   * - Tijd per onderdeel (`setPart`) en gebeurtenissen per teller (`count`); sleutels `[a-z0-9_]`.
   * - Eén `navigator.sendBeacon` per verbergen, form-encoded (geen CORS-preflight). De buffer gaat
   *   pas leeg als de browser de beacon aanneemt; aangenomen is niet afgeleverd, dus een beacon die
   *   onderweg verloren gaat (offline, HA uit) is weg. Niets telt ooit dubbel.
   * - Alleen actief op de live site en nooit onder automatisering (`navigator.webdriver`): dev,
   *   preview en tests bereiken de echte webhook nooit. Gooit nooit.
   * - Geen namen of ID's: het apparaat is de schermmaat afgerond op 10 px, plus app of browser.
   */
  /** Nabu Casa-cloudhook van de Home Assistant van de ouder. Noodgedwongen openbaar; HA controleert. */
  const PLAY_STATS_URL = 'https://hooks.nabu.casa/gAAAAABrEybDJ3Ftz9OA1BdYAGs5kuK_CSJTYibO9K_NOL27ikidIt4xmn5OwetejUolCjAsYz86yK5gcnHY8LOiRDBIDVN3pWVVUhndkZjSbeZHqtyhP6KZToWfLpxo_qsO7ZK2m0qdQNCUVXJxuWzCSiOTsAfAygdUi6bb5vQoL8dwWrhaOIY=';
  const PLAY_STATS_HOST = 'hopeisdope.github.io';
  const IDLE_MS = 3 * 60000;
  const SESSION_GAP_MS = 10 * 60000;
  /** Hoogstens zoveel onderdelen en tellers; extra sleutels vervallen. */
  const MAX_KEYS = 12;
  /** Eén beacon meldt nooit meer dan dit (HA begrenst ook). */
  const MAX_MINUTES = 240;
  const SAVE_EVERY_MS = 15000;
  const KEY = /^[a-z0-9_]{1,24}$/;
  const NO_PLAY_STATS = { setPart() { }, count() { }, flush() { } };
  function emptyRecord(lastSeen = 0) {
      return { v: 1, ms: 0, parts: {}, sessions: 0, counts: {}, lastSeen };
  }
  function cleanMap(value) {
      const out = {};
      if (typeof value !== 'object' || value === null)
          return out;
      for (const [key, n] of Object.entries(value)) {
          if (Object.keys(out).length >= MAX_KEYS)
              break;
          if (KEY.test(key) && typeof n === 'number' && Number.isFinite(n) && n > 0)
              out[key] = n;
      }
      return out;
  }
  /** Leest een bewaard record voorzichtig in: alles wat vreemd is wordt een leeg record. */
  function parseRecord(text) {
      if (!text)
          return emptyRecord();
      try {
          const raw = JSON.parse(text);
          if (!raw || raw.v !== 1)
              return emptyRecord();
          const num = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
          return {
              v: 1,
              ms: num(raw.ms),
              parts: cleanMap(raw.parts),
              sessions: Math.floor(num(raw.sessions)),
              counts: cleanMap(raw.counts),
              lastSeen: num(raw.lastSeen),
          };
      }
      catch {
          return emptyRecord();
      }
  }
  function addTo(map, key, amount) {
      var _a;
      if (map[key] === undefined && Object.keys(map).length >= MAX_KEYS)
          return;
      map[key] = ((_a = map[key]) !== null && _a !== void 0 ? _a : 0) + amount;
  }
  const minutes = (ms) => (ms / 60000).toFixed(1);
  class PlayStats {
      constructor(game, env) {
          this.game = game;
          this.env = env;
          this.part = 'start';
          /** Laatste activiteit terwijl zichtbaar; null als verborgen. */
          this.last = null;
          this.lastSave = 0;
          this.record = parseRecord(this.safe(() => env.load(), null));
      }
      /** Scherm zichtbaar: eerst een restant opnieuw proberen, dan misschien een nieuwe sessie. */
      show() {
          if (this.last !== null)
              return;
          this.flush();
          const now = this.env.now();
          if (now - this.record.lastSeen > SESSION_GAP_MS)
              this.record.sessions += 1;
          this.record.lastSeen = now;
          this.last = now;
          this.store(now);
      }
      /** Een aanraking of toets. */
      activity() {
          if (this.last === null)
              return;
          const now = this.env.now();
          // Scherm bleef aan terwijl niemand speelde: terugkomen is een nieuwe sessie.
          if (now - this.record.lastSeen > SESSION_GAP_MS)
              this.record.sessions += 1;
          this.accrue(now);
          if (now - this.lastSave >= SAVE_EVERY_MS)
              this.store(now);
      }
      /** Scherm weg: lopende interval afsluiten, bewaren en versturen. */
      hide() {
          if (this.last === null)
              return;
          const now = this.env.now();
          this.accrue(now);
          this.last = null;
          this.store(now);
          this.flush();
      }
      setPart(name) {
          if (!KEY.test(name) || name === this.part)
              return;
          if (this.last !== null)
              this.accrue(this.env.now());
          this.part = name;
      }
      count(name) {
          if (!KEY.test(name))
              return;
          addTo(this.record.counts, name, 1);
          this.store(this.env.now());
      }
      /** Verstuurt de buffer; leegt hem alleen als de beacon is aangenomen. */
      flush() {
          const body = this.body();
          if (!body)
              return;
          if (!this.safe(() => this.env.send(body), false))
              return;
          this.record = emptyRecord(this.record.lastSeen);
          this.store(this.env.now());
      }
      /** De form-body van de volgende beacon, of null als er niets te melden is. */
      body() {
          const { ms, sessions, counts, parts } = this.record;
          const hasCounts = Object.keys(counts).length > 0;
          if (ms < 6000 && sessions === 0 && !hasCounts)
              return null;
          const partList = Object.entries(parts)
              .filter(([, partMs]) => partMs >= 6000)
              .map(([key, partMs]) => `${key}:${minutes(partMs)}`);
          return new URLSearchParams({
              game: this.game,
              device: this.env.device,
              mode: this.env.mode,
              minutes: minutes(Math.min(ms, MAX_MINUTES * 60000)),
              sessions: String(sessions),
              parts: partList.join(','),
              counts: Object.entries(counts)
                  .map(([key, n]) => `${key}:${n}`)
                  .join(','),
          });
      }
      accrue(now) {
          if (this.last === null)
              return;
          const gap = now - this.last;
          if (gap > 0 && gap <= IDLE_MS) {
              this.record.ms += gap;
              addTo(this.record.parts, this.part, gap);
          }
          this.last = now;
          this.record.lastSeen = now;
      }
      store(now) {
          this.lastSave = now;
          this.safe(() => this.env.save(JSON.stringify(this.record)), undefined);
      }
      safe(fn, fallback) {
          try {
              return fn();
          }
          catch {
              return fallback;
          }
      }
  }
  /** Schermmaat afgerond op 10 px, korte zijde eerst; geen namen of ID's. */
  function deviceLabel(width, height) {
      const round = (n) => Math.round(n / 10) * 10;
      return `${round(Math.min(width, height))}x${round(Math.max(width, height))}`;
  }
  /**
   * Koppelt de speelstatistiek aan de browser. Geeft `NO_PLAY_STATS` buiten de live site, onder
   * automatisering, of als er iets ontbreekt.
   */
  function startPlayStats(game, storageKey) {
      try {
          if (location.hostname !== PLAY_STATS_HOST || navigator.webdriver)
              return NO_PLAY_STATS;
          if (typeof navigator.sendBeacon !== 'function')
              return NO_PLAY_STATS;
          const standalone = window.matchMedia('(display-mode: standalone)').matches ||
              navigator.standalone === true;
          const stats = new PlayStats(game, {
              now: () => Date.now(),
              load: () => localStorage.getItem(storageKey),
              save: (value) => localStorage.setItem(storageKey, value),
              send: (body) => navigator.sendBeacon(PLAY_STATS_URL, body),
              device: deviceLabel(screen.width, screen.height),
              mode: standalone ? 'app' : 'browser',
          });
          const onActivity = () => stats.activity();
          for (const type of ['pointerdown', 'keydown']) {
              window.addEventListener(type, onActivity, { capture: true, passive: true });
          }
          document.addEventListener('visibilitychange', () => {
              if (document.hidden)
                  stats.hide();
              else
                  stats.show();
          });
          window.addEventListener('pagehide', () => stats.hide());
          window.addEventListener('pageshow', () => {
              if (!document.hidden)
                  stats.show();
          });
          if (!document.hidden)
              stats.show();
          return stats;
      }
      catch {
          return NO_PLAY_STATS;
      }
  }
  window.PlayStats = { start: startPlayStats, NONE: NO_PLAY_STATS };
})();
