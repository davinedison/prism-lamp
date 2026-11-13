// Captive-portal DNS stand-in (no-op on the desktop).
#pragma once
#include "WiFi.h"
class DNSServer {
 public:
  bool start(int, const char*, const IPAddress&) { return true; }
  void processNextRequest() {}
};
