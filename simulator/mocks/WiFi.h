// Wi-Fi stand-in. SIM_WIFI=ok (default) -> saved network connects; SIM_WIFI=fail -> it never does.
#pragma once
#include "Arduino.h"

#define WL_CONNECTED 3
#define WL_DISCONNECTED 6

enum wifi_mode_t { WIFI_OFF = 0, WIFI_STA, WIFI_AP, WIFI_AP_STA };
enum wifi_auth_mode_t { WIFI_AUTH_OPEN = 0, WIFI_AUTH_WPA2_PSK = 3 };

class IPAddress {
 public:
  IPAddress(const char* s = "0.0.0.0") : s_(s) {}
  String toString() const { return String(s_.c_str()); }

 private:
  std::string s_;
};

class WiFiClass {
 public:
  void mode(wifi_mode_t m) { mode_ = m; }
  void setHostname(const char*) {}
  void setAutoReconnect(bool) {}
  void begin(const char* ssid, const char*) {
    const char* e = getenv("SIM_WIFI");
    connected_ = !(e && strcmp(e, "fail") == 0);
    fprintf(stderr, "[sim] WiFi.begin(%s) -> %s\n", ssid, connected_ ? "connected" : "no answer");
  }
  int status() { return connected_ ? WL_CONNECTED : WL_DISCONNECTED; }
  IPAddress localIP() { return IPAddress(connected_ ? "127.0.0.1" : "0.0.0.0"); }
  bool softAP(const char* name, const char*) {
    fprintf(stderr, "[sim] softAP %s\n", name);
    return true;
  }
  IPAddress softAPIP() { return IPAddress("192.168.4.1"); }
  int RSSI() { return -58; }
  int scanNetworks() { return 3; }
  String SSID(int i) { static const char* n[] = {"HomeNet", "Kost Lt.2", "Cafe \"Free\""}; return String(n[i % 3]); }
  int RSSI(int i) { return -45 - 12 * i; }
  wifi_auth_mode_t encryptionType(int i) { return i == 2 ? WIFI_AUTH_OPEN : WIFI_AUTH_WPA2_PSK; }

 private:
  wifi_mode_t mode_ = WIFI_OFF;
  bool connected_ = false;
};
inline WiFiClass WiFi;
