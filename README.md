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

An empty page or a page not in `pages` shows all modules. Requires the default `alert` module for messages.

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
for Node-RED: [node-red-contrib-openhab5](https://github.com/Michdo93/node-red-contrib-openhab5)

## License

MIT – see [LICENSE](LICENSE).
