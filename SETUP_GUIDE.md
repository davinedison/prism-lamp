# Setting up your Prism Lamp: a step-by-step guide

This guide is for anyone. You don't need to know programming. Follow the steps in order, and do one thing at a time.

It takes about **30 minutes**, most of it wiring. You never need to type commands.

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

- A computer (Windows or Mac) with **Google Chrome** or **Microsoft Edge**.
- A USB cable from the computer to the ESP32. Use one that **carries data**: some cheap cables only charge. If the computer doesn't notice the board later, try another cable first.
- A phone on your home Wi-Fi.
- The name and password of your home Wi-Fi. The lamp needs **2.4 GHz** Wi-Fi; almost every home router has it. If your router shows two networks, such as "Home" and "Home-5G", use the one **without** 5G.

---

## Step 1: Download the Prism Lamp app

The Prism Lamp app puts the lamp's program on the ESP32 for you, and later it's the control page for all your lamps. Nothing to install.

1. Go to **https://github.com/davinedison/prism-lamp/releases/latest**
2. Under **Assets**, download the file for your computer:
   - **Windows:** Prism-Lamp-...-Windows.zip
   - **Mac:** Prism-Lamp-...-Mac-Apple-chip.zip for newer Macs (M1 or later), or ...-Mac-Intel.zip for older ones. To check which you have: **Apple menu → About This Mac**.
3. Find the downloaded file (usually in **Downloads**) and **unzip** it:
   - **Windows:** right-click the file, then **Extract All**.
   - **Mac:** double-click it.
4. Open the app:
   - **Windows:** double-click **Prism Lamp.exe**. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. If it asks about the firewall, tick **Private networks** and click **Allow**.
   - **Mac:** double-click **Prism Lamp**. If the Mac says it can't check the app, open **System Settings → Privacy & Security**, scroll down, click **Open Anyway**, and open the app again. If it asks to find devices on your local network, click **Allow**.
5. Your web browser opens the control page. A small window also stays open: that's the app running. **Keep it open**; closing it stops the app.

## Step 2: Put the program on the ESP32 ("flashing")

Use **Google Chrome** or **Microsoft Edge** for this step.

1. On the control page, click **Set up a new lamp** at the top.
2. Plug the ESP32 into your computer with the USB cable.
3. Click **Install the lamp program**. A small window lists the ports: choose the one that appeared when you plugged in the board (for example "USB Serial", "CP2102" or "CH340"), then click **Connect**.
4. Click **Install**. If asked **Erase device**, tick it (it's a new board). Wait about a minute until it says it's done.

**If no port shows up:**
- Try a different USB cable; it may be a charge-only one.
- Try a different USB socket on your computer.
- On Windows, boards with a **CH340** chip need a driver. The message on the page links to it. Install it, then plug the board in again.

## Step 3: Connect the wires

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

## Step 4: Connect the lamp to your home Wi-Fi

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

## Step 5: Control the lamp

### The quick way: the lamp's own page

On a phone or computer on your home Wi-Fi, open the web browser and type the lamp's name followed by **.local**. For a lamp called "Bedroom":

**http://bedroom.local**

Spaces in the name become dashes, so "Living Room" becomes **http://living-room.local**.

This works on iPhone, Mac and Windows. **On some Android phones, `.local` addresses don't open.** If so, use the control page below. It shows each lamp's address, which works on any phone.

### The control page for all your lamps (optional)

This is the Prism Lamp app from Step 1. It shows all your lamps together and finds new lamps by itself. Run it on a computer that stays on at home: a laptop, a PC, or a small computer like a Raspberry Pi.

1. Open the app (Step 1). Within about a minute your lamp appears on its own, with its address (numbers like **192.168.0.73**) on its card. If it doesn't, press **Add lamp** and type the lamp's address.
2. The app's window shows the address for your phone, such as **http://192.168.0.20:8080/app**. Open it on your phone (on the same Wi-Fi) and add it to your home screen.
3. Keep the app's window open while you use the lamps.

A technical person may run the control page with **Docker** or **Node.js** instead (see the README). It works the same way.

**Keep the control page at home.** It has no password, so don't make it reachable from the internet.

## Step 6: Teach the lamp "closed" and "open"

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
3. The lamp forgets its Wi-Fi and the **PrismLamp-...** network appears again. Go back to **Step 4**.

You can also hold the **BOOT** button on the ESP32 for 3 seconds while plugging in the power.

---

## The Arduino way (only if you can't use the app)

Without Chrome or Edge, or to change the program itself, you can flash with the free Arduino IDE instead of Step 2.

1. Download the lamp's files: go to **https://github.com/davinedison/prism-lamp**, click the green **Code** button, then **Download ZIP**, and unzip it. You get a folder called **prism-lamp-main**.
2. Install **Arduino IDE** from **https://www.arduino.cc/en/software**, and open it.
3. Click the **board icon** on the left (**Boards Manager**), search **esp32**, and install **esp32 by Espressif Systems**.
4. Click the **books icon** (**Library Manager**), search **ESP32Servo**, and install **ESP32Servo by Kevin Harrington**.
5. **File → Open**: **prism-lamp-main → firmware → prism_lamp → prism_lamp.ino**.
6. In the **Select Board** drop-down choose **Select other board and port...**, pick **ESP32 Dev Module** and your port (Mac: **/dev/cu.usbserial-...**, Windows: **COM3** or similar), and click **OK**.
7. Click the **→ arrow button** (**Upload**) and wait for **"Done uploading"**.

If the upload fails with **"port busy"**, quit Arduino IDE completely (on a Mac, **Cmd + Q**) and try again.

---

## Something's not right?

| What you see | What to try |
|---|---|
| The computer doesn't find the ESP32 (no port) | Use another USB cable (some only charge). Try another USB socket. On Windows, install the CH340 driver (Step 2) |
| Windows or the Mac won't open the app | Windows: **More info → Run anyway**. Mac: **System Settings → Privacy & Security → Open Anyway** (Step 1) |
| The lamp program won't install | Use Chrome or Edge, on the computer running the app. Close any other program that uses the board (such as Arduino IDE) |
| No PrismLamp network on the phone | Wait a minute. Then use the reset wires (see "Make the lamp forget its Wi-Fi") |
| The lamp doesn't join your Wi-Fi (the PrismLamp network comes back) | Check the Wi-Fi password. Use the **2.4 GHz** network, not the 5G one |
| The lamp doesn't appear on the control page | Make sure the computer and the lamp are on the same Wi-Fi. Wait a minute. Or press **Add lamp** and type the lamp's address |
| **bedroom.local** doesn't open | Some Android phones can't open `.local` addresses: use the control page instead |
| The motor doesn't move | Check that it's the 180° servo, and that the red, brown and orange wires go where the table in Step 3 says. The motor needs power from the USB-C power board |
| The motor buzzes, hums or gets warm | It's pushing against the end. Redo Step 6, stopping 1–2° earlier |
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
| **Arduino IDE** | A free program for flashing boards like the ESP32 (only for the Arduino way) |
| **Port** | The name your computer gives the plugged-in board, such as COM3 or /dev/cu.usbserial-... |
| **Pin** | One of the small metal legs along the edges of the ESP32 board |
| **GND** | "Ground": the minus (−) side of the power |
| **5V / VIN** | The pin where the ESP32 gets its power |
| **.local address** | A name like bedroom.local that finds the lamp on your home Wi-Fi without numbers |
| **IP address** | A device's number on your home Wi-Fi, such as 192.168.0.73 |
| **Prism Lamp app** | The double-click program that flashes new lamps and runs the control page |
| **Docker / Node.js** | Other ways to run the control page, used by more technical people |

A printable version of everything, for lamp owners: the [user manual (PDF)](docs/Prism_Lamp_User_Manual.pdf). For the technical details, see the [README](README.md) and the [full guide (PDF)](docs/Prism_Lamp_How_To_Use.pdf).
