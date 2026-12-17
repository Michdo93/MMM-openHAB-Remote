/* MMM-openHAB-Remote – node_helper
 * openHAB steuert den Spiegel (Anzeige, Seiten, Meldungen, Helligkeit, Neuladen),
 * der Spiegel meldet sich bei openHAB (online, Berührungen).
 */
const { exec } = require("child_process");
const NodeHelper = require("node_helper");
const Log = require("logger");
const { OpenHABBridge } = require("./openhab_bridge");

module.exports = NodeHelper.create({
  start () { this.instanzen = {}; },
  stop () {
    Object.values(this.instanzen).forEach((i) => {
      if (i.config.items.online) i.bridge.postUpdate(i.config.items.online, "OFF");
      i.bridge.stoppen();
    });
  },

  async socketNotificationReceived (notification, payload) {
    if (notification === "OH_START") await this.starten(payload.id, payload.config);
    if (notification === "OH_REPORT") {
      const i = this.instanzen[payload.id];
      if (!i) return;
      const item = i.config.items[payload.key];
      if (item) await i.bridge.postUpdate(item, payload.value);
    }
  },

  befehl (cmd) {
    if (!cmd) return;
    exec(cmd, (fehler, aus, err) => {
      if (fehler) Log.error(`MMM-openHAB-Remote: "${cmd}": ${err || fehler.message}`);
    });
  },

  async starten (id, config) {
    if (this.instanzen[id]) {
      // Seite neu geladen: wieder online melden und aktuellen Zustand anwenden
      const i = this.instanzen[id];
      if (config.items && config.items.online) await i.bridge.postUpdate(config.items.online, "ON");
      for (const [name, rolle] of Object.entries(i.rollen)) {
        if (rolle === "message" || rolle === "reload") continue;
        const item = await i.bridge.item(name);
        if (!item.error) this.anwenden(id, rolle, item.state, true);
      }
      return;
    }
    const bridge = new OpenHABBridge(config, Log);
    const instanz = { bridge, config, rollen: {} };
    this.instanzen[id] = instanz;
    const items = config.items || {};
    // Rollen: welches Item steuert was?
    const rollen = instanz.rollen;
    for (const rolle of ["display", "page", "message", "brightness", "reload"]) {
      if (items[rolle]) rollen[items[rolle]] = rolle;
    }
    // Startzustand holen und an den Spiegel geben
    for (const [name, rolle] of Object.entries(rollen)) {
      const i = await bridge.item(name);
      if (i.error) { Log.warn(`MMM-openHAB-Remote: ${name}: ${i.error}`); continue; }
      if (rolle !== "message" && rolle !== "reload") this.anwenden(id, rolle, i.state, true);
    }
    if (items.online) await bridge.postUpdate(items.online, "ON");

    // Meldung und Neuladen reagieren auf Befehle (auch zweimal derselbe Text),
    // alles andere auf Zustandsänderungen
    bridge.beobachten(Object.keys(rollen), (name, wert, alt, art) => {
      const rolle = rollen[name];
      const aufBefehl = rolle === "message" || rolle === "reload";
      if ((art === "command") === aufBefehl) this.anwenden(id, rolle, wert, false);
    }, (verbunden, text) => this.sendSocketNotification("OH_CONNECTION", { id, connected: verbunden, text }),
    ["statechanged", "command"]);
  },

  anwenden (id, rolle, wert, start) {
    const { config } = this.instanzen[id];
    if (wert === "NULL" || wert === "UNDEF") return;
    if (rolle === "display") {
      // optional: Bildschirm wirklich ein- und ausschalten (z. B. wlr-randr, vcgencmd, xset)
      if (!start || config.applyDisplayOnStart) this.befehl(wert === "ON" ? config.displayOnCommand : config.displayOffCommand);
    }
    if (rolle === "reload" && wert !== "ON") return;
    this.sendSocketNotification("OH_REMOTE", { id, role: rolle, value: wert });
  }
});
