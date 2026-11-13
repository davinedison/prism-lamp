// mDNS stand-in: logs what the lamp would advertise.
#pragma once
#include "Arduino.h"
class MDNSResponder {
 public:
  bool begin(const char* host) { fprintf(stderr, "[sim] mDNS %s.local\n", host); return true; }
  void addService(const char* s, const char* p, int port) { fprintf(stderr, "[sim] mDNS service _%s._%s:%d\n", s, p, port); }
  void addServiceTxt(const char*, const char*, const char* k, const char* v) { fprintf(stderr, "[sim] mDNS txt %s=%s\n", k, v); }
};
inline MDNSResponder MDNS;
