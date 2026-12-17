/* openhab_bridge.js – gemeinsame Verbindung für die MMM-openHAB-Module
 * (läuft im node_helper, also in Node.js, nicht im Browser).
 * Hält je Modulinstanz einen Client und einen Ereignisstrom (SSE) und meldet
 * Zustandsänderungen über einen Rückruf. Bricht der Strom ab, wird er mit
 * wachsender Pause neu aufgebaut.
 */
const { OpenHABClient, Items, Events, iterSSEEvents } = require("nodejs-openhab-rest-client");

class OpenHABBridge {
  constructor (config, log) {
    this.config = config;
    this.log = log || console;
    const url = String(config.url || "http://localhost:8080").replace(/\/rest\/?.*$/, "").replace(/\/+$/, "");
    this.client = new OpenHABClient(url, config.username || null, config.password || null,
      config.token || null, config.timeout || 10);
    this.client.ready.catch(() => {});
    this.items = new Items(this.client);
    this.aktiv = false;
    this.strom = null;
  }

  /** Liest ein Item vollständig (Label, Typ, Zustand, Muster). */
  async item (name) {
    const i = await this.items.getItem(name);
    if (i && i.error) return { name, error: i.error };
    return {
      name: i.name,
      label: i.label || i.name,
      type: i.type,
      groupType: i.groupType || null,
      state: i.state,
      pattern: i.stateDescription && i.stateDescription.pattern ? i.stateDescription.pattern : "",
      readOnly: Boolean(i.stateDescription && i.stateDescription.readOnly),
      options: i.stateDescription && i.stateDescription.options ? i.stateDescription.options : [],
      members: Array.isArray(i.members) ? i.members.map((m) => m.name) : []
    };
  }

  /** Mitglieder einer Gruppe (rekursiv nur eine Ebene, Gruppen selbst ausgelassen). */
  async mitglieder (gruppe) {
    const g = await this.items.getItem(gruppe);
    if (!g || g.error || !Array.isArray(g.members)) return [];
    return g.members.filter((m) => !String(m.type).startsWith("Group")).map((m) => m.name);
  }

  sendCommand (name, wert) {
    return this.items.sendCommand(name, String(wert), "magicmirror");
  }

  postUpdate (name, wert) {
    return this.items.postUpdate(name, String(wert), "magicmirror");
  }

  /** Startet den Ereignisstrom; rueckruf(name, wert, alterWert, art) bei jeder Änderung.
   *  arten: "statechanged" (Standard) und/oder "command" */
  async beobachten (namen, rueckruf, statusRueckruf, arten = ["statechanged"]) {
    this.aktiv = true;
    const gesucht = new Set(namen);
    let pause = 1000;
    while (this.aktiv) {
      const themen = arten.map((a) => `openhab/items/*/${a}`).join(",");
      const strom = await new Events(this.client).getEvents(themen);
      if (!this.aktiv) { if (strom && strom.abort) strom.abort(); break; }
      if (strom && strom.error) {
        if (statusRueckruf) statusRueckruf(false, strom.error);
      } else {
        this.strom = strom;
        pause = 1000;
        if (statusRueckruf) statusRueckruf(true, "verbunden");
        try {
          for await (const e of iterSSEEvents(strom)) {
            const teile = e.topic.split("/");
            if (teile.length !== 4) continue; // Gruppenereignisse überspringen
            const name = teile[2];
            if (gesucht.size && !gesucht.has(name)) continue;
            rueckruf(name, e.payload.value, e.payload.oldValue, teile[3]);
          }
        } catch (fehler) {
          if (this.aktiv && statusRueckruf) statusRueckruf(false, fehler.message);
        }
      }
      if (!this.aktiv) break;
      await new Promise((r) => setTimeout(r, pause));
      pause = Math.min(pause * 2, 30000);
    }
  }

  stoppen () {
    this.aktiv = false;
    if (this.strom && this.strom.abort) this.strom.abort();
  }
}

/** Formatiert einen Zustand nach dem openHAB-Muster, z. B. "%.1f °C" oder "%d %%". */
function formatieren (zustand, muster) {
  if (zustand === null || zustand === undefined) return "";
  if (zustand === "NULL" || zustand === "UNDEF") return "–";
  if (!muster) return String(zustand);
  const zahl = parseFloat(String(zustand));
  const einheit = String(zustand).includes(" ") ? String(zustand).slice(String(zustand).indexOf(" ") + 1) : "";
  let text = muster.replace(/%unit%/g, einheit);
  const treffer = text.match(/%(?:1\$)?(\.(\d+))?([dfs])/);
  if (treffer) {
    let ersatz = String(zustand);
    if (treffer[3] === "f" && !Number.isNaN(zahl)) ersatz = zahl.toFixed(treffer[2] ? Number(treffer[2]) : 2);
    else if (treffer[3] === "d" && !Number.isNaN(zahl)) ersatz = String(Math.round(zahl));
    else if (treffer[3] === "s") ersatz = String(zustand);
    text = text.replace(treffer[0], ersatz);
  }
  return text.replace(/%%/g, "%").trim();
}

module.exports = { OpenHABBridge, formatieren };
