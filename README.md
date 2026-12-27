# MMM-Webuntis

> ⚠️ **Disclaimer / Haftungsausschluss**:
>
> **English:** This project is **not** an official Untis product and is not affiliated with, endorsed by, or supported by Untis GmbH or any of its subsidiaries. WebUntis is a registered trademark of Untis GmbH. The software is provided without warranty, including accuracy, completeness, or error-free operation of displayed WebUntis data. Use is at your own risk.
>
> **Deutsch:** Dieses Projekt ist **kein** offizielles Untis-Produkt und steht in **keiner** Verbindung zu Untis GmbH oder deren Tochtergesellschaften; es wird nicht von Untis unterstützt oder empfohlen. WebUntis ist eine eingetragene Marke der Untis GmbH. Die Software wird ohne Gewähr bereitgestellt; insbesondere wird keine Haftung für Fehlerfreiheit sowie für Vollständigkeit, Aktualität oder Richtigkeit der angezeigten WebUntis-Daten übernommen. Die Nutzung erfolgt auf eigene Gefahr.

> ⚠️ **Important Notice**:
>
> This project contains substantial AI-generated code. Review, test, and audit all files, web UI, and documentation before using it in production or safety-relevant contexts. Treat defaults and generated logic as untrusted until verified.

A MagicMirror² module that displays WebUntis timetables, exams, homework, absences, and messages of day.

## Requirements

- Node.js `>=22.22.2 <23` or `>=24`, the same range as MagicMirror² 2.38 (`engines` in `package.json`)

Older Node versions have shown authentication and runtime failures in real-world setups, especially around the module's native HTTP stack. If direct login or QR login suddenly stops working, update Node first and then run `npm ci --omit=dev` again.

## Installation

```bash
cd ~/MagicMirror/modules
git clone --recurse-submodules https://github.com/HeikoGr/MMM-Webuntis
cd MMM-Webuntis
npm ci --omit=dev
```

The module depends on the `lib/mmm-shared` git submodule. `npm ci` normally fetches it for you, but
cloning with `--recurse-submodules` makes that explicit. If the module fails to start with a
`Cannot find module './lib/mmm-shared/mmm-shared'` error, run:

```bash
git submodule update --init --recursive
```

## Update

```bash
cd ~/MagicMirror/modules/MMM-Webuntis
git pull --recurse-submodules
npm ci --omit=dev
```

### Switching From `master` to `main`

The default branch is now called `main`. If you installed the module before the rename, your copy
still follows `master`. It keeps getting updates for now, but the module shows a hint on the mirror
until you switch once:

```bash
cd ~/MagicMirror/modules/MMM-Webuntis
git remote set-branches origin main
git fetch origin
git switch main
```

Restart MagicMirror afterwards.

## Configuration

A minimal QR-code setup looks like this:

```javascript
{
  module: 'MMM-Webuntis',
  position: 'top_right',
  config: {
    displayMode: 'grid, lessons, exams',
    students: [
      {
        title: 'Alice',
        qrcode: 'untis://setschool?url=myschool.webuntis.com&school=myschool&user=alice&key=ABC123...',
      },
    ],
  },
},
```

## Documentation

User-facing setup and configuration documentation now lives in the project wiki:

- [Wiki Home](https://github.com/HeikoGr/MMM-Webuntis/wiki)
- [Features](https://github.com/HeikoGr/MMM-Webuntis/wiki/Features)
- [Installation](https://github.com/HeikoGr/MMM-Webuntis/wiki/Installation)
- [Update](https://github.com/HeikoGr/MMM-Webuntis/wiki/Update)
- [Quick Start](https://github.com/HeikoGr/MMM-Webuntis/wiki/Quick-Start)
- [Configuration](https://github.com/HeikoGr/MMM-Webuntis/wiki/Configuration)
- [Authentication](https://github.com/HeikoGr/MMM-Webuntis/wiki/Authentication)
- [Plugins](https://github.com/HeikoGr/MMM-Webuntis/wiki/Plugins)
- [Troubleshooting](https://github.com/HeikoGr/MMM-Webuntis/wiki/Troubleshooting)

Want to see the module without WebUntis credentials? Set `demoDataFile: 'demo/fixtures/single-student-week.json'`
in your config to render a synthetic school week offline — see [demo/fixtures/README.md](demo/fixtures/README.md).

Technical background documentation remains in `docs/`:

- [docs/API_V3_MANIFEST.md](docs/API_V3_MANIFEST.md)
- [docs/API_REFERENCE.md](docs/API_REFERENCE.md)
- [docs/SERVER_REQUEST_FLOW.md](docs/SERVER_REQUEST_FLOW.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/CSS_CUSTOMIZATION.md](docs/CSS_CUSTOMIZATION.md)
- [docs/CLI.md](docs/CLI.md)
- [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md)
- [config/config.template.js](config/config.template.js)

## Screenshots

All screenshots use the anonymized demo fixture (`demoDataFile`) and are regenerated with
`node scripts/take-screenshots.mjs` — see [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md).
A complete list of what the module can do is in the [feature overview](https://github.com/HeikoGr/MMM-Webuntis/wiki/Features).

**Week view (grid)** — substitutions, room changes, cancelled and moved lessons, absences, exam and homework markers:

![Grid View](img/grid.png)

**Lessons list** — teachers, rooms, lesson texts and substitution notes:

![Lessons](img/lessons.png)

**Exams, homework and absences:**

![Exams, homework and absences](img/exams-homework-absences.png)

**Messages of day:**

![Messages of day](img/messagesofday.png)

## Support

- Issues: [GitHub Issues](https://github.com/HeikoGr/MMM-Webuntis/issues)
- Documentation: start with the [project wiki](https://github.com/HeikoGr/MMM-Webuntis/wiki)
- Logs: set `logLevel: 'debug'` in the module config and make sure the global `logLevel` in `config.js` contains `DEBUG`

## License

MIT License - See [LICENSE](LICENSE)

---

## Credits

Based on [MMM-Webuntis](https://github.com/thyed/MMM-Webuntis) by thyed (MIT).
