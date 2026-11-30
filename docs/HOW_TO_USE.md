# Prism Lamp: How to Use

A triangular pendant lamp with 24 vertical slats. One small servo turns a ring that tilts every slat at once, from **closed** (slats overlapping, no light through the sides) to **fully open**. An ESP32 runs the lamp and puts it on your Wi-Fi, and a small web app controls one or more lamps from a phone or computer.

This guide covers: what you need, flashing the ESP32, wiring, the first start, the web app (Docker or Node), setting the servo's closed and open positions, everyday use, resetting, and fixing common problems.

## 1. What you need

| Part | Notes |
|---|---|
| ESP32 DevKit (30-pin, USB) | Any "ESP32 Dev Module" board with pin headers |
| MG90S servo, **180°** | Not the 360° "continuous" version |
| USB-C power-only breakout | With 5.1 kΩ CC resistors (most have them), so USB-C chargers switch on 5 V |
| 5 V USB charger or power bank | 2 A or more. A phone charger works |
| 470 µF capacitor (10 V or more) | Across the servo's power wires |
| Two jumper wires | The Wi-Fi reset wires |
| A computer | To flash the firmware once, and optionally to run the web app |

The printed parts (cups, lids, posts, slats, cranks, tilt ring, servo arm) come from the CAD folder of the project and are listed in the bill of materials.

## 2. Flash the firmware

You only need to do this once per lamp, and again when there is a new firmware version.

**With the Arduino IDE 2.x**

1. Boards Manager: install **esp32 by Espressif** (version 3.x).
2. Library Manager: install **ESP32Servo** (by Kevin Harrington).
3. Open `firmware/prism_lamp/prism_lamp.ino`.
4. Choose the board **ESP32 Dev Module** and the ESP32's USB port, then press **Upload**.

**Or from a terminal** (with `arduino-cli`):

```
arduino-cli compile --fqbn esp32:esp32:esp32 firmware/prism_lamp
arduino-cli upload  --fqbn esp32:esp32:esp32 -p <port> firmware/prism_lamp
```

On a Mac the port looks like `/dev/cu.usbserial-0001`. If the upload says the port is busy, quit the Arduino IDE completely (Cmd+Q): its serial monitor holds the port even with the window closed.

**Check it worked:** open a serial monitor at **115200** baud. The lamp prints `Servo start: ...` and then either `Setup network: PrismLamp-xxxx ...` (no Wi-Fi saved yet) or `Connected: http://...`.

## 3. Wiring

| From | To |
|---|---|
| USB-C breakout **+** (5 V) | servo **red** and ESP32 **5V / VIN** |
| USB-C breakout **−** (GND) | servo **brown** and ESP32 **GND** |
| ESP32 **GPIO 18** | servo **orange** (signal) |
| ESP32 **GPIO 27** (D27) and a **GND** pin | one jumper wire on each, free ends left apart (Wi-Fi reset) |
| 470 µF capacitor | across servo red and brown, the striped (−) leg on brown |

**Power the servo from the breakout, not from the ESP32's USB.** The servo pulls short bursts of current. On a computer's USB port, through the ESP32 board, the voltage dips: the servo moves weakly or jerks, and the board can reset or drop its USB connection.

**While the ESP32 is also plugged into a computer** (for flashing or the serial monitor): connect the breakout's + to the servo only, not to the ESP32's VIN, so two 5 V sources aren't joined. Keep the grounds joined (breakout −, servo brown and ESP32 GND), or the servo can't read its signal.

## 4. First start: put the lamp on your Wi-Fi

1. Power the lamp.
2. On your phone, join the Wi-Fi network **PrismLamp-xxxx** (password **prismlamp**). The last four characters are different for every lamp.
3. A setup page opens by itself. If it doesn't, open **http://192.168.4.1** in the browser.
4. Pick your home Wi-Fi, type its password, and give the lamp a name (for example "Bedroom").
5. Press save. The lamp restarts and joins your Wi-Fi, and the PrismLamp network disappears. Switch your phone back to your home Wi-Fi.

The lamp is now at `http://<name>.local` (for example `http://bedroom.local`), which has a small built-in control page. The web app finds and adds it by itself (next section).

If the lamp can't reach the saved Wi-Fi (for example when you move it to another house), it opens its PrismLamp setup network again after about 20 seconds, so you can choose a new network.

## 5. The web app

The web app is a landing page plus a control panel for all your lamps. It runs on any computer on the same home network as the lamps, for example a PC, a Raspberry Pi or a home server.

**With Docker:**

```
docker compose up -d
```

Then open **http://localhost:8080/app** (or `http://<that computer's address>:8080/app` from your phone).

**Without Docker** (Node.js 20 or newer, no other installs needed):

```
cd webapp
node server.js
```

**New lamps are added by themselves.** Every 15 seconds the web app looks for Prism lamps on the network and adds any new one, using the name you gave it. This uses mDNS, which works:

- with `node server.js` on a Mac, PC or Linux machine on the home network;
- in Docker on **Linux** with `network_mode: host` (see the comment in `docker-compose.yml`).

It does **not** work in Docker Desktop on a Mac or Windows. There, add lamps by hand: press **Add lamp** and type the lamp's address, such as `192.168.1.50` or `bedroom.local`. You can also list lamps up front:

```
LAMPS=192.168.1.50,bedroom.local docker compose up -d
```

**Try it without a lamp:** this starts two demo lamps that run the real firmware with a simulated servo.

```
LAMPS=lamp-demo-1,lamp-demo-2 docker compose --profile demo up -d
```

**Keep it on your home network.** The web app has no login. Don't open it to the internet.

## 6. Set the closed and open positions (servo tuning)

Every lamp needs this once, and again after you refit or reprint the servo arm, the tilt ring or the cranks. It tells the lamp which servo angle closes the slats and which one opens them fully.

Open the lamp's card in the web app, then **Settings → Servo position**. Angles are servo degrees exactly as in plain Arduino code (`servo.write(deg)`: 90° = 1472 µs). You can move the servo with the slider, the −10° / −1° / −0.1 / +0.1 / +1° / +10° buttons, or by typing an angle. The lamp holds the angle while you tune, for up to 2 minutes.

1. **Start in the middle**, for example 90°. The slats should be about half open, and the servo quiet.
2. **Find closed.** Step 5° at a time toward closed, then 1° at a time, until the slats are just shut. If the servo buzzes or strains, it is pushing against the stop: step back 1–2° until it's quiet. Press **This is closed**.
3. **Find open.** Step the other way until the slats are fully open, again backing off 1–2° if it strains. Press **This is open**.
4. **Check:** press **Try closed** and **Try open**, then use the main slider. 0 % and 100 % now go exactly to your two positions.

**Wrong way round?** If **Open** closes the slats, tick **Reverse direction**. It swaps your saved closed and open positions (firmware 1.3.3 or newer).

**Servo travel:** the panel goes from about −4° to 190° (500–2500 µs, firmware 1.4.1 or newer). The lamp with the 8 mm servo arm needs about 64° between closed and open. If open runs out of range, refit the arm on the servo's splines a few teeth round, so that closed sits near 10–20°, and tune again.

**Tips**

- Stopping 1–2° short of each end costs almost nothing in looks and keeps the servo cool and quiet.
- After each move the lamp holds for 1.5 s and then lets go of the servo (quiet, no heat). The slats stay put by friction. If they drift, untick **Release servo when idle**.
- **Speed** sets how fast the slats move (in % per second). Slower is smoother: 30–40 is a good range.

## 7. Everyday use

- **Main slider:** 0 % closed, 100 % fully open. The slats speed up and slow down smoothly; full travel takes about 3 seconds.
- **Stop** (the square button): stops a move part-way.
- The lamp remembers its position through a power cut and starts where it was, without a jump.
- Each lamp also has its own small control page at `http://<name>.local`.

## 8. Resetting

**Forget the Wi-Fi only:** while the lamp runs, touch the two reset wires (GPIO 27 and GND) together for **5 seconds**, then separate them. The lamp forgets its network and restarts into its PrismLamp setup network. Holding the ESP32's **BOOT** button for 3 seconds while plugging in power does the same.

**Reset the servo positions only:** **Settings → Servo position → Reset to 90° / 35°**, which goes back to the default positions (then tune them again for your lamp, section 6). Your Wi-Fi and name are kept.

**Erase everything** (Wi-Fi, name and all settings), so the lamp starts like a new one: erase the ESP32's flash, then flash the firmware again (section 2). With the Arduino IDE quit:

```
esptool --port <port> erase_flash
```

`esptool` comes with the ESP32 board package: on a Mac it is in `~/Library/Arduino15/packages/esp32/tools/esptool_py/<version>/`.

## 9. Updating the firmware

1. Unplug the lamp's power.
2. Take off the top lid; the ESP32 comes with it.
3. Plug the ESP32's own USB port into your computer and upload as in section 2. Your Wi-Fi, name and servo positions are kept.
4. Check the firmware version on the lamp card in the web app.

## 10. Troubleshooting

| Problem | What to do |
|---|---|
| No PrismLamp-xxxx network appears | Check the serial monitor (115200). If it prints `Connected`, the lamp already has Wi-Fi saved: use the reset wires. If nothing prints, the wrong sketch may be flashed: flash `prism_lamp.ino`. |
| Lamp not found by the web app | Make sure the computer is on the same Wi-Fi. In Docker Desktop (Mac or Windows), add the lamp by address. A weak signal (below −80 dBm on the lamp card) can also drop it: move the lamp or the router. |
| Servo doesn't move | Is the servo on 5 V from the breakout, with the grounds joined? Watch the serial monitor for `Move:` and `Servo moving` lines. Make sure it's the 180° MG90S. |
| Servo buzzes, strains or gets hot at an end | The end position is past where the slats stop. Tune that end 1–2° back (section 6). |
| Servo jerky or jittery | Lower the **Speed** to 30–40. Check the grounds are joined and the servo is powered from the breakout, not the ESP32. |
| Servo too weak to fully open | Power it from the breakout, not the ESP32's 5V pin. Turn the ring by hand (arm off) to find any slat or crank that binds. |
| Slats can be rocked one by one | The crank pins are loose in the ring slots: print cranks with a fatter pin (`CRANK_PIN_FIT`, picked with the crank fit set). |
| Arm slips on the servo shaft | Use a tighter arm from the arm size set, and screw in the servo's horn screw firmly. |
| Upload fails: port busy | Quit the Arduino IDE completely (Cmd+Q on a Mac). |
| ESP32 resets or USB drops when the servo moves | The servo is pulling down the computer's USB power: power the servo from the breakout. |

## 11. For developers

- `firmware/prism_lamp/`: ESP32 firmware (Arduino): Wi-Fi setup portal, REST API, smooth servo motion.
- `webapp/`: landing page, control panel and API proxy (Node, no dependencies); also the Docker image.
- `simulator/`: the real firmware compiled for a PC against mock ESP32 libraries (demo lamps and tests).
- `tests/`: simulation tests, which check every servo pulse against the CAD kinematics, plus the API and the web app.

Run the tests:

```
make -C simulator
python3 tests/test_firmware.py
node --test tests/webapp.test.js tests/adopt.test.js
```

The lamp's REST API and serial monitor commands are listed in the README.
