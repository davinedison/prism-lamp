// Servo stand-in: every pulse the firmware sends is logged (time_ms,event,value) to SIM_SERVO_LOG,
// so the tests can turn pulses back into slat angles with the CAD kinematics.
#pragma once
#include "Arduino.h"

class Servo {
 public:
  void setPeriodHertz(int hz) { hz_ = hz; }
  int attach(int pin, int min_us = 544, int max_us = 2400) {
    pin_ = pin; min_ = min_us; max_ = max_us; on_ = true;
    log("attach", pin);
    return 0;
  }
  void writeMicroseconds(int us) {
    if (!on_) { log("write_while_detached", us); return; }
    if (us < min_) us = min_;
    if (us > max_) us = max_;
    if (us != last_) { log("us", us); last_ = us; }
  }
  void detach() { if (on_) log("detach", 0); on_ = false; last_ = -1; }
  bool attached() { return on_; }

 private:
  void log(const char* ev, int v) {
    if (!f_) {
      const char* p = getenv("SIM_SERVO_LOG");
      f_ = fopen(p ? p : "servo_log.csv", "a");
    }
    if (f_) { fprintf(f_, "%u,%s,%d\n", millis(), ev, v); fflush(f_); }
  }
  FILE* f_ = nullptr;
  int pin_ = -1, min_ = 544, max_ = 2400, hz_ = 50, last_ = -1;
  bool on_ = false;
};
