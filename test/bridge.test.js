// Tests für openhab_bridge.js: Formatierung ohne openHAB, Verbindung mit openHAB
// (nur wenn OPENHAB_URL und OPENHAB_TOKEN gesetzt sind; erwartet openHAB-Virtual-Smart-Home)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { OpenHABBridge, formatieren } = require("../openhab_bridge");

test("formatieren nach openHAB-Muster", () => {
  assert.equal(formatieren("21.53 °C", "%.1f °C"), "21.5 °C");
  assert.equal(formatieren("55", "%d %%"), "55 %");
  assert.equal(formatieren("21.5 °C", "%.1f %unit%"), "21.5 °C");
  assert.equal(formatieren("1013.2 hPa", "%.0f hPa"), "1013 hPa");
  assert.equal(formatieren("Kerze", "%s"), "Kerze");
  assert.equal(formatieren("ON", ""), "ON");
  assert.equal(formatieren("NULL", "%s"), "–");
});

const mitOpenHAB = process.env.OPENHAB_URL && process.env.OPENHAB_TOKEN;

test("Item lesen, Gruppe auflösen, Änderung per SSE empfangen", { skip: !mitOpenHAB }, async () => {
  const bridge = new OpenHABBridge({ url: process.env.OPENHAB_URL, token: process.env.OPENHAB_TOKEN });
  const item = await bridge.item("Wohnzimmer_Deckenlampe_Schalter");
  assert.equal(item.type, "Switch");
  assert.ok((await bridge.mitglieder("gVH_Fenster")).includes("Wohnzimmer_Fenster_Kontakt"));
  assert.match((await bridge.item("Gibt_es_nicht")).error, /not found|nicht/i);
  await bridge.sendCommand("Wohnzimmer_Deckenlampe_Schalter", "OFF");
  await new Promise((r) => setTimeout(r, 500));
  const empfangen = new Promise((ok) => {
    bridge.beobachten(["Wohnzimmer_Deckenlampe_Schalter"], (name, wert, alt, art) => ok({ name, wert, alt, art }));
  });
  await new Promise((r) => setTimeout(r, 1000));
  await bridge.sendCommand("Wohnzimmer_Deckenlampe_Schalter", "ON");
  const e = await empfangen;
  bridge.stoppen();
  assert.deepEqual(e, { name: "Wohnzimmer_Deckenlampe_Schalter", wert: "ON", alt: "OFF", art: "statechanged" });
});
