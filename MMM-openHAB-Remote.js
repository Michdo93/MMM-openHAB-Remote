/* global Module, Log, MM */
/* MMM-openHAB-Remote
 * openHAB steuert den MagicMirror²: Anzeige an/aus (z. B. nach Präsenz),
 * Seiten wechseln, Meldungen einblenden, Helligkeit, Neuladen.
 * Der Spiegel meldet zurück, dass er läuft und wann er berührt wurde.
 * Ab 1.1.0 auch: Profil (beide Richtungen), erkannte Person, Geste und Sprachbefehl –
 * passend zu MMM-ProfileSwitcher, MMM-Face-Gesture und MMM-Voice-Offline.
 * Ab 1.2.0: andere Module schalten Items mit OPENHAB_COMMAND / OPENHAB_UPDATE.
 */
Module.register("MMM-openHAB-Remote", {
  defaults: {
    url: "http://localhost:8080",
    token: "",
    items: {
      display: null,     // Switch: ON = Module zeigen, OFF = alles ausblenden
      page: null,        // String: Name einer Seite aus "pages"
      message: null,     // String: Text wird als Meldung eingeblendet
      brightness: null,  // Dimmer: 0–100 %
      reload: null,      // Switch: ON lädt den Spiegel neu
      online: null,      // Switch: der Spiegel meldet ON beim Start, OFF beim Beenden
      touch: null,       // DateTime oder String: Zeitpunkt der letzten Berührung
      profile: null,     // String: aktuelles Profil – openHAB kann es auch setzen
      person: null,      // String: erkannte Person(en) (USERS_LOGIN/USERS_LOGOUT)
      gesture: null,     // String: letzte Geste (GESTURE)
      voice: null        // String: letzter Sprachbefehl (VOICE_TEXT)
    },
    pages: {},           // { morgen: ["clock", "weather", "MMM-openHAB-Items"], … }
    alwaysVisible: ["alert"],
    messageSeconds: 10,
    touchThrottle: 5,    // Sekunden zwischen zwei Berührungsmeldungen
    displayOnCommand: "",
    displayOffCommand: "",
    applyDisplayOnStart: false,
    noPerson: "niemand",       // Wert des person-Items, wenn niemand da ist
    voiceInterpreter: false,   // true: nicht erkannte Sprachbefehle an openHAB schicken
    interpreterId: "system",   // openHABs eingebauter Interpreter versteht de, en, fr, es
    labelCorrection: true,     // Erkennungsfehler mit den Item-Labels ausgleichen
    language: "de",
    showAnswer: true,          // Antwort von openHAB als Meldung zeigen
    // Andere Module (Gesten, Sprache, Tasten …) dürfen über die Notifications
    // OPENHAB_COMMAND / OPENHAB_UPDATE Items schalten. "*" = alle Items, [] = keine
    commandItems: "*"
  },

  getTranslations () { return { de: "translations/de.json", en: "translations/en.json" }; },

  start () {
    this.angezeigt = true;
    this.seite = null;
    this.letzteBeruehrung = 0;
    this.profil = null;
    this.personen = new Set();
    this.sendSocketNotification("OH_START", { id: this.identifier, config: this.config });
    if (this.config.items.touch) {
      const melden = () => {
        const jetzt = Date.now();
        if (jetzt - this.letzteBeruehrung < this.config.touchThrottle * 1000) return;
        this.letzteBeruehrung = jetzt;
        this.sendSocketNotification("OH_REPORT", { id: this.identifier, key: "touch", value: new Date().toISOString() });
      };
      document.addEventListener("click", melden, true);
      document.addEventListener("touchstart", melden, true);
    }
  },

  melden (key, value) {
    if (this.config.items[key]) this.sendSocketNotification("OH_REPORT", { id: this.identifier, key, value: String(value) });
  },

  notificationReceived (notification, payload) {
    if (notification === "CHANGED_PROFILE" || notification === "CURRENT_PROFILE") {
      // MMM-ProfileSwitcher sendet { to: "anna" }, andere Module nur "anna"
      const profil = payload && typeof payload === "object" ? payload.to : payload;
      if (profil && profil !== this.profil) { this.profil = profil; this.melden("profile", profil); }
    } else if (notification === "USERS_LOGIN") {
      (payload || []).forEach((n) => this.personen.add(n));
      this.melden("person", [...this.personen].join(","));
    } else if (notification === "USERS_LOGOUT") {
      (payload || []).forEach((n) => this.personen.delete(n));
      this.melden("person", this.personen.size ? [...this.personen].join(",") : this.config.noPerson);
    } else if ((notification === "OPENHAB_COMMAND" || notification === "OPENHAB_UPDATE") && payload) {
      // { item: "Bad_Licht", command: "ON" } bzw. { item: "…", state: "…" }
      const erlaubt = this.config.commandItems === "*" ||
        (Array.isArray(this.config.commandItems) && this.config.commandItems.includes(payload.item));
      const wert = notification === "OPENHAB_COMMAND" ? payload.command : payload.state;
      if (!payload.item || wert === undefined) return;
      if (!erlaubt) { Log.warn(`${this.name}: ${payload.item} steht nicht in commandItems`); return; }
      this.sendSocketNotification("OH_SEND", { id: this.identifier, item: payload.item, value: wert,
        update: notification === "OPENHAB_UPDATE" });
    } else if (notification === "GESTURE" && payload) {
      this.melden("gesture", payload.name);
    } else if (notification === "VOICE_TEXT" && payload) {
      this.melden("voice", payload.original || payload.text);
      if (this.config.voiceInterpreter && !payload.command) {
        this.sendSocketNotification("OH_INTERPRET", { id: this.identifier, text: payload.text });
      }
    }
  },

  // Dieses Modul zeigt nichts an
  getDom () { return document.createElement("div"); },

  module_sichtbar (m) {
    if (m === this || this.config.alwaysVisible.includes(m.name)) return true;
    if (!this.angezeigt) return false;
    if (!this.seite || !this.config.pages[this.seite]) return true;
    const seite = this.config.pages[this.seite];
    return seite.includes(m.name) || (m.data.classes || "").split(" ").some((c) => seite.includes(c));
  },

  aktualisieren () {
    MM.getModules().enumerate((m) => {
      if (this.module_sichtbar(m)) m.show(600, () => {}, { lockString: this.identifier });
      else m.hide(600, () => {}, { lockString: this.identifier });
    });
  },

  socketNotificationReceived (notification, p) {
    if (!p || p.id !== this.identifier) return;
    if (notification === "OH_ANSWER") {
      // Für MMM-Voice-Offline (Feedback in der Bildmitte) und andere Module
      this.sendNotification("VOICE_ANSWER", { ok: !!p.ok, text: p.text, source: "openHAB" });
      if (this.config.showAnswer && p.text) {
        this.sendNotification("SHOW_ALERT", { type: "notification", title: "openHAB", message: p.text,
          timer: this.config.messageSeconds * 1000 });
      }
      return;
    }
    if (notification !== "OH_REMOTE") return;
    if (p.role === "profile" && p.value && p.value !== this.profil) {
      this.profil = p.value;
      this.sendNotification("CURRENT_PROFILE", p.value);
    }
    if (p.role === "display") { this.angezeigt = p.value === "ON"; this.aktualisieren(); }
    if (p.role === "page") { this.seite = p.value || null; this.aktualisieren(); }
    if (p.role === "brightness") {
      const prozent = Math.max(0, Math.min(100, parseFloat(p.value)));
      if (!Number.isNaN(prozent)) document.body.style.filter = `brightness(${prozent / 100})`;
    }
    if (p.role === "message" && p.value) {
      this.sendNotification("SHOW_ALERT", { type: "notification", title: "openHAB",
        message: p.value, timer: this.config.messageSeconds * 1000 });
    }
    if (p.role === "reload") window.location.reload();
  }
});
