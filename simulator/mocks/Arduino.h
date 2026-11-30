// Minimal Arduino-core stand-in so the real ESP32 firmware compiles and runs on a desktop.
// Only what prism_lamp.ino uses. Time is real time plus whatever delay() "skipped".
#pragma once
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>

#define PROGMEM
#define LOW 0
#define HIGH 1
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2

namespace simclock {
inline std::chrono::steady_clock::time_point& start() {
  static auto t0 = std::chrono::steady_clock::now();
  return t0;
}
inline uint64_t& skipped() {
  static uint64_t s = 0;
  return s;
}
}  // namespace simclock

inline uint32_t millis() {
  auto d = std::chrono::steady_clock::now() - simclock::start();
  return (uint32_t)(std::chrono::duration_cast<std::chrono::milliseconds>(d).count() + simclock::skipped());
}
// delay() does not sleep: it moves simulated time forward (keeps Wi-Fi timeouts fast in tests).
inline void delay(uint32_t ms) { simclock::skipped() += ms; }

inline void pinMode(int, int) {}
inline int digitalRead(int pin) {
  // SIM_BOOT_HELD=1 -> BOOT (GPIO0) reads LOW for the first 3.5 s
  const char* e = getenv("SIM_BOOT_HELD");
  if (pin == 0 && e && e[0] == '1' && millis() < 3500) return LOW;
  // SIM_RESET_PRESS="from_ms,to_ms" -> the Wi-Fi reset button (GPIO27) reads LOW in that window
  const char* r = getenv("SIM_RESET_PRESS");
  if (pin == 27 && r) {
    unsigned long a = 0, b = 0;
    if (sscanf(r, "%lu,%lu", &a, &b) == 2 && millis() >= a && millis() < b) return LOW;
  }
  return HIGH;
}

class String {
 public:
  String() {}
  String(const char* c) : s_(c ? c : "") {}
  String(const std::string& x) : s_(x) {}
  explicit String(int v) : s_(std::to_string(v)) {}
  const char* c_str() const { return s_.c_str(); }
  size_t length() const { return s_.size(); }
  float toFloat() const { return strtof(s_.c_str(), nullptr); }
  long toInt() const { return strtol(s_.c_str(), nullptr, 10); }
  String& operator+=(const String& o) { s_ += o.s_; return *this; }
  String& operator+=(const char* o) { s_ += o; return *this; }
  String& operator+=(char c) { s_ += c; return *this; }
  friend String operator+(const String& a, const String& b) { return String(a.s_ + b.s_); }
  bool operator==(const String& o) const { return s_ == o.s_; }
  const std::string& str() const { return s_; }

 private:
  std::string s_;
};

struct SerialMock {
  void begin(int) {}
  void printf(const char* fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    vfprintf(stderr, fmt, ap);
    va_end(ap);
  }
  void print(const char* s) { fputs(s, stderr); }
  void print(char c) { fputc(c, stderr); }
  void println(const char* s = "") { fprintf(stderr, "%s\n", s); }
  int available() { return 0; }   // no serial input in the simulator
  int read() { return -1; }
};
inline SerialMock Serial;

struct EspMock {
  uint64_t getEfuseMac() { return 0x00A1B2C3D4E5F6ULL; }
  [[noreturn]] void restart() {
    fprintf(stderr, "[sim] ESP.restart()\n");
    fflush(nullptr);
    std::exit(3);   // the test harness starts the binary again = a reboot
  }
};
inline EspMock ESP;
