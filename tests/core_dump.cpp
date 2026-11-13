// Dumps what lamp_core.h does, for tests/test_firmware.py to check against the CAD kinematics.
//   core_dump table          -> pct,us for 0..100 % in 0.1 % steps (default calibration)
//   core_dump move A B [S]   -> t_ms,position,us of a move from A % to B % at 50 Hz (optional stop at S ms)
#include <cstdio>
#include <cstdlib>
#include <cstring>

#include "../firmware/prism_lamp/lamp_core.h"

using namespace prism;

int main(int argc, char** argv) {
  Config c;
  if (argc >= 2 && strcmp(argv[1], "table") == 0) {
    for (int i = 0; i <= 1000; i++) printf("%.1f,%d\n", i / 10.0, pulseForPercent(i / 10.0f, c));
    return 0;
  }
  if (argc >= 4 && strcmp(argv[1], "move") == 0) {
    Motion m;
    m.reset((float)atof(argv[2]));
    m.setTarget((float)atof(argv[3]));
    int stop_at = argc >= 5 ? atoi(argv[4]) : -1;
    for (int t = 0; t <= 20000; t += 20) {
      if (t == stop_at) m.stop(c);
      m.update(0.02f, c, (uint32_t)t);
      printf("%d,%.4f,%d\n", t, m.position, pulseForPercent(m.position, c));
      if (!m.moving && t > 40) break;
    }
    return 0;
  }
  fprintf(stderr, "usage: core_dump table | move FROM TO [STOP_MS]\n");
  return 1;
}
