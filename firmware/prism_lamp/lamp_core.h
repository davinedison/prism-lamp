// Prism Lamp - motion core (plain C++, no Arduino dependencies).
// Shared by the ESP32 firmware (prism_lamp.ino) and the desktop simulator (../../simulator).
//
// Position is "percent open": 0 = closed (slats overlap, 12 deg), 100 = fully open (90 deg).
// The servo horn drives the tilt ring through a pin in a vertical slot; the horn angle for a
// given slat angle comes from the CAD kinematics (cad_v2/lamp_prism.py).
#pragma once
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

namespace prism {

static const char* FW_VERSION = "1.4.1";

// Horn angle from vertical (deg) at 0, 5, 10 ... 100 % open (slats 12 -> 90 deg).
// Generated from cad_v2/lamp_prism.py v2.8 (servo arm 8 mm instead of 12: more push, the horn swings ~64 deg).
static const float HORN_TABLE[21] = {
    31.285f, 28.565f, 25.716f, 22.755f, 19.696f, 16.552f, 13.336f, 10.061f, 6.738f, 3.381f, 0.000f,
    -3.393f, -6.785f, -10.166f, -13.522f, -16.841f, -20.109f, -23.313f, -26.438f, -29.468f, -32.385f};

// Hard stops in the ring are at slat 11 deg (horn +31.96) and 92 deg (horn -33.83).
// Never command the horn past these minus a small margin, even with odd calibration.
static const float HORN_LIMIT_POS = 31.8f;
static const float HORN_LIMIT_NEG = -33.6f;

// MG90S / SG90: 500..2400 us covers ~180 deg.
static const float US_PER_DEG = (2400.0f - 500.0f) / 180.0f;

struct Config {
  int center_us = 1500;     // pulse that puts the horn exactly vertical (calibrate per servo)
  int dir = 1;              // +1 or -1 (flip if the slats move the wrong way)
  float speed = 33.0f;      // % per second (full travel ~3 s)
  float accel = 120.0f;     // % per second^2 (soft start / stop)
  uint32_t hold_ms = 1500;  // keep driving the servo this long after arriving, then release it
  bool release_when_idle = true;
  // v1.2: your own end positions, found by moving the servo by hand in the web app. 0 = not set
  // (then center_us/dir + the CAD table are used). When both are set, 0 % = closed_us and 100 % = open_us,
  // with the same in-between curve as the CAD table, so the slats still move evenly.
  int closed_us = 0;
  int open_us = 0;
};

static const int PULSE_MIN = 500, PULSE_MAX = 2500;   // what the servo library accepts


inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

// v1.3: servo angle in degrees, the same as plain Arduino code: servo.attach(pin); servo.write(deg)
// maps 0..180 deg onto 544..2400 us (so 90 deg = 1472 us). Used for tuning, the API and the serial log.
static const float DEG_US_0 = 544.0f, DEG_US_180 = 2400.0f;
inline float usToDeg(float us) {
  float d = (us - DEG_US_0) * 180.0f / (DEG_US_180 - DEG_US_0);
  float r = roundf(d);
  return (r - d >= 0.0f && r - d < 0.1f) ? r : d;   // servo.write rounds down: 904 us shows as 35.0, not 34.9
}
// rounds down like the library's map(), so whole degrees give exactly what servo.write(deg) sends (35 -> 904 us).
// v1.4.1: not limited to 0-180 any more: anything the servo library accepts, 500-2500 us = about -4.3 to 189.7 deg
static const float DEG_MIN = -4.3f, DEG_MAX = 189.7f;
inline int degToUs(float deg) {
  int us = (int)floorf(DEG_US_0 + deg * (DEG_US_180 - DEG_US_0) / 180.0f + 1e-3f);
  return us < PULSE_MIN ? PULSE_MIN : (us > PULSE_MAX ? PULSE_MAX : us);
}

inline float hornForPercent(float pct) {
  pct = clampf(pct, 0.0f, 100.0f);
  int i = (int)(pct / 5.0f);
  if (i > 19) i = 19;
  float f = (pct - i * 5.0f) / 5.0f;
  return HORN_TABLE[i] + f * (HORN_TABLE[i + 1] - HORN_TABLE[i]);
}

inline bool hasEndpoints(const Config& c) { return c.closed_us > 0 && c.open_us > 0 && c.closed_us != c.open_us; }

inline int pulseForPercent(float pct, const Config& c) {
  if (hasEndpoints(c)) {
    float h0 = HORN_TABLE[0], h1 = HORN_TABLE[20];
    float s = (hornForPercent(pct) - h0) / (h1 - h0);   // 0..1, same shape as the CAD curve
    float us = c.closed_us + s * (c.open_us - c.closed_us);
    return (int)lroundf(clampf(us, (float)PULSE_MIN, (float)PULSE_MAX));
  }
  float horn = clampf(hornForPercent(pct), HORN_LIMIT_NEG, HORN_LIMIT_POS);
  float us = c.center_us + c.dir * horn * US_PER_DEG;
  return (int)lroundf(clampf(us, 500.0f, 2500.0f));
}

// Trapezoidal motion: accelerates, cruises at `speed`, decelerates to land exactly on target.
class Motion {
 public:
  float position = 0;   // % open, what the servo is currently commanded to
  float target = 0;
  float velocity = 0;   // % per second (signed)
  bool moving = false;
  uint32_t arrived_ms = 0;

  void reset(float pct) { position = target = clampf(pct, 0, 100); velocity = 0; moving = false; }
  void setTarget(float pct) { target = clampf(pct, 0, 100); if (fabsf(target - position) > 0.001f) moving = true; }
  void stop(const Config& c) {
    // ramp down from the current speed instead of an abrupt halt
    float d = velocity * velocity / (2 * c.accel);
    target = clampf(position + (velocity > 0 ? d : -d), 0, 100);
    if (fabsf(target - position) < 0.001f) { target = position; velocity = 0; moving = false; }
  }

  // Advance by dt seconds. Returns true while moving.
  bool update(float dt, const Config& c, uint32_t now_ms) {
    if (!moving) return false;
    float err = target - position;
    float dir = err > 0 ? 1.0f : -1.0f;
    float dist = fabsf(err);
    float v = velocity * dir;                       // speed toward the target (may be negative)
    float vstop = sqrtf(2.0f * c.accel * dist);     // max speed we can still stop from
    float vmax = fminf(c.speed, vstop);
    if (v < vmax) v = fminf(vmax, v + c.accel * dt);
    else v = fmaxf(vmax, v - c.accel * dt);
    float step = v * dt;
    if (step >= dist || dist < 0.02f) {
      position = target; velocity = 0; moving = false; arrived_ms = now_ms;
      return false;
    }
    position += dir * step;
    velocity = dir * v;
    return true;
  }
};

// ---- tiny JSON helpers (flat objects only; enough for this API, no library needed) ----
inline const char* jsonFind(const char* json, const char* key) {
  char pat[48];
  snprintf(pat, sizeof(pat), "\"%s\"", key);
  const char* p = strstr(json, pat);
  if (!p) return nullptr;
  p += strlen(pat);
  while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
  if (*p != ':') return nullptr;
  p++;
  while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
  return p;
}

inline bool jsonNumber(const char* json, const char* key, float* out) {
  const char* p = jsonFind(json, key);
  if (!p) return false;
  if (*p == '"') p++;                               // accept "50" as well as 50
  char* end;
  float v = strtof(p, &end);
  if (end == p || !isfinite(v)) return false;
  *out = v;
  return true;
}

inline bool jsonBool(const char* json, const char* key, bool* out) {
  const char* p = jsonFind(json, key);
  if (!p) return false;
  if (strncmp(p, "true", 4) == 0) { *out = true; return true; }
  if (strncmp(p, "false", 5) == 0) { *out = false; return true; }
  return false;
}

// Copies a string value (handles \" and \\ escapes). Returns false if missing or too long.
inline bool jsonString(const char* json, const char* key, char* out, size_t cap) {
  const char* p = jsonFind(json, key);
  if (!p || *p != '"') return false;
  p++;
  size_t n = 0;
  while (*p && *p != '"') {
    char ch = *p++;
    if (ch == '\\' && *p) ch = *p++;
    if (n + 1 >= cap) return false;
    out[n++] = ch;
  }
  if (*p != '"') return false;
  out[n] = 0;
  return true;
}

// Escapes a string for JSON output into out (always NUL-terminated).
inline void jsonEscape(const char* in, char* out, size_t cap) {
  size_t n = 0;
  for (; *in && n + 2 < cap; in++) {
    unsigned char ch = (unsigned char)*in;
    if (ch == '"' || ch == '\\') { out[n++] = '\\'; out[n++] = ch; }
    else if (ch < 0x20) { continue; }
    else out[n++] = ch;
  }
  out[n] = 0;
}

}  // namespace prism
