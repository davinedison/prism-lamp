# Prism Lamp: firmware + web app

A triangular pendant lamp with 24 vertical slats that turn from **closed (12°, overlapping, blackout)** to **open (90°)**.
One MG90S servo drives one printed cam ring, controlled over Wi-Fi by an ESP32.

```
firmware/prism_lamp/    ESP32 firmware (Arduino): Wi-Fi setup portal, REST API, smooth servo motion
webapp/                 Landing page + control panel + API proxy (Node, zero dependencies) -> Docker image
simulator/              The REAL firmware compiled for a PC against mock ESP32 libraries (demo lamp + tests)
tests/                  Simulation tests: servo pulses checked against the CAD kinematics, API, web app
desktop/                Builds the double-click apps (Windows .exe, Mac, Linux) into release/
docs/                   How-to-use guide (PDF + Markdown) and the website design PDF
docker-compose.yml      Runs the web app (and optional demo lamps)
```

**Just want it to work? Download the Prism Lamp app** from the [Releases page](https://github.com/davinedison/prism-lamp/releases/latest): one double-click program for Windows, Mac or Linux. It runs the control page and puts the program on new lamps from Chrome or Edge, with no Arduino and no command window. (Built by `node desktop/build.mjs`; see [desktop/](desktop/).)

**Got a lamp? The [user manual (PDF)](docs/Prism_Lamp_User_Manual.pdf) covers everything: setup, everyday use, tuning and fixes** ([Markdown version](docs/USER_MANUAL.md)).

**Not technical? Start with the [step-by-step setup guide](SETUP_GUIDE.md).**

**Building or developing? Read the [how-to-use guide](docs/Prism_Lamp_How_To_Use.pdf)** ([Markdown version](docs/HOW_TO_USE.md)).
Website design: [docs/Prism_Lamp_Website_Design.pdf](docs/Prism_Lamp_Website_Design.pdf).

## 1. Run the server (Docker)

```bash
docker compose up -d                      # web app on http://localhost:8080
```

Then open **http://localhost:8080/app**, press **Add lamp** and type the lamp's address,
e.g. `192.168.1.50` or `prism-lamp-b2c3.local`. You can also list lamps up front:

```bash
LAMPS=192.168.1.50,192.168.1.51 docker compose up -d
```

**Try it without hardware.** This starts two demo lamps running the real firmware with a simulated servo:

```bash
LAMPS=lamp-demo-1,lamp-demo-2 docker compose --profile demo up -d
```

- The server must be on the same network as the lamps. Lamps are plain HTTP on the home LAN.
  By default the server only talks to LAN addresses and `.local` names. Set `ALLOW_ANY_HOST=1` to lift that.
- **Find automatically** uses mDNS. That needs the container on the host network (Linux): see the comment in
  `docker-compose.yml`. Adding lamps by IP always works.
- Lamp list is stored in the `prism-data` volume (`/data/lamps.json`).
- Don't expose this server to the internet. It has no login; it's meant for the home network.

Without Docker: `cd webapp && node server.js` (Node 20+). Environment: `PORT` (8080), `DATA_DIR`, `LAMPS`,
`ALLOW_ANY_HOST`, `LAMP_TIMEOUT_MS`, `AUTO_ADOPT` (1), `ADOPT_EVERY_MS` (15000).

**New lamps are added by themselves.** Every 15 s the server looks for Prism lamps on the network (mDNS) and adds
any it doesn't know yet, under the name given on the lamp's setup page; an open control page shows
"New lamp added". A lamp you remove is not added again by itself (it's listed in `ignored.json`); **Add lamp** by
hand still works and clears that. If a lamp gets a new IP address, it is updated, not added twice.
Set `AUTO_ADOPT=0` to turn this off. The search needs mDNS to reach the server: it works with `node server.js`
on a Mac or PC on the home Wi-Fi, and in Docker on Linux with `network_mode: host`. In Docker Desktop or Colima on
a Mac it can't see the lamps: run the server with Node there, or add lamps by address.

## 2. Flash the lamp (ESP32)

1. **Arduino IDE 2.x.**
   - *Boards Manager*: install **esp32 by Espressif** (3.x).
   - *Library Manager*: install **ESP32Servo** (Kevin Harrington).
2. Open `firmware/prism_lamp/prism_lamp.ino`, choose board **ESP32 Dev Module**, then upload.
   (Not the older `prism_blinds` sketch elsewhere in the project: it has a hard-coded `YOUR_WIFI` network and never
   opens a setup network.) From a terminal instead:
   `arduino-cli compile --fqbn esp32:esp32:esp32 firmware/prism_lamp && arduino-cli upload --fqbn esp32:esp32:esp32 -p <port> firmware/prism_lamp`.
   Check the serial monitor (115200): it prints `Setup network: PrismLamp-xxxx ...` or `Connected: http://...`.
3. **Wiring:**

   | From | To |
   |---|---|
   | USB-C breakout + | servo red **and** ESP32 5V/VIN |
   | USB-C breakout − | servo brown **and** ESP32 GND |
   | ESP32 GPIO 18 | servo orange (signal) |
   | ESP32 GPIO 27 (D27) + a GND pin | Wi-Fi reset wires: a jumper on each, free ends left apart |
   | 470 µF capacitor | across servo + and − |

   Use the **180° MG90S**, not the 360° "continuous" one.
4. **First start:**
   - The lamp creates the Wi-Fi network **PrismLamp-xxxx** (password `prismlamp`). Join it with a phone.
   - A setup page opens (or go to http://192.168.4.1). Pick your Wi-Fi and give the lamp a name.
   - The lamp restarts and is then at `http://<name>.local`. It also has a small built-in control page there.
   - The web app adds it by itself within about a minute (see "New lamps are added by themselves" above).
5. **Calibrate:** in the web app, open **Settings** on the lamp card and move **Servo centre calibration**
   until the horn pin sits in the ring slot without pushing (the servo follows live). Tick **Reverse direction**
   if Open closes the slats.
   **Or set the two ends by eye (firmware 1.2.0+):** in **Settings → Servo position**, move the servo with the
   slider, the −10° … +10° buttons, or type an angle. Angles are servo degrees exactly as in plain Arduino code
   (`servo.attach(pin); servo.write(deg)`: 0–180° = 544–2400 µs, 90° = 1472 µs), so a number from a bare test
   sketch means the same position here.
   **Default ends (firmware 1.3.1+):** measured on the real lamp: **fully closed at 90°, fully open at 35°**
   (1472 / 904 µs, the same as `servo.write(90)` / `servo.write(35)`). A newly flashed lamp uses these until you save other ends; **Reset to 90° / 35°** in the panel
   (or `{"reset_ends": true}` to `/api/config`) goes back to them. Saving `closed_us`/`open_us` = 0 switches to the
   CAD table with the centre calibration instead. Change `DEFAULT_CLOSED_DEG` / `DEFAULT_OPEN_DEG` at the top of
   `prism_lamp.ino` if a rebuilt lamp measures differently.
   **v2.8 (8 mm servo arm, firmware 1.4.0):** the arm is shorter for more push, so the servo now swings about 64°
   between closed and open (was about 41–44°). Re-tune both ends after fitting it: start in the middle, step toward
   closed until the slats just shut, then toward open until fully open, backing off 1–2° wherever the servo strains.
   **Reverse direction (firmware 1.3.3+)** swaps the saved closed and open ends, so use it if Open closes the slats.
   **After reprinting the v2.7 tilt ring and servo arm, re-tune these:** 90° → 35° was measured on a hand-cut ring
   with 2.5 mm of slack at the pin. On the correct ring the swing is about 41–45°, so 35° would drive the arm into the
   ring's end stop (the servo strains and gets hot). Start from closed 90° and open about 48°, then move open toward 45°
   in the panel until the slats are fully open without straining. When the slats are fully closed press **This is closed**; when fully open
   press **This is open**. 0 % and 100 % then go exactly there, with the CAD curve in between. **Try closed** /
   **Try open** checks them; **Clear positions** goes back to the centre calibration. The lamp holds the
   hand-set pulse while you tune and lets go after 2 minutes.
   **Serial monitor (115200, firmware 1.3.0+):** the lamp prints where the servo is being told to be, e.g.
   `Move: 0.0 % -> 40.0 %  (112.2 -> 96.7 deg)`, `Servo moving: 103.6 deg (1612 us)  |  22.5 % open (target 40.0 %)`
   every 0.25 s, `Servo arrived: ...`, and `Servo released at ...` when it lets go. Type `?` for the position now,
   an angle `-4`–`190` to hold the servo there (like `servo.write`; firmware 1.4.1+ goes a little past 0–180, to 500–2500 µs), `u500`–`u2500` for a pulse in µs, or
   `o0`–`o100` to open to that %. This is the commanded
   pulse: the servo has no position sensor, so turning it by hand isn't seen.
6. **Forget Wi-Fi:** join the two reset wires (D27 and GND) for **5 s** while the lamp runs (firmware 1.1.1+).
   The saved network is erased and the lamp restarts into its setup network; separate the wires afterwards.
   It fires once per joining (wires left joined don't loop). Holding the DevKit's **BOOT** button for 3 s while
   plugging in power also works.
7. **Upload new firmware:**
   1. Unplug the power bank.
   2. Remove the top lid; the ESP32 comes with it.
   3. Use the ESP32's own USB port. It's hidden on purpose, so users can't plug power into the wrong socket.

### Lamp API (what the web app uses)

| | |
|---|---|
| `GET /api/state` | `{id, name, host, open, position, moving, fw, ip, rssi, mode}` |
| `POST /api/open` | `{"open": 0-100}` (0 = closed, 100 = fully open) |
| `POST /api/stop` | Ramps down and stops |
| `GET/POST /api/config` | `{name, center_us, dir, speed, release_when_idle, closed_us, open_us}` (0 = end not set); also `closed_deg`/`open_deg` in servo degrees (negative clears) |
| `POST /api/servo` | `{"deg": -4.3-189.7}` (like `servo.write`, 500–2500 µs) or `{"us": 500-2500}`: holds the servo there (tuning); `/api/open` or `/api/stop` ends it |
| `GET /api/wifi/scan`, `POST /api/wifi` `{ssid, password, name}` | Wi-Fi setup |

Motion is a trapezoid: it accelerates, cruises at 33 %/s and lands softly, so full travel takes about 3.2 s.
The position is saved to flash once per finished move, and restored at boot without a jump. When idle,
the servo is released (quiet, low current); turn `release_when_idle` off if the slats drift.

## 3. Tests (simulation)

```bash
make -C simulator                 # builds ./simulator/lamp_sim from the real .ino
python3 tests/test_firmware.py    # 31 tests: kinematics, Wi-Fi setup, motion, limits, power cut, calibration...
node --test tests/webapp.test.js  # 13 tests: web app <-> simulated lamp end to end
node --test tests/adopt.test.js   # 5 tests: new lamp added by itself, removed lamp stays removed, address change
```

- `tests/kinematics.json` comes from the CAD (`cad_v2/lamp_prism.py`). The tests turn every servo pulse back
  into a slat angle with it.
- Last run: worst slat-angle error **0.14°** across 0–100 %, full travel 3.22 s.
  Slats are never commanded past 11.9°–90.1°; the hard stops are at 11° and 92°.

**Not covered by the simulation:**
- Real Wi-Fi radio behaviour.
- Real servo torque and jitter.
- The ESP32's flash timing.

Do one check on the real lamp before final assembly.

## License

MIT: see [LICENSE](LICENSE).
