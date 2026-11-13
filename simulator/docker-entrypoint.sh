#!/bin/sh
# First start: pretend Wi-Fi was already set up so the demo lamp comes up in normal mode.
if [ ! -f "$SIM_PREFS" ]; then
  printf 'prism.ssid\tdemo\nprism.pass\tdemo\nprism.name\t%s\n' "$LAMP_NAME" > "$SIM_PREFS"
fi
# ESP.restart() exits with code 3 -> start again, like a real reboot
while true; do
  lamp_sim
  code=$?
  [ "$code" = "3" ] || exit "$code"
done
