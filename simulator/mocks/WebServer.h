// WebServer stand-in backed by a real TCP socket, so browsers / the web app / tests can talk to
// the simulated lamp exactly like a real one. Port: SIM_PORT (default 8081).
#pragma once
#include <arpa/inet.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

#include <map>
#include <utility>
#include <vector>

#include "Arduino.h"

enum HTTPMethod { HTTP_ANY = 0, HTTP_GET, HTTP_POST, HTTP_PUT, HTTP_DELETE, HTTP_OPTIONS };

class WebServer {
 public:
  explicit WebServer(int port) : port_(port) {}

  void on(const char* uri, HTTPMethod m, std::function<void()> h) { routes_.push_back({uri, m, h}); }
  void on(const char* uri, std::function<void()> h) { on(uri, HTTP_ANY, h); }
  void onNotFound(std::function<void()> h) { notFound_ = h; }

  void begin() {
    const char* e = getenv("SIM_PORT");
    int port = e ? atoi(e) : (port_ == 80 ? 8081 : port_);
    fd_ = socket(AF_INET, SOCK_STREAM, 0);
    int one = 1;
    setsockopt(fd_, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));
    sockaddr_in a{};
    a.sin_family = AF_INET;
    a.sin_port = htons(port);
    const char* bind_addr = getenv("SIM_BIND");
    a.sin_addr.s_addr = inet_addr(bind_addr ? bind_addr : "0.0.0.0");
    if (bind(fd_, (sockaddr*)&a, sizeof(a)) < 0 || listen(fd_, 16) < 0) {
      perror("[sim] bind/listen");
      std::exit(2);
    }
    fcntl(fd_, F_SETFL, O_NONBLOCK);
    fprintf(stderr, "[sim] HTTP on port %d\n", port);
  }

  void handleClient() {
    int c = accept(fd_, nullptr, nullptr);
    if (c < 0) return;
    fcntl(c, F_SETFL, fcntl(c, F_GETFL) & ~O_NONBLOCK);   // macOS: accepted sockets inherit O_NONBLOCK
    timeval tv{2, 0};
    setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
    std::string req;
    char buf[4096];
    size_t need = std::string::npos;
    while (true) {
      ssize_t n = recv(c, buf, sizeof(buf), 0);
      if (n <= 0) break;
      req.append(buf, n);
      size_t he = req.find("\r\n\r\n");
      if (he != std::string::npos && need == std::string::npos) {
        size_t cl = 0;
        std::string head = req.substr(0, he);
        for (auto& ch : head) ch = tolower(ch);
        size_t p = head.find("content-length:");
        if (p != std::string::npos) cl = strtoul(head.c_str() + p + 15, nullptr, 10);
        need = he + 4 + cl;
      }
      if (need != std::string::npos && req.size() >= need) break;
    }
    client_ = c;
    sent_ = false;
    parse(req);
    dispatch();
    if (!sent_) send(500, "text/plain", "handler sent nothing");
    close(c);
  }

  // --- request accessors ---
  String arg(const char* name) {
    auto it = args_.find(name);
    return it == args_.end() ? String("") : String(it->second.c_str());
  }
  bool hasArg(const char* name) { return args_.count(name) > 0; }
  HTTPMethod method() { return method_; }
  String uri() { return String(path_.c_str()); }

  // --- responses ---
  void sendHeader(const char* name, const char* value, bool = false) { headers_.push_back({name, value}); }
  void send(int code, const char* type = nullptr, const String& body = String("")) {
    std::string out = "HTTP/1.1 " + std::to_string(code) + " " + reason(code) + "\r\n";
    for (auto& h : headers_) out += h.first + ": " + h.second + "\r\n";
    if (type) out += std::string("Content-Type: ") + type + "\r\n";
    out += "Content-Length: " + std::to_string(body.length()) + "\r\nConnection: close\r\n\r\n";
    out += body.str();
    size_t off = 0;
    while (off < out.size()) {
      ssize_t n = ::send(client_, out.data() + off, out.size() - off, 0);
      if (n <= 0) break;
      off += n;
    }
    headers_.clear();
    sent_ = true;
  }
  void send(int code, const char* type, const char* body) { send(code, type, String(body)); }
  void send_P(int code, const char* type, const char* body) { send(code, type, String(body)); }

 private:
  struct Route { std::string uri; HTTPMethod m; std::function<void()> h; };

  static std::string reason(int c) {
    switch (c) {
      case 200: return "OK"; case 204: return "No Content"; case 302: return "Found";
      case 400: return "Bad Request"; case 404: return "Not Found"; default: return "Error";
    }
  }
  static std::string urldecode(const std::string& s) {
    std::string o;
    for (size_t i = 0; i < s.size(); i++) {
      if (s[i] == '+') o += ' ';
      else if (s[i] == '%' && i + 2 < s.size()) { o += (char)strtol(s.substr(i + 1, 2).c_str(), nullptr, 16); i += 2; }
      else o += s[i];
    }
    return o;
  }
  void parse(const std::string& req) {
    args_.clear();
    headers_.clear();
    size_t sp1 = req.find(' '), sp2 = req.find(' ', sp1 + 1);
    std::string m = req.substr(0, sp1);
    std::string target = sp1 == std::string::npos ? "/" : req.substr(sp1 + 1, sp2 - sp1 - 1);
    method_ = m == "GET" ? HTTP_GET : m == "POST" ? HTTP_POST : m == "OPTIONS" ? HTTP_OPTIONS
            : m == "PUT" ? HTTP_PUT : m == "DELETE" ? HTTP_DELETE : HTTP_ANY;
    size_t q = target.find('?');
    path_ = target.substr(0, q);
    if (q != std::string::npos) {
      std::string qs = target.substr(q + 1);
      size_t i = 0;
      while (i <= qs.size()) {
        size_t amp = qs.find('&', i);
        std::string kv = qs.substr(i, amp == std::string::npos ? std::string::npos : amp - i);
        size_t eq = kv.find('=');
        if (!kv.empty()) args_[urldecode(kv.substr(0, eq))] = eq == std::string::npos ? "" : urldecode(kv.substr(eq + 1));
        if (amp == std::string::npos) break;
        i = amp + 1;
      }
    }
    size_t he = req.find("\r\n\r\n");
    if (he != std::string::npos && he + 4 < req.size()) args_["plain"] = req.substr(he + 4);
  }
  void dispatch() {
    for (auto& r : routes_)
      if (r.uri == path_ && (r.m == HTTP_ANY || r.m == method_)) { r.h(); return; }
    if (notFound_) notFound_();
  }

  int port_, fd_ = -1, client_ = -1;
  bool sent_ = false;
  HTTPMethod method_ = HTTP_GET;
  std::string path_;
  std::map<std::string, std::string> args_;
  std::vector<std::pair<std::string, std::string>> headers_;
  std::vector<Route> routes_;
  std::function<void()> notFound_;
};
