"""Simulation tests for the ESP32 firmware (python3 tests/test_firmware.py).

1. lamp_core.h is compiled natively (core_dump) and every pulse it produces is turned back into a slat angle with
   the CAD kinematics (kinematics.json, generated from cad_v2/lamp_prism.py).
2. The real prism_lamp.ino is compiled against desktop mocks (../simulator) and driven over HTTP like a real lamp:
   Wi-Fi setup, API, moves, stop, reboot/power cut, calibration, limits, flash wear. The mock servo logs every pulse.
Only the Python standard library and a C++ compiler are needed.
"""
import json
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SIM_DIR = os.path.join(HERE, "..", "simulator")
SIM_BIN = os.path.join(SIM_DIR, "lamp_sim")
CORE_BIN = os.path.join(HERE, "core_dump")


def read(path):
    with open(path) as f:
        return f.read()


KIN = json.loads(read(os.path.join(HERE, "kinematics.json")))
US_PER_DEG = (2400 - 500) / 180.0
CLOSED, OPEN = KIN["closed_deg"], KIN["open_deg"]
STOP_MIN, STOP_MAX = KIN["stop_min_deg"], KIN["stop_max_deg"]


def slat_from_horn(horn):
    """Inverse kinematics: horn angle from vertical (deg) -> slat angle (deg). Horn decreases as slats open."""
    t = KIN["table"]
    if horn >= t[0][1]:
        return t[0][0]
    if horn <= t[-1][1]:
        return t[-1][0]
    for (a0, h0), (a1, h1) in zip(t, t[1:]):
        if h1 <= horn <= h0:
            return a0 + (h0 - horn) / (h0 - h1) * (a1 - a0)
    raise ValueError(horn)


def slat_from_us(us, center=1500, direction=1):
    return slat_from_horn((us - center) / US_PER_DEG * direction)


def expected_slat(pct):
    return CLOSED + max(0, min(100, pct)) / 100 * (OPEN - CLOSED)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None          # report the 302 itself; the captive-portal target only exists on a real lamp


OPENER = urllib.request.build_opener(_NoRedirect)


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class Lamp:
    """One simulated lamp = the real firmware binary with its own 'flash' file and servo log."""

    def __init__(self, wifi="ok", boot_held=False, reset_press=None):
        self.dir = tempfile.mkdtemp(prefix="lampsim_")
        self.port = free_port()
        self.wifi, self.boot_held, self.reset_press = wifi, boot_held, reset_press
        self.proc = None
        self.start()

    def env(self):
        e = dict(os.environ, SIM_PORT=str(self.port), SIM_BIND="127.0.0.1",
                 SIM_PREFS=os.path.join(self.dir, "prefs.txt"),
                 SIM_SERVO_LOG=os.path.join(self.dir, "servo.csv"), SIM_WIFI=self.wifi)
        if self.boot_held:
            e["SIM_BOOT_HELD"] = "1"
        if self.reset_press:                       # (from_ms, to_ms) the GPIO27 reset button is held
            e["SIM_RESET_PRESS"] = "%d,%d" % self.reset_press
        return e

    def start(self):
        self.boot_mark = len(self.servo_log())
        with open(os.path.join(self.dir, "serial.log"), "a") as serial:
            self.proc = subprocess.Popen([SIM_BIN], env=self.env(), stderr=serial)
        for _ in range(200):
            try:
                socket.create_connection(("127.0.0.1", self.port), 0.1).close()
                return
            except OSError:
                time.sleep(0.02)
        raise RuntimeError("simulator did not start")

    def power_cut(self):
        self.proc.send_signal(signal.SIGKILL)
        self.proc.wait()

    def reboot(self):
        if self.proc.poll() is None:
            self.power_cut()
        self.start()

    def close(self):
        if self.proc and self.proc.poll() is None:
            self.power_cut()
        shutil.rmtree(self.dir, ignore_errors=True)

    def req(self, path, body=None, method=None, raw=False):
        data = None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
        r = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data,
                                   method=method or ("POST" if data is not None else "GET"),
                                   headers={"Content-Type": "application/json"})
        try:
            with OPENER.open(r, timeout=5) as resp:
                b = resp.read()
                return (resp.status, dict(resp.headers), b) if raw else json.loads(b)
        except urllib.error.HTTPError as e:
            b = e.read()
            if raw:
                return e.code, dict(e.headers), b
            raise AssertionError(f"HTTP {e.code}: {b!r}")

    def state(self):
        return self.req("/api/state")

    def open(self, pct):
        return self.req("/api/open", {"open": pct})

    def wait_still(self, timeout=8):
        t0 = time.time()
        while time.time() - t0 < timeout:
            s = self.state()
            if not s["moving"]:
                return s
            time.sleep(0.05)
        raise AssertionError("lamp kept moving")

    def servo_log(self):
        p = os.path.join(self.dir, "servo.csv")
        if not os.path.exists(p):
            return []
        with open(p) as f:
            return [(int(t), ev, int(v)) for t, ev, v in (line.strip().split(",") for line in f)]

    def pulses(self, since=0):
        return [(t, v) for t, ev, v in self.servo_log()[since:] if ev == "us"]

    def flash_writes(self):
        p = os.path.join(self.dir, "prefs.txt.writes")
        if not os.path.exists(p):
            return 0
        with open(p) as f:
            return sum(1 for _ in f)


def setUpModule():
    subprocess.run(["make", "-s", "-C", SIM_DIR], check=True)
    subprocess.run(["c++", "-std=c++17", "-O2", "-o", CORE_BIN, os.path.join(HERE, "core_dump.cpp")], check=True)


def provisioned_lamp(cad=True, **kw):
    """A lamp that already has Wi-Fi saved (goes through the real setup flow once)."""
    lamp = Lamp(**kw)
    lamp.req("/api/wifi", {"ssid": "HomeNet", "password": "secret123", "name": "Test Lamp"})
    lamp.proc.wait(timeout=5)          # firmware restarts itself after saving
    lamp.start()
    if cad:                             # most tests check the CAD kinematics, not the measured 90/35 deg ends
        lamp.req("/api/config", {"closed_us": 0, "open_us": 0})
    return lamp


# ------------------------------------------------------------------------------------------------ core
class CoreKinematics(unittest.TestCase):
    def test_every_position_lands_on_the_right_slat_angle(self):
        out = subprocess.run([CORE_BIN, "table"], capture_output=True, text=True, check=True).stdout
        worst = 0
        for line in out.split():
            pct, us = line.split(",")
            err = abs(slat_from_us(int(us)) - expected_slat(float(pct)))
            worst = max(worst, err)
        print(f"\n  core: worst slat-angle error over 0-100 % in 0.1 % steps = {worst:.2f} deg")
        self.assertLess(worst, 0.6)   # 1 us of servo resolution is ~0.1 deg of horn, ~0.4 deg of slat

    def test_closed_and_open_ends(self):
        out = dict(l.split(",") for l in subprocess.run([CORE_BIN, "table"], capture_output=True, text=True).stdout.split())
        self.assertAlmostEqual(slat_from_us(int(out["0.0"])), CLOSED, delta=0.4)
        self.assertAlmostEqual(slat_from_us(int(out["100.0"])), OPEN, delta=0.4)

    def test_motion_profile_full_travel(self):
        rows = [tuple(map(float, l.split(","))) for l in
                subprocess.run([CORE_BIN, "move", "0", "100"], capture_output=True, text=True).stdout.split()]
        t = [r[0] for r in rows]
        p = [r[1] for r in rows]
        self.assertEqual(p[-1], 100.0)
        self.assertTrue(all(b >= a for a, b in zip(p, p[1:])), "position must never go backwards")
        v = [(b - a) / 0.02 for a, b in zip(p, p[1:])]
        acc = [(b - a) / 0.02 for a, b in zip(v, v[1:])]
        dur = t[-1] / 1000
        print(f"\n  core: 0->100 % takes {dur:.2f} s, top speed {max(v):.1f} %/s, peak accel {max(map(abs, acc[:-2])):.0f} %/s^2")
        self.assertTrue(3.0 <= dur <= 3.8)
        self.assertLessEqual(max(v), 33.0 + 0.05)   # positions are printed with 4 decimals
        ramp = acc[:-2]                       # the last frame snaps the final <0.15 % onto the target
        self.assertLessEqual(max(map(abs, ramp)), 120 + 1)
        self.assertLess(p[-1] - p[-2], 0.15)

    def test_stop_ramps_down(self):
        rows = [tuple(map(float, l.split(","))) for l in
                subprocess.run([CORE_BIN, "move", "0", "100", "1500"], capture_output=True, text=True).stdout.split()]
        final = rows[-1][1]
        at_stop = [r[1] for r in rows if r[0] == 1500][0]
        self.assertGreater(final, at_stop)
        self.assertLess(final - at_stop, 6.0)   # 33^2 / (2*120) = 4.5 % of extra travel to stop softly
        self.assertLess(final, 100)


# ------------------------------------------------------------------------------------------------ firmware
class FirstStartAndWifi(unittest.TestCase):
    def test_new_lamp_opens_setup_network(self):
        lamp = Lamp()
        try:
            s = lamp.state()
            self.assertEqual(s["mode"], "setup")
            code, hdr, page = lamp.req("/", raw=True)
            self.assertIn(b"Connect the lamp to your Wi-Fi", page)
            code, hdr, _ = lamp.req("/generate_204", raw=True)          # phone captive-portal probe
            self.assertEqual(code, 302)
            self.assertEqual(hdr["Location"], "http://192.168.4.1/")
            nets = lamp.req("/api/wifi/scan")
            self.assertEqual([n["ssid"] for n in nets], ["HomeNet", "Kost Lt.2", 'Cafe "Free"'])
            self.assertEqual(nets[2]["secure"], False)
        finally:
            lamp.close()

    def test_wifi_setup_saves_and_restarts_into_wifi_mode(self):
        lamp = Lamp()
        try:
            r = lamp.req("/api/wifi", {"ssid": "HomeNet", "password": "p@ss \"word\"", "name": "Kamar Angel"})
            self.assertTrue(r["restarting"])
            self.assertEqual(lamp.proc.wait(timeout=5), 3)               # ESP.restart()
            lamp.start()
            s = lamp.state()
            self.assertEqual((s["mode"], s["name"], s["host"]), ("wifi", "Kamar Angel", "kamar-angel.local"))
            prefs = read(os.path.join(lamp.dir, "prefs.txt"))
            self.assertIn('p@ss "word"', prefs)
        finally:
            lamp.close()

    def test_missing_ssid_is_rejected(self):
        lamp = Lamp()
        try:
            code, _, b = lamp.req("/api/wifi", {"password": "x"}, raw=True)
            self.assertEqual(code, 400)
            self.assertIsNone(lamp.proc.poll())                         # did not restart
        finally:
            lamp.close()

    def test_wrong_wifi_falls_back_to_setup(self):
        lamp = provisioned_lamp()
        try:
            lamp.wifi = "fail"
            lamp.reboot()
            self.assertEqual(lamp.state()["mode"], "setup")
        finally:
            lamp.close()

    def test_boot_button_forgets_wifi(self):
        lamp = provisioned_lamp()
        try:
            lamp.boot_held = True
            lamp.reboot()
            self.assertEqual(lamp.state()["mode"], "setup")
            self.assertNotIn("prism.ssid", read(os.path.join(lamp.dir, "prefs.txt")))
        finally:
            lamp.close()


    def test_reset_wires_joined_5s_while_running_forgets_wifi(self):
        lamp = provisioned_lamp()
        try:
            lamp.reset_press = (1500, 7500)          # pressed 1.5 s after power-up, held 6 s
            lamp.reboot()
            self.assertEqual(lamp.state()["mode"], "wifi")      # still working while held
            self.assertEqual(lamp.proc.wait(timeout=15), 3)     # firmware restarts itself
            self.assertNotIn("prism.ssid", read(os.path.join(lamp.dir, "prefs.txt")))
            lamp.reset_press = None
            lamp.start()
            self.assertEqual(lamp.state()["mode"], "setup")
        finally:
            lamp.close()

    def test_reset_wires_left_joined_reset_once_then_no_loop(self):
        lamp = provisioned_lamp()
        try:
            lamp.reset_press = (1500, 600000)        # wires joined 1.5 s after power-up and left joined
            lamp.reboot()
            self.assertEqual(lamp.proc.wait(timeout=15), 3)     # one reset
            self.assertNotIn("prism.ssid", read(os.path.join(lamp.dir, "prefs.txt")))
            lamp.reset_press = (0, 600000)           # still joined from the moment it powers up again
            lamp.start()
            self.assertEqual(lamp.state()["mode"], "setup")
            time.sleep(7.0)                          # longer than the 5 s hold: must NOT restart again
            self.assertIsNone(lamp.proc.poll())
            self.assertEqual(lamp.state()["mode"], "setup")
        finally:
            lamp.close()

    def test_reset_wires_joined_briefly_does_nothing(self):
        lamp = provisioned_lamp()
        try:
            lamp.reset_press = (1000, 3000)          # 2 s is not long enough
            lamp.reboot()
            time.sleep(4.0)
            self.assertIsNone(lamp.proc.poll())
            self.assertEqual(lamp.state()["mode"], "wifi")
            self.assertIn("prism.ssid", read(os.path.join(lamp.dir, "prefs.txt")))
        finally:
            lamp.close()


class MeasuredEnds(unittest.TestCase):
    """v1.3.1: a new lamp uses the ends measured on the real lamp: closed at servo 90 deg, open at 35 deg."""

    def test_new_lamp_closes_at_90_and_opens_at_35_degrees(self):
        lamp = provisioned_lamp(cad=False)
        try:
            c = lamp.req("/api/config")
            self.assertEqual((c["closed_deg"], c["open_deg"]), (90.0, 35.0))
            lamp.open(100)
            lamp.wait_still()
            self.assertEqual(lamp.state()["angle"], 35.0)
            self.assertEqual(lamp.pulses()[-1][1], 904)          # = servo.write(35)
            lamp.open(0)
            lamp.wait_still()
            self.assertEqual(lamp.pulses()[-1][1], 1472)
            lamp.open(50)                            # in between: the CAD curve shape, between the two ends
            lamp.wait_still()
            self.assertTrue(35.0 < lamp.state()["angle"] < 90.0)
            lamp.req("/api/config", {"closed_deg": 85, "open_deg": 40})
            c = lamp.req("/api/config", {"reset_ends": True})   # back to the measured defaults
            self.assertEqual((c["closed_deg"], c["open_deg"]), (90.0, 35.0))
        finally:
            lamp.close()

    def test_reverse_direction_swaps_the_ends(self):
        """v1.3.3: "Reverse direction" used to do nothing once ends were set; now it swaps closed and open."""
        lamp = provisioned_lamp(cad=False)
        try:
            c = lamp.req("/api/config", {"dir": -1})
            self.assertEqual((c["dir"], c["closed_deg"], c["open_deg"]), (-1, 35.0, 90.0))
            lamp.open(100)
            lamp.wait_still()
            self.assertEqual(lamp.pulses()[-1][1], 1472)        # open is now servo 90 deg
            c = lamp.req("/api/config", {"dir": -1, "speed": 40})   # web app re-sends dir on every save: no swap
            self.assertEqual((c["closed_deg"], c["open_deg"]), (35.0, 90.0))
            lamp.req("/api/config", {"closed_deg": 30, "open_deg": 95})   # tuned ends swap too
            c = lamp.req("/api/config", {"dir": 1})
            self.assertEqual((c["dir"], c["closed_deg"], c["open_deg"]), (1, 95.0, 30.0))
            lamp.req("/api/config", {"dir": -1})
            c = lamp.req("/api/config", {"reset_ends": True})   # reversed defaults
            self.assertEqual((c["closed_deg"], c["open_deg"]), (35.0, 90.0))
            lamp.reboot()                                       # survives a restart
            c = lamp.req("/api/config")
            self.assertEqual((c["dir"], c["closed_deg"], c["open_deg"]), (-1, 35.0, 90.0))
        finally:
            lamp.close()


class Movement(unittest.TestCase):
    def setUp(self):
        self.lamp = provisioned_lamp()

    def tearDown(self):
        self.lamp.close()

    def test_targets_land_on_the_right_angle(self):
        worst = 0
        for pct in (100, 0, 50, 25, 75, 33.3, 66.6, 12.5, 90, 1, 99, 0):
            mark = len(self.lamp.servo_log())
            self.lamp.open(pct)
            s = self.lamp.wait_still()
            self.assertAlmostEqual(s["position"], pct, delta=0.06)
            last_us = self.lamp.pulses(mark)[-1][1] if self.lamp.pulses(mark) else None
            if last_us is not None:
                err = abs(slat_from_us(last_us) - expected_slat(pct))
                worst = max(worst, err)
        print(f"\n  firmware: worst final slat-angle error over 12 moves = {worst:.2f} deg")
        self.assertLess(worst, 0.6)

    def test_full_travel_timing_and_smoothness(self):
        mark = len(self.lamp.servo_log())
        t0 = time.time()
        self.lamp.open(100)
        self.lamp.wait_still()
        wall = time.time() - t0
        p = self.lamp.pulses(mark)
        angles = [slat_from_us(us) for _, us in p]
        dur = (p[-1][0] - p[0][0]) / 1000
        jumps = [abs(b - a) for a, b in zip(angles, angles[1:])]
        print(f"\n  firmware: 0->100 % in {dur:.2f} s ({len(p)} pulses), largest step between pulses {max(jumps):.2f} deg")
        self.assertTrue(all(b >= a - 0.3 for a, b in zip(angles, angles[1:])), "slats must open monotonically")
        self.assertTrue(2.8 <= dur <= 4.0, dur)
        self.assertLess(max(jumps), 2.5)        # no jerks: <= ~1 frame of top speed
        self.assertGreater(len(p), 100)         # fine PWM steps (a 10-bit timer gives only ~20 distinct pulses)
        self.assertLess(wall, 5)
        self.assertAlmostEqual(angles[-1], OPEN, delta=0.4)

    def test_never_drives_into_the_hard_stops(self):
        for v in (150, -50, 1e9, -1e9):      # out-of-range targets, each one driven all the way
            self.lamp.open(v)
            self.lamp.wait_still()
        all_us = [us for _, us in self.lamp.pulses()]
        lo, hi = min(slat_from_us(u) for u in all_us), max(slat_from_us(u) for u in all_us)
        print(f"\n  firmware: slat range ever commanded {lo:.1f}..{hi:.1f} deg (stops at {STOP_MIN}..{STOP_MAX})")
        self.assertGreaterEqual(lo, STOP_MIN + 0.2)
        self.assertLessEqual(hi, STOP_MAX - 0.2)

    def test_bad_input_is_rejected_without_moving(self):
        before = self.lamp.state()["open"]
        for body in (b"{}", b"not json", b'{"open":"abc"}', b'{"open": null}'):
            code, _, _ = self.lamp.req("/api/open", body, raw=True)
            self.assertEqual(code, 400, body)
        self.assertEqual(self.lamp.state()["open"], before)
        self.assertEqual(self.lamp.req("/api/open?value=40", method="POST")["open"], 40.0)   # query form works

    def test_stop_halts_softly_mid_move(self):
        self.lamp.open(100)
        time.sleep(1.2)
        at = self.lamp.state()["position"]
        self.lamp.req("/api/stop", method="POST")
        s = self.lamp.wait_still()
        print(f"\n  firmware: stop pressed at {at:.1f} %, came to rest at {s['position']:.1f} %")
        self.assertTrue(at <= s["position"] < at + 6)
        self.assertLess(s["position"], 95)

    def test_reverse_mid_move_is_smooth(self):
        mark = len(self.lamp.servo_log())
        self.lamp.open(100)
        time.sleep(1.5)
        self.lamp.open(0)
        s = self.lamp.wait_still()
        self.assertEqual(s["position"], 0)
        a = [slat_from_us(us) for _, us in self.lamp.pulses(mark)]
        self.assertLess(max(abs(y - x) for x, y in zip(a, a[1:])), 2.5)

    def test_slider_spam_ends_at_last_value(self):
        for v in range(0, 101, 2):              # like dragging a slider: 51 requests quickly
            self.lamp.open(v)
        self.lamp.open(37)
        s = self.lamp.wait_still()
        self.assertEqual(s["open"], 37)
        self.assertAlmostEqual(s["position"], 37, delta=0.06)

    def test_power_cut_keeps_position_and_no_jump_on_boot(self):
        self.lamp.open(64)
        self.lamp.wait_still()
        time.sleep(0.2)
        writes = self.lamp.flash_writes()
        self.lamp.power_cut()
        self.lamp.start()
        s = self.lamp.state()
        self.assertAlmostEqual(s["position"], 64, delta=0.06)
        first = self.lamp.pulses(self.lamp.boot_mark)[0][1]
        self.assertAlmostEqual(slat_from_us(first), expected_slat(64), delta=0.6)   # holds 64 %, no snap to 0
        self.assertLessEqual(writes, 4 + 1 + 2) # wifi setup (ssid, pass, name) + CAD-mode ends (2) + 1 per finished move

    def test_flash_written_once_per_move_not_per_request(self):
        w0 = self.lamp.flash_writes()
        for v in range(0, 60, 3):
            self.lamp.open(v)
        self.lamp.wait_still()
        time.sleep(0.1)
        self.assertLessEqual(self.lamp.flash_writes() - w0, 2)

    def test_servo_released_after_arrival_and_reattached_on_move(self):
        mark = len(self.lamp.servo_log())
        self.lamp.open(30)
        self.lamp.wait_still()
        time.sleep(2.0)
        ev = [e for _, e, _ in self.lamp.servo_log()[mark:]]
        self.assertIn("detach", ev)
        self.assertNotIn("write_while_detached", ev)
        mark = len(self.lamp.servo_log())
        self.lamp.open(40)
        self.lamp.wait_still()
        self.assertIn("attach", [e for _, e, _ in self.lamp.servo_log()[mark:]])

    def test_calibration_center_direction_and_hold(self):
        self.lamp.open(50)
        self.lamp.wait_still()
        mark = len(self.lamp.servo_log())
        c = self.lamp.req("/api/config", {"center_us": 1560})
        self.assertEqual(c["center_us"], 1560)
        us = self.lamp.pulses(mark)[-1][1]
        self.assertAlmostEqual(slat_from_us(us, center=1560), expected_slat(50), delta=0.6)   # applied at once
        self.lamp.req("/api/config", {"dir": -1})
        self.lamp.open(100)
        self.lamp.wait_still()
        us = self.lamp.pulses()[-1][1]
        self.assertAlmostEqual(slat_from_us(us, center=1560, direction=-1), OPEN, delta=0.6)
        self.lamp.req("/api/config", {"release_when_idle": False, "name": "Ruang Tamu", "center_us": 99999})
        c = self.lamp.req("/api/config")
        self.assertEqual((c["center_us"], c["release_when_idle"], c["name"]), (2000, False, "Ruang Tamu"))
        mark = len(self.lamp.servo_log())
        self.lamp.open(20)
        self.lamp.wait_still()
        time.sleep(2.0)
        self.assertNotIn("detach", [e for _, e, _ in self.lamp.servo_log()[mark:]])
        self.lamp.reboot()                       # calibration survives a reboot
        c = self.lamp.req("/api/config")
        self.assertEqual((c["center_us"], c["dir"]), (2000, -1))

    def test_tuning_by_hand_then_save_closed_and_open(self):
        mark = len(self.lamp.servo_log())
        st = self.lamp.req("/api/servo", {"us": 1650})          # hold the servo at a raw pulse
        self.assertTrue(st["manual"])
        self.assertEqual(st["pulse_us"], 1650)
        self.assertEqual(self.lamp.pulses(mark)[-1][1], 1650)
        self.assertEqual(self.lamp.req("/api/servo", {"us": 99999})["pulse_us"], 2500)   # clamped
        self.lamp.req("/api/servo", {"us": 1650})
        mark = len(self.lamp.servo_log())
        c = self.lamp.req("/api/config", {"closed_us": 1650})   # saving doesn't make the servo jump
        self.assertEqual(c["closed_us"], 1650)
        time.sleep(0.2)
        self.assertTrue(all(v == 1650 for _, v in self.lamp.pulses(mark)))
        self.lamp.req("/api/servo", {"us": 1210})
        self.lamp.req("/api/config", {"open_us": 1210})
        self.lamp.open(100)                                     # back to normal control
        s = self.lamp.wait_still()
        self.assertFalse(s["manual"])
        self.assertEqual(self.lamp.pulses()[-1][1], 1210)
        self.lamp.open(0)
        self.lamp.wait_still()
        self.assertEqual(self.lamp.pulses()[-1][1], 1650)
        self.lamp.open(50)                                      # in between: same curve as the CAD table
        self.lamp.wait_still()
        us50 = self.lamp.pulses()[-1][1]
        self.assertTrue(1210 < us50 < 1650)
        self.lamp.reboot()                                      # survives a reboot
        c = self.lamp.req("/api/config")
        self.assertEqual((c["closed_us"], c["open_us"]), (1650, 1210))
        c = self.lamp.req("/api/config", {"closed_us": 0, "open_us": 0})   # cleared -> CAD table again
        self.assertEqual((c["closed_us"], c["open_us"]), (0, 0))
        self.lamp.open(100)
        self.lamp.wait_still()
        self.assertAlmostEqual(slat_from_us(self.lamp.pulses()[-1][1]), OPEN, delta=0.6)

    def test_serial_log_shows_where_the_servo_is_told_to_be(self):
        self.lamp.open(60)
        self.lamp.wait_still()
        self.lamp.req("/api/servo", {"us": 1555})
        time.sleep(0.1)
        log = read(os.path.join(self.lamp.dir, "serial.log"))
        self.assertRegex(log, r"Move: [0-9.]+ % -> 60\.0 %  \([0-9.]+ -> [0-9.]+ deg\)")
        self.assertRegex(log, r"Servo moving: [0-9.]+ deg \(\d+ us\)  \|  [0-9.]+ % open \(target 60\.0 %\)")
        self.assertRegex(log, r"Servo arrived: [0-9.]+ deg \(\d+ us\)  \|  60\.0 % open")
        self.assertIn("Servo set: 98.0 deg (1555 us)", log)
        self.assertIn("[set by hand]", log)

    def test_servo_angle_in_degrees_like_servo_write(self):
        st = self.lamp.req("/api/servo", {"deg": 90})            # servo.write(90) = 1472 us
        self.assertEqual((st["pulse_us"], st["angle"]), (1472, 90.0))
        self.assertEqual(self.lamp.req("/api/servo", {"deg": 0})["pulse_us"], 544)
        self.assertEqual(self.lamp.req("/api/servo", {"deg": 250})["pulse_us"], 2500)   # v1.4.1: clamped to 500-2500 us
        self.assertEqual(self.lamp.req("/api/servo", {"deg": 185})["pulse_us"], 2451)   # past servo.write's 180
        self.assertEqual(self.lamp.req("/api/servo", {"deg": -4})["pulse_us"], 502)
        c = self.lamp.req("/api/config", {"closed_deg": 120, "open_deg": 60})
        self.assertEqual((c["closed_us"], c["open_us"], c["closed_deg"], c["open_deg"]), (1781, 1162, 120.0, 60.0))
        self.lamp.open(0)
        self.lamp.wait_still()
        self.assertEqual(self.lamp.pulses()[-1][1], 1781)
        c = self.lamp.req("/api/config", {"closed_deg": -1, "open_deg": -1})
        self.assertEqual((c["closed_us"], c["open_us"]), (0, 0))

    def test_tuning_ends_on_stop_and_bad_input_is_rejected(self):
        self.lamp.req("/api/servo", {"us": 1400})
        code, _, _ = self.lamp.req("/api/servo", {"us": "abc"}, raw=True)
        self.assertEqual(code, 400)
        s = self.lamp.req("/api/stop", {})
        self.assertFalse(s["manual"])

    def test_cors_and_preflight(self):
        code, hdr, _ = self.lamp.req("/api/open", method="OPTIONS", raw=True)
        self.assertEqual(code, 204)
        self.assertEqual(hdr["Access-Control-Allow-Origin"], "*")
        code, hdr, _ = self.lamp.req("/api/state", raw=True)
        self.assertEqual(hdr["Access-Control-Allow-Origin"], "*")
        self.assertIn("application/json", hdr["Content-Type"])

    def test_json_with_quotes_in_name_stays_valid(self):
        self.lamp.req("/api/config", {"name": 'Lamp "A" \\ test'})
        self.assertEqual(self.lamp.state()["name"], 'Lamp "A" \\ test')


if __name__ == "__main__":
    unittest.main(verbosity=2)
