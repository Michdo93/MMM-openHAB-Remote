# MMM-openHAB-Remote

A [MagicMirror²](https://magicmirror.builders) module without its own display: **openHAB 5 controls the mirror.** Switch the display on and off (e.g. by a presence sensor), change pages, show messages, dim, reload – and the mirror reports back to openHAB that it is running and when it was last touched.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-☕-yellow)](https://buymeacoffee.com/Michdo93)

![Screenshot](img/screenshot.png)
## Installation

```sh
cd ~/MagicMirror/modules
git clone https://github.com/Michdo93/MMM-openHAB-Remote.git
cd MMM-openHAB-Remote
npm install --omit=dev
```

Requirements: MagicMirror² 2.30 or newer, Node.js 18 or newer, openHAB 4 or 5.
The module talks to openHAB through [nodejs-openhab-rest-client](https://github.com/Michdo93/nodejs-openhab-rest-client):
commands go out as `sendCommand`, states arrive in real time via Server-Sent Events – no polling.

Create an API token in openHAB under *Profile → API Tokens*. Keep it out of shared configs,
e.g. `token: process.env.OPENHAB_TOKEN` in `config.js`.

## openHAB items

Copy [`openhab/magicmirror.items`](openhab/magicmirror.items) to `$OPENHAB_CONF/items/` or create the items in the UI:

| Role | Item type | Effect |
|---|---|---|
| `display` | Switch | `OFF` hides all modules (and runs `displayOffCommand`), `ON` shows them |
| `page` | String | shows only the modules of this page (see `pages`) |
| `message` | String | each command shows the text as an alert, also the same text twice |
| `brightness` | Dimmer | 0–100 % brightness of the whole mirror |
| `reload` | Switch | `ON` reloads the mirror |
| `online` | Switch | the mirror sets `ON` when it starts, `OFF` when MagicMirror stops |
| `touch` | DateTime / String | time of the last touch or click (throttled) |
| `profile` | String | current profile – both directions: the mirror reports it, a command from openHAB sends `CURRENT_PROFILE` (since 1.1.0) |
| `person` | String | recognized person(s) from `USERS_LOGIN`/`USERS_LOGOUT`, e.g. MMM-Face-Gesture; `noPerson` when nobody is there |
| `gesture` | String | last gesture from `GESTURE`, e.g. `SWIPE_LEFT` (use *received update* in rules) |
| `voice` | String | last spoken sentence from `VOICE_TEXT`, e.g. MMM-Voice-Offline |

## Configuration

```js
{
  module: "MMM-openHAB-Remote",
  config: {
    url: "http://openhab:8080",
    token: process.env.OPENHAB_TOKEN,
    items: {
      display: "Spiegel_Anzeige", page: "Spiegel_Seite", message: "Spiegel_Meldung",
      brightness: "Spiegel_Helligkeit", reload: "Spiegel_Neuladen",
      online: "Spiegel_Online", touch: "Spiegel_Beruehrung"
    },
    pages: {
      morgen: ["clock", "weather", "MMM-openHAB-QuickWatch"],
      haus: ["MMM-openHAB-Items", "MMM-openHAB-Floorplan"]
    },
    // optional: really switch the screen (Raspberry Pi OS Bookworm with Wayland)
    displayOnCommand: "wlr-randr --output HDMI-A-1 --on",
    displayOffCommand: "wlr-randr --output HDMI-A-1 --off"
  }
}
```

| Option | Default | Meaning |
|---|---|---|
| `url` | `http://localhost:8080` | openHAB base URL (a trailing `/rest/...` is ignored) |
| `token` | `""` | API token (recommended) |
| `username`, `password` | – | only without token |
| `items` | all `null` | item per role; leave out what you do not need |
| `pages` | `{}` | page name → module names or CSS classes |
| `alwaysVisible` | `["alert"]` | modules never hidden by `display` or `page` |
| `messageSeconds` | `10` | how long a message is shown |
| `touchThrottle` | `5` | seconds between two touch reports |
| `displayOnCommand`, `displayOffCommand` | `""` | shell commands for the screen (run by the node helper) |
| `applyDisplayOnStart` | `false` | run the display command for the current state at start |
| `noPerson` | `"niemand"` | value of the `person` item when nobody is in front of the mirror |
| `voiceInterpreter` | `false` | `true`: voice commands that no module understood (`VOICE_TEXT` with `command: null`) go to openHAB's human language interpreter |
| `interpreterId` | `"system"` | openHAB interpreter; `system` is the built-in one (de, en, fr, es) |
| `language` | `"de"` | language for the interpreter |
| `labelCorrection` | `true` | if openHAB does not know the thing, replace misheard words with the most similar item label and try again ("dicken Lampe" → "Deckenlampe") |
| `showAnswer` | `true` | show openHAB's answer ("Ok.", "Es gibt kein Objekt mit diesem Namen.") as an alert |

An empty page or a page not in `pages` shows all modules. Requires the default `alert` module for messages.

### Profiles, faces, gestures and voice (since 1.1.0)

Together with [MMM-ProfileSwitcher](https://github.com/tosti007/MMM-ProfileSwitcher), [MMM-Face-Gesture](https://github.com/Michdo93/MMM-Face-Gesture) and [MMM-Voice-Offline](https://github.com/Michdo93/MMM-Voice-Offline) the mirror becomes a personal control panel:

```js
items: { profile: "Spiegel_Profil", person: "Spiegel_Person", gesture: "Spiegel_Geste", voice: "Spiegel_Sprache" },
voiceInterpreter: true
```

* *"Hallo Spiegel, hier ist Anna"* → MMM-ProfileSwitcher shows Anna's modules → `Spiegel_Profil` = `anna` → an openHAB rule starts Anna's playlist and her light scene in the bathroom.
* *"Hallo Spiegel, schalte die Deckenlampe ein"* → no mirror module knows this sentence → openHAB's interpreter switches the item labelled *Deckenlampe* and answers "Ok.".
* An NFC tag or a presence rule in openHAB sends `Spiegel_Profil` = `ben` → the mirror switches to Ben's profile.

```
rule "Annas Profil"
when
    Item Spiegel_Profil changed to "anna"
then
    Bad_Licht_Szene.sendCommand("anna")
    Musik_Playlist.sendCommand("Annas Morgen")
end
```

### Switch items from other modules (since 1.2.0)

Any module can switch an openHAB item by sending a notification – no rule needed.
That makes gestures, voice commands or buttons work directly on your smart home:

```js
this.sendNotification("OPENHAB_COMMAND", { item: "Bad_Licht", command: "ON" });
this.sendNotification("OPENHAB_UPDATE",  { item: "Spiegel_Status", state: "bereit" });
```

With [MMM-Face-Gesture](https://github.com/Michdo93/MMM-Face-Gesture):

```js
gestureActions: {
  THUMBS_UP: { notification: "OPENHAB_COMMAND", payload: { item: "Wohnzimmer_Licht", command: "ON" } }
}
```

| Option | Default | Meaning |
|---|---|---|
| `commandItems` | `"*"` | items other modules may switch: `"*"` = all, or a list like `["Bad_Licht"]`, `[]` = none |

### Example rule (openHAB Rules DSL)

```
rule "Spiegel folgt Präsenz"
when
    Item Diele_Praesenz changed
then
    Spiegel_Anzeige.sendCommand(if (Diele_Praesenz.state == ON) ON else OFF)
end
```

## Tests

```sh
npm install
npm test                                              # unit tests
OPENHAB_URL=http://localhost:8080 OPENHAB_TOKEN=oh.… npm test   # plus a live test against openHAB
```

The live test expects [openHAB-Virtual-Smart-Home](https://github.com/Michdo93/openHAB-Virtual-Smart-Home).

## Related modules

[MMM-openHAB-Items](https://github.com/Michdo93/MMM-openHAB-Items) ·
[MMM-openHAB-Floorplan](https://github.com/Michdo93/MMM-openHAB-Floorplan) ·
[MMM-openHAB-QuickWatch](https://github.com/Michdo93/MMM-openHAB-QuickWatch) ·
[MMM-openHAB-Remote](https://github.com/Michdo93/MMM-openHAB-Remote) ·
[MMM-Face-Gesture](https://github.com/Michdo93/MMM-Face-Gesture) ·
[MMM-Voice-Offline](https://github.com/Michdo93/MMM-Voice-Offline) ·
for Node-RED: [node-red-contrib-openhab5](https://github.com/Michdo93/node-red-contrib-openhab5)

## Changelog

- **1.2.0** – `OPENHAB_COMMAND` / `OPENHAB_UPDATE`: other modules switch items directly (option `commandItems`); the interpreter's answer is also sent as `VOICE_ANSWER` `{ ok, text }` (MMM-Voice-Offline 1.1.0 shows it).
- **1.1.1** – voice sentences with conjugated verbs ("schaltet", "macht") are normalized before they go to the openHAB interpreter.
- **1.1.0** – profile, person, gesture and voice items; voice interpreter.
- **1.0.0** – first release.

## License

MIT – see [LICENSE](LICENSE).
