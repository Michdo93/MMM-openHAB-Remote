const { test } = require("node:test");
const assert = require("node:assert");
const { korrigieren, verbAngleichen } = require("../labels");

const L = ["Deckenlampe", "Steckdose Stehlampe", "Lichter an", "Luftentfeuchter", "Waschmaschine"];

test("Erkennungsfehler werden durch das ähnlichste Label ersetzt", () => {
  assert.strictEqual(korrigieren("schalte die dicken Lampe ein", L), "schalte die deckenlampe ein");
  assert.strictEqual(korrigieren("starte die Wasch Maschine", L), "starte die waschmaschine");
  assert.strictEqual(korrigieren("schalte den Luft endfeuchter ein", L), "schalte den luftentfeuchter ein");
});

test("Richtige oder fremde Sätze bleiben unverändert", () => {
  assert.strictEqual(korrigieren("schalte die Deckenlampe ein", L), null);
  assert.strictEqual(korrigieren("wie spät ist es", L), null);
});

test("Verbformen für openHABs Interpreter angleichen", () => {
  assert.strictEqual(verbAngleichen("Schaltet die Deckenlampe ein."), "schalte die deckenlampe ein");
  assert.strictEqual(verbAngleichen("mache das Licht an"), "mach das licht an");
  assert.strictEqual(verbAngleichen("schalte die Deckenlampe ein"), null);
  assert.strictEqual(verbAngleichen("wie spät ist es"), null);
});
