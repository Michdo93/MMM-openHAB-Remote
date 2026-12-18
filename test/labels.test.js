const { test } = require("node:test");
const assert = require("node:assert");
const { korrigieren } = require("../labels");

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
