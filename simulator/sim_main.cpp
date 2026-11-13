// Desktop build of the real ESP32 firmware (../firmware/prism_lamp/prism_lamp.ino) against the mocks.
// Runs setup() once, then loop() forever, like the ESP32 does.
#include <thread>
#include "../firmware/prism_lamp/prism_lamp.ino"

int main() {
  setvbuf(stderr, nullptr, _IONBF, 0);
  setup();
  while (true) {
    loop();
    std::this_thread::sleep_for(std::chrono::microseconds(500));
  }
}
