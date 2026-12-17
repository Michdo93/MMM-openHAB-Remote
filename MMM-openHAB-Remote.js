/* MMM-openHAB-Remote
 * openHAB steuert den MagicMirror²: Anzeige an/aus (z. B. nach Präsenz),
 * Seiten wechseln, Meldungen einblenden, Helligkeit, Neuladen.
 * Der Spiegel meldet zurück, dass er läuft und wann er berührt wurde.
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
      touch: null        // DateTime oder String: Zeitpunkt der letzten Berührung
    },
    pages: {},           // { morgen: ["clock", "weather", "MMM-openHAB-Items"], … }
    alwaysVisible: ["alert"],
    messageSeconds: 10,
    touchThrottle: 5,    // Sekunden zwischen zwei Berührungsmeldungen
    displayOnCommand: "",
    displayOffCommand: "",
    applyDisplayOnStart: false
  },

  getTranslations () { return { de: "translations/de.json", en: "translations/en.json" }; },

  start () {
    this.angezeigt = true;
    this.seite = null;
    this.letzteBeruehrung = 0;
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
    if (!p || p.id !== this.identifier || notification !== "OH_REMOTE") return;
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
