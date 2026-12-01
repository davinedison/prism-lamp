# Prism Lamp: User Manual

<!-- toc -->

<!-- pagebreak -->

# Part 1: Using your lamp

## 1. Meet your lamp

The Prism Lamp is a triangular pendant lamp with 24 tall slats around the bulb. The slats open and close by themselves, like window blinds:

- **Closed:** the slats overlap, and no light comes through the sides.
- **Open:** the slats turn, and light falls through the gaps.
- Anything in between, from your phone or computer, over your home Wi-Fi.

<!-- image: docs/lamp_closed_open.png | 120 | Left: closed. Right: open. -->

**How it works, in one minute**

- Inside the lamp's top lid sits a tiny computer board called an **ESP32**. It's the lamp's brain.
- A small motor called a **servo** turns a ring, and the ring turns all 24 slats at once.
- The ESP32 joins your home Wi-Fi, so your phone can tell it "open" or "close".

## 2. Power and the bulb

- The slat motor and its brain are powered through the lamp's **USB-C** socket. Use a USB phone charger of **2 A or more** (most phone chargers are). A power bank also works.
- The lamp takes an **E27** bulb, A60 size (the common "pear" shape). Use an **LED** bulb: it stays cool, and the lamp's printed plastic parts don't like heat.
- **Switch off and unplug the lamp** before changing the bulb or opening the top lid.
- Don't turn the slats by hand while the lamp is powered. If something blocks them, unplug the lamp first.

## 3. Connect the lamp to your home Wi-Fi

You do this once, with your phone. You need the name and password of your home Wi-Fi.

The lamp needs **2.4 GHz** Wi-Fi, which almost every home router has. If your router shows two networks, such as "Home" and "Home-5G", use the one **without** 5G.

1. Plug in the lamp's power.
2. On your phone, open **Settings → Wi-Fi**.
3. You'll see a new network called **PrismLamp-** followed by 4 characters (for example **PrismLamp-ad4b**). Join it with the password **prismlamp**.
4. A setup page opens by itself. If it doesn't, open your phone's web browser and go to **192.168.4.1**.
5. On the setup page:
   1. Pick **your home Wi-Fi** from the list. If it isn't there, type its name in the box below the list.
   2. Type your **home Wi-Fi password**.
   3. Give the lamp a **name**, such as **Bedroom**.
   4. Press **Save and connect**.
6. The lamp restarts and joins your home Wi-Fi. The PrismLamp network disappears.
7. Switch your phone back to your **home Wi-Fi**.

**If the PrismLamp network doesn't appear:** wait a minute. If it's still missing, the lamp may already remember a Wi-Fi network: see section 7, "Make the lamp forget its Wi-Fi".

**If the lamp can't reach its saved Wi-Fi** (for example after your router changes), it opens its PrismLamp network again after about 20 seconds, so you can choose the network again.

## 4. Control the lamp

### The quick way: the lamp's own page

On a phone or computer on your home Wi-Fi, open the web browser and type the lamp's name followed by **.local**. For a lamp called "Bedroom":

**http://bedroom.local**

Spaces in the name become dashes, so "Living Room" becomes **http://living-room.local**. Add the page to your phone's home screen to open it with one tap.

This works on iPhone, Mac and Windows. **On some Android phones, .local addresses don't open.** If so, use the control page below. It shows each lamp's number address (like 192.168.0.73), which works on any phone.

### The control page for all your lamps (optional)

The control page shows all your lamps together, and finds new lamps by itself. It runs on a computer that stays on at home: a laptop, a PC, or a small computer like a Raspberry Pi. If someone set it up for you, they'll give you its address, such as **http://192.168.0.20:8080/app**.

To set it up yourself:

1. Install **Node.js**: go to **https://nodejs.org**, download the **LTS** version, and install it like any program.
2. Download the lamp's files: go to **https://github.com/davinedison/prism-lamp**, click the green **Code** button, then **Download ZIP**, and unzip it. You get a folder called **prism-lamp-main**.
3. Open a command window in its **webapp** folder:
   - **Windows:** open the **prism-lamp-main** folder, then the **webapp** folder. Click in the address bar at the top, type **cmd**, and press **Enter**. A black window opens.
   - **Mac:** open **Finder**, go to the **prism-lamp-main** folder, right-click the **webapp** folder, and choose **New Terminal at Folder**.
4. Type this and press **Enter**:

   ```
   node server.js
   ```

5. Leave that window open: closing it stops the control page.
6. In the web browser on that computer, go to **http://localhost:8080/app**.
7. Within about a minute your lamp appears on its own. Its address is shown on its card. If it doesn't appear, press **Add lamp** and type the lamp's address.
8. On your phone, open **http://** followed by that computer's address and **:8080/app**. For example, if the computer's address is 192.168.0.20, open **http://192.168.0.20:8080/app**.

To find the computer's address:

- **Windows:** **Settings → Network & Internet → Wi-Fi → (your network) → IPv4 address**.
- **Mac:** **System Settings → Wi-Fi → Details** next to your network → **IP address**.

A technical person may run the control page with **Docker** instead (`docker compose up -d`). It works the same way.

**Keep the control page at home.** It has no password, so don't make it reachable from the internet.

## 5. Everyday use

- **Slider:** left (0 %) is closed, right (100 %) is fully open. The slats speed up and slow down smoothly; a full move takes a few seconds.
- **Close**, **Half** and **Open** buttons jump straight to those positions.
- **Stop** (the square button): stops the slats where they are.
- After a power cut, the lamp remembers where it was and starts there, without a jump.
- After each move, the motor rests: it goes quiet and stays cool. That's normal. The slats stay where they are.

## 6. Teach the lamp "closed" and "open"

Your lamp comes already set up. You only need this if the slats don't fully close or open, if the motor hums at an end, or after the motor arm or other moving parts are replaced.

1. On the control page, open your lamp's **Settings**, then go to **Servo position**.
2. You'll see a number in degrees, a slider, and buttons: **−10°, −1°, −0.1, +0.1, +1°, +10°**. These move the motor directly while you watch the lamp.
3. **Start in the middle:** type **90** and press Enter. The slats should be about half open.
4. **Find "closed":**
   1. Press **−10°** or **+10°** to find which way closes the slats.
   2. Keep going that way in small steps (**1°**) until the slats are **just shut**.
   3. **If the motor buzzes or hums**, it's pushing too hard: go back **1–2°** until it's quiet.
   4. Press **This is closed**.
5. **Find "open":**
   1. Go the other way until the slats are **fully open**.
   2. Again, back off **1–2°** if it buzzes.
   3. Press **This is open**.
6. **Test it:** press **Try closed**, then **Try open**. Then use the main slider on the lamp card.

**Tips**

- If pressing "Open" closes the lamp instead, tick **Reverse direction**.
- Stopping just short of the very end keeps the motor cool and quiet. You won't see the difference.
- **Speed** sets how fast the slats move. **30–40** looks smooth.
- **Reset to 90° / 35°** puts the positions back to the factory defaults. Your Wi-Fi and name are kept.

## 7. Make the lamp forget its Wi-Fi

Do this if you change your Wi-Fi network or password, or move the lamp to another house.

The lamp has two short **reset wires** (inside the top lid, or led out of it).

1. With the lamp on, **touch the two reset wires together** and hold them for **5 seconds**.
2. Let go and keep the wires apart again.
3. The lamp forgets its Wi-Fi and the **PrismLamp-...** network appears again. Go back to section 3.

You can also hold the **BOOT** button on the ESP32 board for 3 seconds while plugging in the power.

## 8. Something's not right?

| What you see | What to try |
|---|---|
| No PrismLamp network on the phone | Wait a minute. Then use the reset wires (section 7) |
| The lamp doesn't join your Wi-Fi (the PrismLamp network comes back) | Check the Wi-Fi password. Use the **2.4 GHz** network, not the 5G one |
| **bedroom.local** doesn't open | Make sure the phone is on the home Wi-Fi, not mobile data. Some Android phones can't open .local addresses: use the control page instead |
| The lamp doesn't appear on the control page | Make sure the computer and the lamp are on the same Wi-Fi. Wait a minute. Or press **Add lamp** and type the lamp's address |
| The lamp shows a weak signal on its card (below −80 dBm) | Move the lamp or the router closer together |
| The slats don't move | Check the USB-C charger is plugged in and switched on. Try another charger (2 A or more) |
| The motor buzzes, hums or gets warm | It's pushing against the end. Redo section 6, stopping 1–2° earlier |
| The slats move in jerks | Lower **Speed** to 30–40 (section 6). Try a stronger charger |
| The slats don't fully close or open | Redo section 6 |
| One slat sticks or rattles | Unplug the lamp and check nothing is caught between the slats |

Still stuck? Open an issue on the project page, **https://github.com/davinedison/prism-lamp/issues**, and describe what you see.

<!-- pagebreak -->

# Part 2: Building and setting up a lamp

This part is for the person who builds the lamp or puts a new program on it. If your lamp came ready, you don't need it.

It takes about **1 hour** the first time. Most of that is waiting for downloads.

## 9. What you need

| Item | Notes |
|---|---|
| ESP32 board ("ESP32 DevKit", 30 pins) | The lamp's brain. Comes with a USB socket |
| MG90S servo, **180° version** | The small motor. **Not** the "360°" or "continuous" version |
| USB-C power board ("USB-C breakout", power only) | Where the lamp's power comes in. Most have the 5.1 kΩ resistors that USB-C chargers need |
| 470 µF capacitor (10 V or more) | Smooths the power for the motor |
| A few jumper wires | Short wires with plugs on the ends |
| A USB phone charger (2 A or more) and cable | Powers the lamp |
| The printed parts | Cups, lids, posts, slats, cranks, tilt ring and servo arm, from the project's CAD folder and parts list |

You also need a computer (Windows or Mac), and a USB cable from the computer to the ESP32 that **carries data**: some cheap cables only charge.

## 10. Download the lamp's files

1. Go to **https://github.com/davinedison/prism-lamp**
2. Click the green **Code** button, then **Download ZIP**.
3. Find the downloaded file (usually in **Downloads**) and **unzip** it:
   - **Windows:** right-click the file, then **Extract All**.
   - **Mac:** double-click it.
4. You now have a folder called **prism-lamp-main**. Keep it somewhere easy to find, like your Desktop.

## 11. Install the Arduino program

Arduino IDE is a free program for putting programs onto boards like the ESP32. You need it once.

1. Go to **https://www.arduino.cc/en/software** and download **Arduino IDE** for your computer.
2. Install it like any other program, then open it.
3. Add support for the ESP32 board:
   1. On the left side, click the **board icon** (the second icon from the top). This is the **Boards Manager**.
   2. In the search box, type **esp32**.
   3. Find **esp32 by Espressif Systems** and click **Install**. This takes a few minutes.
4. Add the motor library (a ready-made piece of code the lamp uses):
   1. On the left side, click the **books icon** (third from the top). This is the **Library Manager**.
   2. Search for **ESP32Servo**.
   3. Find **ESP32Servo by Kevin Harrington** and click **Install**.

## 12. Put the program on the ESP32 ("flashing")

1. Plug the ESP32 into your computer with the USB cable.
2. In Arduino IDE: **File → Open**, then go into your **prism-lamp-main** folder → **firmware** → **prism_lamp**, and open **prism_lamp.ino**.
3. At the top of the window there's a drop-down that says **Select Board**. Click it and choose **Select other board and port...**:
   - **Board:** type **ESP32 Dev Module** and select it.
   - **Port:** choose the one that appeared when you plugged in the board. On a Mac it looks like **/dev/cu.usbserial-...**; on Windows it's **COM** plus a number, like **COM3**.
   - Click **OK**.
4. Click the **arrow button** at the top left (**Upload**), next to the tick button. The first time, this takes a few minutes.
5. Wait for the message **"Done uploading"** at the bottom. Your ESP32 now has the lamp program.

**If no port shows up:**

- Try a different USB cable; it may be a charge-only one.
- Try a different USB socket on your computer.
- On Windows, the board may need a driver called **CH340**. Search the web for "CH340 driver Windows", install it from the chip maker's site, then plug the board in again.

**If the upload fails with "port busy":** close Arduino IDE completely (on a Mac, press **Cmd + Q**), open it again, and retry.

**To check it worked:** in Arduino IDE open **Tools → Serial Monitor** and set it to **115200** baud. The lamp prints **Servo start: ...**, then either **Setup network: PrismLamp-...** or **Connected: http://...**.

## 13. Connect the wires

**Unplug everything from power first.**

The servo has three wires: **brown**, **red** and **orange**.

| Connect this... | ...to this |
|---|---|
| **+** on the USB-C power board | the servo's **red** wire, **and** the ESP32's **5V** pin (sometimes labelled **VIN**) |
| **−** on the USB-C power board | the servo's **brown** wire, **and** a **GND** pin on the ESP32 |
| The ESP32's **D18** pin | the servo's **orange** wire |
| The capacitor | between the servo's red and brown wires. The capacitor's **striped side goes to brown** |
| One jumper wire on the ESP32's **D27** pin, one on a **GND** pin | leave the other ends loose and **not touching**. These are the reset wires |

Pin names are printed on the ESP32 board, next to each pin. Some boards print **D18** and **D27**, others **G18** and **G27**, or just **18** and **27**: they're the same pins.

**Important:**

- The motor gets its power from the USB-C power board, **not** from the computer. On a computer's USB, the motor moves weakly and the board can restart.
- Don't plug the lamp into the charger and the computer at the same time while the ESP32's 5V pin is connected. If you need both (for example to update the program), first disconnect the wire to the ESP32's 5V pin. Keep the GND wires connected.

Now plug the phone charger into the USB-C power board. The lamp turns on. Continue with section 3 (Wi-Fi) and section 6 (closed and open).

## 14. Update the program later

1. Unplug the lamp's power.
2. Take off the top lid; the ESP32 comes with it.
3. Download the newest files (section 10) and upload as in section 12. The lamp keeps its Wi-Fi, name and closed/open positions.
4. Check the version number on the lamp's card on the control page.

## 15. Erase everything

This makes the lamp forget its Wi-Fi, name and all settings, like a new one. You rarely need it: section 7 (forget Wi-Fi) and **Reset to 90° / 35°** (section 6) cover most cases.

1. Quit Arduino IDE completely.
2. Open a command window (see section 4) and run, with your port in place of **PORT**:

   ```
   esptool --port PORT erase_flash
   ```

   **esptool** comes with the ESP32 support from section 11. On a Mac it's inside **~/Library/Arduino15/packages/esp32/tools/esptool_py/**, in a folder named after its version number.
3. Put the program back on (section 12), then set up the Wi-Fi (section 3) and the closed and open positions (section 6).

## 16. More fixes for builders

| What you see | What to try |
|---|---|
| The computer doesn't find the ESP32 (no port) | Use another USB cable (some only charge). Try another USB socket. On Windows, install the CH340 driver (section 12) |
| Upload says "port busy" | Quit Arduino IDE completely and open it again |
| The motor doesn't move | Check it's the 180° servo, and the red, brown and orange wires go where the table in section 13 says. The motor needs power from the USB-C power board, with the GND wires joined |
| The lamp restarts when the motor moves | The motor is drawing too much power from the computer's USB. Power it from the USB-C power board |
| The motor seems too weak to fully open | Power it from the USB-C power board. With the motor arm removed, turn the ring by hand to find any slat or crank that sticks |
| Slats can be wobbled one by one | The crank pins are loose in the ring: print cranks with a slightly fatter pin (use the crank fit set) |
| The motor arm slips on the motor | Use a tighter arm from the arm size set, and tighten the motor's arm screw |
| Open runs out of range | Take the arm off, refit it a few teeth round so "closed" is near 10–20°, then redo section 6 |

## Words used in this manual

| Word | What it means |
|---|---|
| **ESP32** | The small computer board inside the lamp: the lamp's brain |
| **Servo** | The small motor that turns the slats |
| **Slats** | The 24 tall strips around the bulb that open and close |
| **Flashing** | Copying the lamp's program onto the ESP32 |
| **Arduino IDE** | A free program for flashing boards like the ESP32 |
| **Port** | The name your computer gives the plugged-in board, such as COM3 or /dev/cu.usbserial-... |
| **Pin** | One of the small metal legs along the edges of the ESP32 board |
| **GND** | "Ground": the minus (−) side of the power |
| **5V / VIN** | The pin where the ESP32 gets its power |
| **.local address** | A name like bedroom.local that finds the lamp on your home Wi-Fi without numbers |
| **IP address** | A device's number on your home Wi-Fi, such as 192.168.0.73 |
| **2.4 GHz** | The kind of Wi-Fi the lamp uses. Most routers offer it next to 5 GHz ("5G") |
| **Node.js** | A free program that runs the control page on a computer |
| **Docker** | Another way to run the control page, used by more technical people |
