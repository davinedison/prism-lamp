# Setting up your Prism Lamp: a step-by-step guide

This guide is for anyone. You don't need to know programming. Follow the steps in order, and do one thing at a time.

It takes about **1 hour** the first time. Most of that is waiting for downloads.

---

## What you will end up with

- A lamp whose slats open and close by themselves, like window blinds.
- You control it from your **phone or computer**, over your home Wi-Fi.
- If you like, a control page that shows **all your lamps in one place**.

## How it works, in one minute

- Inside the lamp sits a tiny computer board called an **ESP32**. It's the lamp's brain.
- A small motor called a **servo** turns a ring, and the ring turns all the slats at once.
- The ESP32 joins your home Wi-Fi, so your phone can tell it "open" or "close".
- The ESP32 comes empty. Once, at the start, you copy the lamp's program onto it from a computer. We call this **"flashing"**.

---

## What you need

**Electronics**

| Item | Notes |
|---|---|
| ESP32 board ("ESP32 DevKit", 30 pins) | The lamp's brain. Comes with a USB socket |
| MG90S servo, **180° version** | The small motor. **Not** the "360°" or "continuous" version |
| USB-C power board ("USB-C breakout", power only) | Where the lamp's power comes in |
| 470 µF capacitor | A small part that smooths the power for the motor |
| A few jumper wires | Short wires with plugs on the ends |
| A USB phone charger (2 A or more) and cable | Powers the lamp. A power bank also works |

**Also**

- A computer (Windows or Mac), only needed for the setup.
- A USB cable from the computer to the ESP32. Use one that **carries data**: some cheap cables only charge. If the computer doesn't notice the board later, try another cable first.
- A phone on your home Wi-Fi.
- The name and password of your home Wi-Fi. The lamp needs **2.4 GHz** Wi-Fi; almost every home router has it. If your router shows two networks, such as "Home" and "Home-5G", use the one **without** 5G.

---

## Step 1: Download the lamp's files

1. Go to **https://github.com/davinedison/prism-lamp**
2. Click the green **Code** button, then **Download ZIP**.
3. Find the downloaded file (usually in **Downloads**) and **unzip** it:
   - **Windows:** right-click the file, then **Extract All**.
   - **Mac:** double-click it.
4. You now have a folder called **prism-lamp-main**. Keep it somewhere easy to find, like your Desktop.

## Step 2: Install the Arduino program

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

## Step 3: Put the program on the ESP32 ("flashing")

1. Plug the ESP32 into your computer with the USB cable.
2. In Arduino IDE: **File → Open**, then go into your **prism-lamp-main** folder → **firmware** → **prism_lamp**, and open **prism_lamp.ino**.
3. At the top of the window there's a drop-down that says **Select Board**. Click it and choose **Select other board and port...**:
   - **Board:** type **ESP32 Dev Module** and select it.
   - **Port:** choose the one that appeared when you plugged in the board. On a Mac it looks like **/dev/cu.usbserial-...**; on Windows it's **COM** plus a number, like **COM3**.
   - Click **OK**.
4. Click the **→ arrow button** at the top left (**Upload**). It's next to the ✓ tick button. The first time, this takes a few minutes.
5. Wait for the message **"Done uploading"** at the bottom. Your ESP32 now has the lamp program.

**If no port shows up:**
- Try a different USB cable; it may be a charge-only one.
- Try a different USB socket on your computer.
- On Windows, the board may need a driver called **CH340**. Search the web for "CH340 driver Windows", install it from the chip maker's site, then plug the board in again.

**If the upload fails with "port busy":** close Arduino IDE completely (on a Mac, press **Cmd + Q**), open it again, and retry.

## Step 4: Connect the wires

**Unplug everything from power first.**

Connect the parts like this. The servo has three wires: **brown**, **red** and **orange**.

| Connect this... | ...to this |
|---|---|
| **+** on the USB-C power board | the servo's **red** wire, **and** the ESP32's **5V** pin (sometimes labelled **VIN**) |
| **−** on the USB-C power board | the servo's **brown** wire, **and** a **GND** pin on the ESP32 |
| The ESP32's **D18** pin | the servo's **orange** wire |
| The capacitor | between the servo's red and brown wires. The capacitor's **striped side goes to brown** |
| One jumper wire on the ESP32's **D27** pin, one on a **GND** pin | leave the other ends loose and **not touching**. These are your "reset wires" for later |

Pin names are printed on the ESP32 board, next to each pin. Some boards print **D18** and **D27**, others **G18** and **G27**, or just **18** and **27**: they're the same pins.

**Important:**
- The motor gets its power from the USB-C power board, **not** from the computer.
- Don't plug the lamp into the charger and the computer at the same time while the ESP32's 5V pin is connected. If you need both (for example to update the program later), first disconnect the wire to the ESP32's 5V pin.

Now plug the phone charger into the USB-C power board. The lamp turns on.

## Step 5: Connect the lamp to your home Wi-Fi

You do this with your phone.

1. On your phone, open **Settings → Wi-Fi**.
2. You'll see a new network called **PrismLamp-** followed by 4 characters (for example **PrismLamp-ad4b**). Join it with the password **prismlamp**.
3. A setup page opens by itself. If it doesn't, open your phone's web browser and go to **192.168.4.1**.
4. On the setup page:
   1. Pick **your home Wi-Fi** from the list. If it isn't there, type its name in the box below the list. Choose the **2.4 GHz** one, not the one ending in 5G.
   2. Type your **home Wi-Fi password**.
   3. Give the lamp a **name**, such as **Bedroom**.
   4. Press **Save and connect**.
5. The lamp restarts and joins your home Wi-Fi. The PrismLamp network disappears.
6. Switch your phone back to your **home Wi-Fi**.

**If the PrismLamp network doesn't appear:** wait a minute. If it's still missing, the lamp may already remember a Wi-Fi network: see "Make the lamp forget its Wi-Fi" further down.

## Step 6: Control the lamp

### The quick way: the lamp's own page

On a phone or computer on your home Wi-Fi, open the web browser and type the lamp's name followed by **.local**. For a lamp called "Bedroom":

**http://bedroom.local**

Spaces in the name become dashes, so "Living Room" becomes **http://living-room.local**.

This works on iPhone, Mac and Windows. **On some Android phones, `.local` addresses don't open.** If so, use the control page below. It shows each lamp's address, which works on any phone.

### The control page for all your lamps (optional)

The control page runs on a computer that stays on at home (a laptop, a PC, or a small computer like a Raspberry Pi). It shows all your lamps together, and finds new lamps by itself.

1. Install **Node.js**: go to **https://nodejs.org**, download the **LTS** version, and install it like any program.
2. Open a command window in the **webapp** folder:
   - **Windows:** open the **prism-lamp-main** folder, then the **webapp** folder. Click in the address bar at the top, type **cmd**, and press **Enter**. A black window opens.
   - **Mac:** open **Finder**, go to the **prism-lamp-main** folder, right-click the **webapp** folder, and choose **New Terminal at Folder**.
3. Type this and press **Enter**:

   ```
   node server.js
   ```

4. Leave that window open: closing it stops the control page.
5. In the web browser on that computer, go to **http://localhost:8080/app**.
6. Within about a minute your lamp appears on its own. Its address (numbers like **192.168.0.73**) is shown on its card.
7. On your phone, open **http://** followed by that computer's address and **:8080/app**. For example, if the computer's address is 192.168.0.20, open **http://192.168.0.20:8080/app**.

   To find the computer's address:
   - **Windows:** **Settings → Network & Internet → Wi-Fi → (your network) → IPv4 address**.
   - **Mac:** **System Settings → Wi-Fi → Details** next to your network → **IP address**.

If someone has set up the control page for you with **Docker**, it works the same way. They just start it with `docker compose up -d` instead of `node server.js`.

**Keep the control page at home.** It has no password, so don't make it reachable from the internet.

## Step 7: Teach the lamp "closed" and "open"

Every lamp is slightly different, so you show it once where "fully closed" and "fully open" are. You'll need to do it again after replacing the motor arm or other moving parts.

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

## Everyday use

- **Slider:** left (0 %) is closed, right (100 %) is fully open.
- **Square button:** stops the slats where they are.
- After a power cut, the lamp remembers where it was.
- After each move, the motor rests: it goes quiet and stays cool. That's normal.

## Make the lamp forget its Wi-Fi

Do this if you change your Wi-Fi network or password, or move the lamp to another house.

1. With the lamp on, **touch the two loose reset wires together** and hold them for **5 seconds**.
2. Let go and keep the wires apart again.
3. The lamp forgets its Wi-Fi and the **PrismLamp-...** network appears again. Go back to **Step 5**.

You can also hold the **BOOT** button on the ESP32 for 3 seconds while plugging in the power.

---

## Something's not right?

| What you see | What to try |
|---|---|
| The computer doesn't find the ESP32 (no port) | Use another USB cable (some only charge). Try another USB socket. On Windows, install the CH340 driver (Step 3) |
| Upload says "port busy" | Quit Arduino IDE completely and open it again |
| No PrismLamp network on the phone | Wait a minute. Then use the reset wires (see "Make the lamp forget its Wi-Fi") |
| The lamp doesn't join your Wi-Fi (the PrismLamp network comes back) | Check the Wi-Fi password. Use the **2.4 GHz** network, not the 5G one |
| The lamp doesn't appear on the control page | Make sure the computer and the lamp are on the same Wi-Fi. Wait a minute. Or press **Add lamp** and type the lamp's address |
| **bedroom.local** doesn't open | Some Android phones can't open `.local` addresses: use the control page instead |
| The motor doesn't move | Check that it's the 180° servo, and that the red, brown and orange wires go where the table in Step 4 says. The motor needs power from the USB-C power board |
| The motor buzzes, hums or gets warm | It's pushing against the end. Redo Step 7, stopping 1–2° earlier |
| The slats move in jerks | Lower **Speed** to 30–40. Make sure the motor is powered from the USB-C power board |
| The motor seems too weak to fully open | Make sure it's powered from the USB-C power board. With the motor arm removed, turn the ring by hand to find any slat that sticks |
| The lamp restarts when the motor moves | The motor is drawing too much power from the computer's USB. Power it from the USB-C power board |

Still stuck? Open an issue on the project page, https://github.com/davinedison/prism-lamp/issues, and describe what you see.

---

## Words used in this guide

| Word | What it means |
|---|---|
| **ESP32** | The small computer board inside the lamp: the lamp's brain |
| **Servo** | The small motor that turns the slats |
| **Flashing** | Copying the lamp's program onto the ESP32 |
| **Arduino IDE** | A free program for flashing boards like the ESP32 |
| **Port** | The name your computer gives the plugged-in board, such as COM3 or /dev/cu.usbserial-... |
| **Pin** | One of the small metal legs along the edges of the ESP32 board |
| **GND** | "Ground": the minus (−) side of the power |
| **5V / VIN** | The pin where the ESP32 gets its power |
| **.local address** | A name like bedroom.local that finds the lamp on your home Wi-Fi without numbers |
| **IP address** | A device's number on your home Wi-Fi, such as 192.168.0.73 |
| **Node.js** | A free program that runs the control page on your computer |
| **Docker** | Another way to run the control page, used by more technical people |

A printable version of everything, for lamp owners: the [user manual (PDF)](docs/Prism_Lamp_User_Manual.pdf). For the technical details, see the [README](README.md) and the [full guide (PDF)](docs/Prism_Lamp_How_To_Use.pdf).
