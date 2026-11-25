# Prism Lamp: firmware + web app

A triangular pendant lamp with 24 vertical slats that turn from **closed (12°, overlapping, blackout)** to **open (90°)**.
One MG90S servo drives one printed cam ring, controlled over Wi-Fi by an ESP32.

```
firmware/prism_lamp/    ESP32 firmware (Arduino): Wi-Fi setup portal, REST API, smooth servo motion
webapp/                 Landing page + control panel + API proxy (Node, zero dependencies) -> Docker image
simulator/              The REAL firmware compiled for a PC against mock ESP32 libraries (demo lamp + tests)
tests/                  Simulation tests: servo pulses checked against the CAD kinematics, API, web app
docs/                   Website design PDF
docker-compose.yml      Runs the web app (and optional demo lamps)
```

![design](docs/Prism_Lamp_Website_Design.pdf)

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
`ALLOW_ANY_HOST`, `LAMP_TIMEOUT_MS`.

## 2. Flash the lamp (ESP32)

1. **Arduino IDE 2.x.**
   - *Boards Manager*: install **esp32 by Espressif** (3.x).
   - *Library Manager*: install **ESP32Servo** (Kevin Harrington).
2. Open `firmware/prism_lamp/prism_lamp.ino`, choose board **ESP32 Dev Module**, then upload.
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
5. **Calibrate:** in the web app, open **Settings** on the lamp card and move **Servo centre calibration**
   until the horn pin sits in the ring slot without pushing (the servo follows live). Tick **Reverse direction**
   if Open closes the slats.
6. **Forget Wi-Fi:** join the two reset wires (D27 and GND) for **5 s** while the lamp runs (firmware 1.1.0+).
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
| `GET/POST /api/config` | `{name, center_us, dir, speed, release_when_idle}` |
| `GET /api/wifi/scan`, `POST /api/wifi` `{ssid, password, name}` | Wi-Fi setup |

Motion is a trapezoid: it accelerates, cruises at 33 %/s and lands softly, so full travel takes about 3.2 s.
The position is saved to flash once per finished move, and restored at boot without a jump. When idle,
the servo is released (quiet, low current); turn `release_when_idle` off if the slats drift.

## 3. Tests (simulation)

```bash
make -C simulator                 # builds ./simulator/lamp_sim from the real .ino
python3 tests/test_firmware.py    # 22 tests: kinematics, Wi-Fi setup, motion, limits, power cut, calibration...
node --test tests/webapp.test.js  # 12 tests: web app <-> simulated lamp end to end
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
