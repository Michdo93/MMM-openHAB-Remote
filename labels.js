/* MMM-openHAB-Remote – Erkennungsfehler mit den Item-Labels aus openHAB ausgleichen.
 * Whisper schreibt z. B. "dicken Lampe" statt "Deckenlampe". Bevor der Satz noch einmal an
 * openHABs Interpreter geht, werden ein bis drei Wörter durch das ähnlichste Label ersetzt.
 */
function normal (s) {
  return String(s).toLowerCase().replace(/ß/g, "ss").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

function aehnlichkeit (a, b) {
  const z = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let links = i, diag = i - 1;
    for (let j = 1; j <= b.length; j++) {
      const oben = z[j];
      z[j] = Math.min(oben + 1, links + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = oben; links = z[j];
    }
  }
  return 1 - z[b.length] / Math.max(a.length, b.length, 1);
}

/* openHABs eingebauter Interpreter versteht nur bestimmte Verbformen ("schalte", "mach").
 * Whisper schreibt aber oft "schaltet" oder "mache". Liefert den angeglichenen Satz oder null. */
const VERBEN = { schaltet: "schalte", schalten: "schalte", schalt: "schalte",
  macht: "mach", mache: "mach", machen: "mach" };
function verbAngleichen (text) {
  const woerter = normal(text).split(" ");
  if (!VERBEN[woerter[0]]) return null;
  woerter[0] = VERBEN[woerter[0]];
  return woerter.join(" ");
}

/* Liefert den korrigierten Satz oder null, wenn nichts Passendes gefunden wurde. */
function korrigieren (text, labels, schwelle = 0.75) {
  const woerter = normal(text).split(" ");
  const kandidaten = [...new Set(labels.map(normal).filter((l) => l.length >= 4))];
  let best = null;
  for (let laenge = 1; laenge <= 3; laenge++) {
    for (let s = 0; s + laenge <= woerter.length; s++) {
      const stueck = woerter.slice(s, s + laenge);
      if (stueck.some((w) => kandidaten.includes(w))) continue;   // schon richtig geschrieben
      for (const label of kandidaten) {
        // zusammengeschrieben und getrennt vergleichen ("dicken lampe" ↔ "deckenlampe")
        const wert = Math.max(aehnlichkeit(stueck.join(""), label.replace(/ /g, "")),
          aehnlichkeit(stueck.join(" "), label));
        if (wert >= schwelle && (wert < 1 || laenge > 1) && (!best || wert > best.wert)) best = { wert, s, laenge, label };
      }
    }
  }
  if (!best) return null;
  woerter.splice(best.s, best.laenge, best.label);
  return woerter.join(" ");
}

module.exports = { korrigieren, verbAngleichen, aehnlichkeit, normal };
