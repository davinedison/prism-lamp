// Preferences (NVS) stand-in, saved to a text file so a "reboot" keeps settings. File: SIM_PREFS.
#pragma once
#include <fstream>
#include <map>

#include "Arduino.h"

class Preferences {
 public:
  bool begin(const char* ns, bool = false) {
    const char* e = getenv("SIM_PREFS");
    path_ = std::string(e ? e : "sim_prefs.txt");
    ns_ = ns;
    load();
    return true;
  }
  int getInt(const char* k, int d = 0) { auto v = get(k); return v ? atoi(v->c_str()) : d; }
  float getFloat(const char* k, float d = 0) { auto v = get(k); return v ? strtof(v->c_str(), nullptr) : d; }
  bool getBool(const char* k, bool d = false) { auto v = get(k); return v ? *v == "1" : d; }
  String getString(const char* k, const String& d = String("")) { auto v = get(k); return v ? String(v->c_str()) : d; }
  void putInt(const char* k, int v) { set(k, std::to_string(v)); }
  void putFloat(const char* k, float v) { char b[32]; snprintf(b, sizeof(b), "%.4f", v); set(k, b); }
  void putBool(const char* k, bool v) { set(k, v ? "1" : "0"); }
  void putString(const char* k, const char* v) { set(k, v); }
  bool isKey(const char* k) { return get(k) != nullptr; }
  bool remove(const char* k) { bool had = kv_.erase(key(k)) > 0; save(); return had; }
  int writes() const { return writes_; }

 private:
  std::string key(const char* k) { return ns_ + "." + k; }
  const std::string* get(const char* k) { auto it = kv_.find(key(k)); return it == kv_.end() ? nullptr : &it->second; }
  void set(const char* k, const std::string& v) { kv_[key(k)] = v; writes_++; save(); }
  static std::string esc(const std::string& s) {
    std::string o;
    for (char c : s) { if (c == '\\') o += "\\\\"; else if (c == '\n') o += "\\n"; else if (c == '\t') o += "\\t"; else o += c; }
    return o;
  }
  static std::string unesc(const std::string& s) {
    std::string o;
    for (size_t i = 0; i < s.size(); i++) {
      if (s[i] == '\\' && i + 1 < s.size()) { char n = s[++i]; o += n == 'n' ? '\n' : n == 't' ? '\t' : n; }
      else o += s[i];
    }
    return o;
  }
  void load() {
    kv_.clear();
    std::ifstream f(path_);
    std::string line;
    while (std::getline(f, line)) {
      size_t t = line.find('\t');
      if (t != std::string::npos) kv_[line.substr(0, t)] = unesc(line.substr(t + 1));
    }
  }
  void save() {
    std::ofstream f(path_, std::ios::trunc);
    for (auto& p : kv_) f << p.first << '\t' << esc(p.second) << '\n';
    // count flash writes for the wear test
    std::ofstream w(path_ + ".writes", std::ios::app);
    w << "w\n";
  }
  std::string path_, ns_;
  std::map<std::string, std::string> kv_;
  int writes_ = 0;
};
