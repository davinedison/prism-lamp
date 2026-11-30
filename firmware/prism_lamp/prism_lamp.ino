/*
  Prism Lamp - ESP32 firmware (slat motor + Wi-Fi API)

  Hardware
    - ESP32 DevKit (30/38 pin)
    - MG90S servo (180 deg, NOT the 360 / continuous version)
        signal -> GPIO 18, red -> 5 V (USB-C breakout +), brown -> GND (breakout -)
    - 470 uF capacitor across servo + and -
    - Wi-Fi reset wires (inside the top lid): a jumper on GPIO 27 (D27) and a jumper on GND, left apart.
        Join them for 5 s at any time -> saved Wi-Fi is erased and the lamp restarts into its setup network.
        It fires once per joining: the wires can stay joined through the restart; separate them afterwards.
        (Holding the DevKit's BOOT button for 3 s while powering on still erases Wi-Fi too.)

  First start
    No Wi-Fi saved -> the lamp opens its own network "PrismLamp-XXXX" (password: prismlamp).
    Join it with a phone, a setup page opens (or go to http://192.168.4.1), pick your Wi-Fi.
    The lamp restarts and joins your Wi-Fi as http://<name>.local (default prism-lamp-xxxx.local).

  HTTP API (JSON, CORS enabled, used by the Prism web app)
    GET  /api/state                 -> {"id","name","open","position","moving","fw","ip","rssi",...}
    POST /api/open    {"open": 0-100}   (or /api/open?value=0-100)
    POST /api/stop
    GET  /api/config                -> {"name","center_us","dir","speed","release_when_idle","closed_us","open_us"}
    POST /api/config  {"name"?, "center_us"?, "dir"?, "speed"?, "release_when_idle"?, "closed_us"?, "open_us"?}
                      closed_us / open_us: your own end pulses (0 = use the CAD table and center_us)
    POST /api/servo   {"deg": -4.3-189.7} or {"us": 500-2500}  hold the servo there (tuning); /api/open or /api/stop ends it
                      (deg is like servo.write(): 0-180 -> 544-2400 us, 90 = 1472 us; v1.4.1 also a bit past both ends, to 500-2500 us)
    GET  /api/wifi/scan             -> [{"ssid","rssi","secure"}]
    POST /api/wifi    {"ssid","password","name"?}   saves and restarts
    POST /api/reboot

  Libraries: ESP32Servo (Kevin Harrington) - everything else ships with the ESP32 Arduino core.
*/
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <ESP32Servo.h>
#include "lamp_core.h"

using namespace prism;

// ---------------- pins / constants ----------------
static const int SERVO_PIN = 18;
// v1.3.1: end positions measured on the real lamp (servo degrees, like servo.write): fully closed at 90 deg,
// fully open at 35 deg. Used until other ends are saved in the web app; "reset_ends" goes back to these.
static const float DEFAULT_CLOSED_DEG = 90.0f;
static const float DEFAULT_OPEN_DEG = 35.0f;
static const int BOOT_BTN_PIN = 0;    // DevKit BOOT button (GPIO0); the ESP32 core already defines BOOT_PIN
static const int RESET_PIN = 27;                    // v1.1: Wi-Fi reset wires (join D27 to GND)
static const uint32_t RESET_HOLD_MS = 5000;         // how long they must stay joined
static const uint32_t BOOT_HOLD_MS = 3000;          // BOOT button hold at power-up
static const char* AP_PASSWORD = "prismlamp";      // setup network password (8+ chars)
static const uint32_t WIFI_TIMEOUT_MS = 20000;

// ---------------- state ----------------
Servo servo;
WebServer server(80);
DNSServer dns;
Preferences prefs;
Config cfg;
Motion motion;

char lampId[16];          // e.g. "a1b2c3" from the MAC
char lampName[33];        // user name, also the mDNS host
char hostName[33];
bool apMode = false;
bool servoOn = false;
uint32_t lastTick = 0;
uint32_t restartAt = 0;
float savedPct = -1;
int manualUs = 0;           // v1.2: >0 while tuning: the servo is held at this pulse (set by POST /api/servo)
int lastUs = 0;             // last pulse sent to the servo (shown in /api/state)
uint32_t manualAt = 0;
uint32_t lastPosLog = 0;    // serial log of the servo while it moves (every 250 ms)
bool wasMoving = false;
char serialLine[16];
uint8_t serialLen = 0;
uint32_t resetDownAt = 0;   // when the reset wires were joined (0 = apart)
bool resetArmed = false;    // only armed after the wires have been seen apart (so joined wires fire once)

// ---------------- helpers ----------------
bool resetPressed() { return digitalRead(RESET_PIN) == LOW || digitalRead(BOOT_BTN_PIN) == LOW; }

void forgetWifi() {
  prefs.remove("ssid");
  prefs.remove("pass");
  Serial.println("Wi-Fi settings cleared");
}

// Reset wires while running: joined for RESET_HOLD_MS -> forget Wi-Fi and restart into setup mode.
// Fires once per joining: after a reset (or if they are already joined at power-up) it waits until the wires
// are apart again before it can fire, so wires left joined don't cause a restart loop.
void checkResetButton(uint32_t now) {
  if (!resetPressed()) { resetDownAt = 0; resetArmed = true; return; }
  if (!resetArmed) return;
  if (resetDownAt == 0) { resetDownAt = now ? now : 1; return; }
  uint32_t held = now - resetDownAt;
  if (held >= RESET_HOLD_MS && !restartAt) {
    Serial.println("Reset button held: forgetting Wi-Fi");
    forgetWifi();
    restartAt = now + 200;
  }
}

void slugify(const char* in, char* out, size_t cap) {
  size_t n = 0;
  bool dash = false;
  for (; *in && n + 1 < cap; in++) {
    char ch = *in;
    if (ch >= 'A' && ch <= 'Z') ch = ch - 'A' + 'a';
    bool ok = (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9');
    if (ok) { out[n++] = ch; dash = false; }
    else if (!dash && n > 0) { out[n++] = '-'; dash = true; }
  }
  while (n > 0 && out[n - 1] == '-') n--;
  out[n] = 0;
}

void servoPulse(int us) {
  if (!servoOn) {
    servo.setPeriodHertz(50);
    servo.attach(SERVO_PIN, PULSE_MIN, PULSE_MAX);
    // v1.2.2: 16-bit PWM timer = 0.3 us steps. The library default (10 bits) only has ~19.5 us steps (~1.9 deg
    // of servo), so slow moves came out as visible jumps. Must come after attach(): attach() resets it to 10.
    servo.setTimerWidth(16);
    if (!servo.attached()) Serial.printf("Servo: could not start the signal on GPIO %d\n", SERVO_PIN);
    servoOn = true;
  }
  servo.writeMicroseconds(us);
  lastUs = us;
}

void servoWrite(float pct) { manualUs = 0; servoPulse(pulseForPercent(pct, cfg)); }

void servoRelease() {
  if (servoOn) {
    servo.detach();
    servoOn = false;
    Serial.printf("Servo released at %.1f deg (%d us) (no signal now; turning it by hand is not measured)\n",
                  usToDeg(lastUs), lastUs);
  }
}

// Serial monitor (115200): where the servo is being told to be. The servo has no position sensor, so this is
// the commanded pulse, not a measurement.
void logServo(const char* what) {
  int us = lastUs ? lastUs : pulseForPercent(motion.position, cfg);
  Serial.printf("Servo %s: %.1f deg (%d us)  |  %.1f %% open (target %.1f %%)%s\n", what, usToDeg(us), us,
                motion.position, motion.target, manualUs ? "  [set by hand]" : (servoOn ? "" : "  [released]"));
}

// v1.3.3: flipping the direction also swaps the saved closed / open ends (they used to ignore the direction,
// so "Reverse direction" did nothing once the ends were set). Only on a real change: the web app sends dir on every save.
void setDir(int d) {
  if (d == cfg.dir) return;
  if (prefs.isKey("cls") || prefs.isKey("opn")) {
    int c = prefs.getInt("cls", degToUs(cfg.dir > 0 ? DEFAULT_CLOSED_DEG : DEFAULT_OPEN_DEG));
    int o = prefs.getInt("opn", degToUs(cfg.dir > 0 ? DEFAULT_OPEN_DEG : DEFAULT_CLOSED_DEG));
    prefs.putInt("cls", o);
    prefs.putInt("opn", c);
  }
  cfg.dir = d;
  prefs.putInt("dir", d);
}

void loadConfig() {
  cfg.center_us = prefs.getInt("ctr", 1500);
  cfg.dir = prefs.getInt("dir", 1) >= 0 ? 1 : -1;
  cfg.speed = prefs.getFloat("spd", 33.0f);
  cfg.release_when_idle = prefs.getBool("rel", true);
  // 0 saved = use the CAD table instead. v1.3.3: reversed, the default ends swap (closed 35 / open 90 deg)
  float defC = cfg.dir > 0 ? DEFAULT_CLOSED_DEG : DEFAULT_OPEN_DEG, defO = cfg.dir > 0 ? DEFAULT_OPEN_DEG : DEFAULT_CLOSED_DEG;
  cfg.closed_us = prefs.getInt("cls", degToUs(defC));
  cfg.open_us = prefs.getInt("opn", degToUs(defO));
  String n = prefs.getString("name", "");
  if (n.length() == 0) snprintf(lampName, sizeof(lampName), "Prism Lamp %s", lampId + 2);
  else snprintf(lampName, sizeof(lampName), "%s", n.c_str());
  char slug[33];
  slugify(lampName, slug, sizeof(slug));
  if (strlen(slug) == 0) snprintf(slug, sizeof(slug), "prism-lamp-%s", lampId + 2);
  snprintf(hostName, sizeof(hostName), "%s", slug);
}

void sendCors() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Cache-Control", "no-store");
}

void sendJson(int code, const String& body) {
  sendCors();
  server.send(code, "application/json", body);
}

void sendError(int code, const char* msg) {
  char buf[128];
  snprintf(buf, sizeof(buf), "{\"error\":\"%s\"}", msg);
  sendJson(code, String(buf));
}

String body() { return server.hasArg("plain") ? server.arg("plain") : String(""); }

String stateJson() {
  char name[70];
  jsonEscape(lampName, name, sizeof(name));
  char buf[420];
  snprintf(buf, sizeof(buf),
           "{\"id\":\"%s\",\"name\":\"%s\",\"host\":\"%s.local\",\"open\":%.1f,\"position\":%.1f,"
           "\"moving\":%s,\"pulse_us\":%d,\"angle\":%.1f,\"manual\":%s,\"fw\":\"%s\",\"ip\":\"%s\",\"rssi\":%d,\"mode\":\"%s\",\"uptime\":%lu}",
           lampId, name, hostName, motion.target, motion.position, motion.moving ? "true" : "false",
           lastUs ? lastUs : pulseForPercent(motion.position, cfg), usToDeg(lastUs ? lastUs : pulseForPercent(motion.position, cfg)),
           manualUs ? "true" : "false",
           FW_VERSION, (apMode ? WiFi.softAPIP() : WiFi.localIP()).toString().c_str(),
           apMode ? 0 : (int)WiFi.RSSI(), apMode ? "setup" : "wifi", (unsigned long)(millis() / 1000));
  return String(buf);
}

String configJson() {
  char name[70];
  jsonEscape(lampName, name, sizeof(name));
  char buf[360];
  snprintf(buf, sizeof(buf), "{\"name\":\"%s\",\"center_us\":%d,\"dir\":%d,\"speed\":%.1f,\"release_when_idle\":%s,"
           "\"closed_us\":%d,\"open_us\":%d,\"closed_deg\":%.1f,\"open_deg\":%.1f}",
           name, cfg.center_us, cfg.dir, cfg.speed, cfg.release_when_idle ? "true" : "false", cfg.closed_us, cfg.open_us,
           cfg.closed_us ? usToDeg(cfg.closed_us) : 0.0f, cfg.open_us ? usToDeg(cfg.open_us) : 0.0f);
  return String(buf);
}

// ---------------- pages ----------------
// Small built-in control page (the full UI is the Prism web app). Same API.
const char CONTROL_PAGE[] PROGMEM = R"HTML(<!doctype html><html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Prism Lamp</title><style>
:root{--ink:#141210;--bg:#f6f3ef;--brown:#5a3b28}*{box-sizing:border-box}
body{margin:0;font-family:system-ui,sans-serif;background:var(--bg);color:var(--ink);padding:28px 20px;max-width:460px;margin:auto}
h1{font-size:30px;margin:0 0 4px}p{margin:0;color:#6b625a}.v{font-size:72px;font-weight:700;margin:28px 0 8px}
input[type=range]{width:100%;accent-color:var(--brown);height:36px}.b{display:flex;gap:10px;margin-top:16px}
button{flex:1;padding:15px;font-size:16px;border:1.5px solid var(--ink);border-radius:999px;background:none;color:var(--ink)}
button.p{background:var(--ink);color:#fff}</style></head><body>
<h1 id=n>Prism Lamp</h1><p id=st>connecting...</p><div class=v><span id=v>0</span>%</div>
<input id=s type=range min=0 max=100 value=0><div class=b><button onclick=go(0)>Close</button>
<button onclick=go(50)>Half</button><button class=p onclick=go(100)>Open</button></div>
<script>const $=i=>document.getElementById(i);let t,drag=0;
function go(a){$('s').value=a;$('v').textContent=a;clearTimeout(t);t=setTimeout(()=>fetch('/api/open',{method:'POST',
headers:{'Content-Type':'application/json'},body:JSON.stringify({open:+a})}),60)}
$('s').oninput=()=>{drag=1;go($('s').value)};$('s').onchange=()=>drag=0;
async function poll(){try{const s=await(await fetch('/api/state')).json();$('n').textContent=s.name;
$('st').textContent=s.moving?'moving...':'ready - '+s.host;if(!drag){$('s').value=Math.round(s.open);$('v').textContent=Math.round(s.open)}}
catch(e){$('st').textContent='offline'}setTimeout(poll,1000)}poll()</script></body></html>)HTML";

const char SETUP_PAGE[] PROGMEM = R"HTML(<!doctype html><html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Prism Lamp setup</title><style>
body{margin:0;font-family:system-ui,sans-serif;background:#f6f3ef;color:#141210;padding:28px 20px;max-width:460px;margin:auto}
h1{font-size:28px;margin:0 0 6px}label{display:block;margin:18px 0 6px;font-weight:600}
input,select{width:100%;padding:13px;font-size:16px;border:1.5px solid #141210;border-radius:12px;background:#fff;box-sizing:border-box}
button{width:100%;margin-top:22px;padding:15px;font-size:16px;border:0;border-radius:999px;background:#141210;color:#fff}
small{color:#6b625a}#msg{margin-top:16px}</style></head><body><h1>Prism Lamp</h1>
<small>Connect the lamp to your Wi-Fi (2.4 GHz).</small>
<label>Wi-Fi network</label><select id=ss><option>Scanning...</option></select>
<input id=sm placeholder="or type the network name" style="margin-top:8px">
<label>Password</label><input id=pw type=password>
<label>Lamp name</label><input id=nm placeholder="e.g. Bedroom lamp" maxlength=32>
<button onclick=save()>Save and connect</button><div id=msg></div>
<script>const $=i=>document.getElementById(i);
fetch('/api/wifi/scan').then(r=>r.json()).then(l=>{$('ss').innerHTML=l.map(n=>'<option>'+n.ssid.replace(/</g,'&lt;')+'</option>').join('')||'<option value="">none found</option>'});
fetch('/api/config').then(r=>r.json()).then(c=>$('nm').value=c.name);
async function save(){const ssid=$('sm').value||$('ss').value;if(!ssid){$('msg').textContent='Pick a network first.';return}
await fetch('/api/wifi',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ssid,password:$('pw').value,name:$('nm').value})});
$('msg').innerHTML='Saved. The lamp is restarting and joining <b>'+ssid.replace(/</g,'&lt;')+'</b>. Reconnect your phone to that Wi-Fi. The lamp shows up on the Prism website by itself within about a minute.'}</script></body></html>)HTML";

// ---------------- handlers ----------------
void handleOpen() {
  float v;
  String b = body();
  bool ok = jsonNumber(b.c_str(), "open", &v);
  if (!ok && server.hasArg("value")) { v = server.arg("value").toFloat(); ok = true; }
  if (!ok || !isfinite(v)) { sendError(400, "send {\"open\": 0-100}"); return; }
  if (manualUs) { servoWrite(motion.position); motion.arrived_ms = millis(); }   // leave tuning mode
  motion.setTarget(v);
  if (motion.moving)
    Serial.printf("Move: %.1f %% -> %.1f %%  (%.1f -> %.1f deg)\n", motion.position, motion.target,
                  usToDeg(pulseForPercent(motion.position, cfg)), usToDeg(pulseForPercent(motion.target, cfg)));
  sendJson(200, stateJson());
}

void handleConfig() {
  if (server.method() == HTTP_POST) {
    String b = body();
    const char* j = b.c_str();
    float f;
    bool b2;
    char name[33];
    if (jsonString(j, "name", name, sizeof(name)) && strlen(name) > 0) { prefs.putString("name", name); }
    if (jsonNumber(j, "center_us", &f)) { cfg.center_us = (int)clampf(f, 1000, 2000); prefs.putInt("ctr", cfg.center_us); }
    if (jsonNumber(j, "dir", &f)) setDir(f < 0 ? -1 : 1);
    if (jsonBool(j, "reverse", &b2)) setDir(b2 ? -1 : 1);
    if (jsonNumber(j, "speed", &f)) { cfg.speed = clampf(f, 5, 100); prefs.putFloat("spd", cfg.speed); }
    if (jsonBool(j, "release_when_idle", &b2)) { cfg.release_when_idle = b2; prefs.putBool("rel", b2); }
    // 0 clears an end position (back to the CAD table)
    if (jsonNumber(j, "closed_us", &f)) prefs.putInt("cls", f <= 0 ? 0 : (int)clampf(f, PULSE_MIN, PULSE_MAX));
    if (jsonNumber(j, "open_us", &f)) prefs.putInt("opn", f <= 0 ? 0 : (int)clampf(f, PULSE_MIN, PULSE_MAX));
    // v1.3: the same in servo degrees (0-180, like servo.write); a negative number clears
    if (jsonNumber(j, "closed_deg", &f)) prefs.putInt("cls", f < 0 ? 0 : degToUs(f));
    if (jsonNumber(j, "open_deg", &f)) prefs.putInt("opn", f < 0 ? 0 : degToUs(f));
    if (jsonBool(j, "reset_ends", &b2) && b2) { prefs.remove("cls"); prefs.remove("opn"); }   // back to 90 / 35 deg
    loadConfig();
    // show calibration changes immediately at the current position (while tuning by hand, keep holding
    // the hand-set pulse, so saving "this is closed" doesn't make the servo jump)
    if (manualUs) manualAt = millis();
    else { servoWrite(motion.position); motion.arrived_ms = millis(); }
    if (cfg.closed_us || cfg.open_us)
      Serial.printf("Servo ends: closed %.1f deg, open %.1f deg (%d / %d us; 0 = not set)\n",
                    cfg.closed_us ? usToDeg(cfg.closed_us) : 0.0f, cfg.open_us ? usToDeg(cfg.open_us) : 0.0f, cfg.closed_us, cfg.open_us);
    else
      Serial.printf("Servo ends: from the CAD table, centre %d us, direction %d\n", cfg.center_us, cfg.dir);
  }
  sendJson(200, configJson());
}

// v1.2 tuning: hold the servo at a raw pulse so the closed / open positions can be found by eye.
// Any /api/open or /api/stop goes back to normal control.
void handleServo() {
  float v;
  String b = body();
  int us;
  if (jsonNumber(b.c_str(), "deg", &v)) us = degToUs(v);             // servo angle like servo.write(), -4.3..189.7 (500-2500 us)
  else if (jsonNumber(b.c_str(), "us", &v)) us = (int)clampf(v, PULSE_MIN, PULSE_MAX);
  else { sendError(400, "send {\"deg\": -4.3-189.7} or {\"us\": 500-2500}"); return; }
  motion.reset(motion.position);   // cancel any move
  servoPulse(us);
  manualUs = us;
  manualAt = millis();
  logServo("set");
  sendJson(200, stateJson());
}

void handleScan() {
  int n = WiFi.scanNetworks();
  String out = "[";
  for (int i = 0; i < n && i < 20; i++) {
    char ss[70];
    jsonEscape(WiFi.SSID(i).c_str(), ss, sizeof(ss));
    if (strlen(ss) == 0) continue;
    char item[120];
    snprintf(item, sizeof(item), "%s{\"ssid\":\"%s\",\"rssi\":%d,\"secure\":%s}", out.length() > 1 ? "," : "", ss,
             (int)WiFi.RSSI(i), WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? "false" : "true");
    out += item;
  }
  out += "]";
  sendJson(200, out);
}

void handleWifi() {
  String b = body();
  char ssid[33], pass[65], name[33];
  if (!jsonString(b.c_str(), "ssid", ssid, sizeof(ssid)) || strlen(ssid) == 0) { sendError(400, "ssid required"); return; }
  if (!jsonString(b.c_str(), "password", pass, sizeof(pass))) pass[0] = 0;
  prefs.putString("ssid", ssid);
  prefs.putString("pass", pass);
  if (jsonString(b.c_str(), "name", name, sizeof(name)) && strlen(name) > 0) prefs.putString("name", name);
  sendJson(200, "{\"ok\":true,\"restarting\":true}");
  restartAt = millis() + 1500;   // let the response go out first
}

void setupRoutes() {
  server.on("/", HTTP_GET, [] {
    if (apMode) server.send_P(200, "text/html", SETUP_PAGE);
    else server.send_P(200, "text/html", CONTROL_PAGE);
  });
  server.on("/setup", HTTP_GET, [] { server.send_P(200, "text/html", SETUP_PAGE); });
  server.on("/api/state", HTTP_GET, [] { sendJson(200, stateJson()); });
  server.on("/api/open", HTTP_POST, handleOpen);
  server.on("/api/open", HTTP_GET, handleOpen);
  server.on("/api/stop", HTTP_POST, [] {
    if (manualUs) { servoWrite(motion.position); motion.arrived_ms = millis(); }
    motion.stop(cfg);
    sendJson(200, stateJson());
  });
  server.on("/api/servo", HTTP_POST, handleServo);
  server.on("/api/config", HTTP_GET, handleConfig);
  server.on("/api/config", HTTP_POST, handleConfig);
  server.on("/api/wifi/scan", HTTP_GET, handleScan);
  server.on("/api/wifi", HTTP_POST, handleWifi);
  server.on("/api/reboot", HTTP_POST, [] { sendJson(200, "{\"ok\":true}"); restartAt = millis() + 500; });
  server.onNotFound([] {
    if (server.method() == HTTP_OPTIONS) { sendCors(); server.send(204); return; }
    if (apMode) {   // captive portal: send every unknown page to the setup page
      server.sendHeader("Location", "http://192.168.4.1/", true);
      server.send(302, "text/plain", "");
      return;
    }
    sendError(404, "not found");
  });
}

// ---------------- Wi-Fi ----------------
bool connectWifi() {
  String ssid = prefs.getString("ssid", "");
  if (ssid.length() == 0) return false;
  String pass = prefs.getString("pass", "");
  WiFi.mode(WIFI_STA);
  WiFi.setHostname(hostName);
  WiFi.setAutoReconnect(true);
  WiFi.begin(ssid.c_str(), pass.c_str());
  Serial.printf("Joining %s", ssid.c_str());
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < WIFI_TIMEOUT_MS) {
    delay(250);
    Serial.print('.');
  }
  Serial.println();
  return WiFi.status() == WL_CONNECTED;
}

void startSetupAp() {
  apMode = true;
  char apName[32];
  snprintf(apName, sizeof(apName), "PrismLamp-%s", lampId + 2);
  WiFi.mode(WIFI_AP_STA);   // STA part lets the setup page scan for networks
  WiFi.softAP(apName, AP_PASSWORD);
  dns.start(53, "*", WiFi.softAPIP());
  Serial.printf("Setup network: %s (password %s), open http://%s\n", apName, AP_PASSWORD,
                WiFi.softAPIP().toString().c_str());
}

// ---------------- setup / loop ----------------
void setup() {
  Serial.begin(115200);
  delay(50);
  pinMode(BOOT_BTN_PIN, INPUT_PULLUP);
  pinMode(RESET_PIN, INPUT_PULLUP);

  uint64_t mac = ESP.getEfuseMac();
  snprintf(lampId, sizeof(lampId), "%06llx", (unsigned long long)(mac >> 24) & 0xFFFFFFULL);

  prefs.begin("prism", false);

  // Hold BOOT for 3 s at power-up -> forget Wi-Fi. (The reset wires are NOT checked here: if they are still
  // joined from a reset just done, the lamp must simply start; checkResetButton waits until they're apart.)
  if (digitalRead(BOOT_BTN_PIN) == LOW) {
    uint32_t t0 = millis();
    while (digitalRead(BOOT_BTN_PIN) == LOW && millis() - t0 < BOOT_HOLD_MS) delay(10);
    if (millis() - t0 >= BOOT_HOLD_MS) forgetWifi();
  }

  loadConfig();
  savedPct = prefs.getFloat("pct", 0);
  motion.reset(savedPct);
  servoWrite(motion.position);         // hold the last position from the start
  motion.arrived_ms = millis();
  logServo("start");
  Serial.println("Serial: type ? for the servo position, -4..190 to set the servo angle (deg), u500-u2500 for a pulse in us, "
                 "o0-o100 to open %");

  if (!connectWifi()) startSetupAp();
  else Serial.printf("Connected: http://%s  or  http://%s.local\n", WiFi.localIP().toString().c_str(), hostName);

  if (MDNS.begin(hostName)) {
    MDNS.addService("http", "tcp", 80);
    MDNS.addService("prismlamp", "tcp", 80);
    MDNS.addServiceTxt("prismlamp", "tcp", "id", (const char*)lampId);
    MDNS.addServiceTxt("prismlamp", "tcp", "fw", FW_VERSION);
  }

  setupRoutes();
  server.begin();
  lastTick = millis();
}

// Serial monitor commands (115200, send with a newline):  ?  -> where the servo is,
// -4..190 -> hold the servo at that angle in degrees (like servo.write; same as the web app's tuning),
// u500-u2500 -> the same as a pulse in us, o0-o100 -> open the slats to that %.
void readSerial() {
  while (Serial.available() > 0) {
    int ch = Serial.read();
    if (ch < 0) break;
    if (ch != '\n' && ch != '\r') {
      if (serialLen < sizeof(serialLine) - 1) serialLine[serialLen++] = (char)ch;
      continue;
    }
    serialLine[serialLen] = 0;
    const char* cmd = serialLine;
    if (cmd[0] == '?') logServo("now");
    else if (cmd[0] == 'o' || cmd[0] == 'O') {
      float v = atof(cmd + 1);
      if (manualUs) { servoWrite(motion.position); motion.arrived_ms = millis(); }
      motion.setTarget(v);
      Serial.printf("Move: %.1f %% -> %.1f %%\n", motion.position, motion.target);
    } else if ((cmd[0] >= '0' && cmd[0] <= '9') || cmd[0] == '.' || cmd[0] == '-' || cmd[0] == 'u' || cmd[0] == 'U') {
      bool isUs = cmd[0] == 'u' || cmd[0] == 'U';
      int us = isUs ? (int)clampf(atof(cmd + 1), PULSE_MIN, PULSE_MAX) : degToUs(atof(cmd));
      motion.reset(motion.position);
      servoPulse(us);
      manualUs = us;
      manualAt = millis();
      logServo("set");
    }
    serialLen = 0;
  }
}

void loop() {
  if (apMode) dns.processNextRequest();
  server.handleClient();

  uint32_t now = millis();
  checkResetButton(now);
  if (now - lastTick >= 20) {                       // 50 Hz, same as the servo frame
    float dt = (now - lastTick) / 1000.0f;
    lastTick = now;
    if (motion.moving) {
      motion.update(dt, cfg, now);
      servoWrite(motion.position);
      if (motion.moving && now - lastPosLog >= 250) { lastPosLog = now; logServo("moving"); }
    }
    if (wasMoving && !motion.moving) logServo("arrived");
    wasMoving = motion.moving;
    if (!motion.moving) {
      if (manualUs) {
        if (now - manualAt > 120000) servoRelease();   // tuning left open: let go after 2 min
      } else if (servoOn && cfg.release_when_idle && now - motion.arrived_ms > cfg.hold_ms) {
        servoRelease();                             // ring friction holds the slats; servo goes quiet
      }
    }
    if (!motion.moving && fabsf(motion.position - savedPct) > 0.05f) {
      prefs.putFloat("pct", motion.position);       // save only when a move finishes (flash wear)
      savedPct = motion.position;
    }
  }

  readSerial();
  if (restartAt && (int32_t)(millis() - restartAt) >= 0) ESP.restart();
}
