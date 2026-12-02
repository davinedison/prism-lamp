#!/bin/sh
# Compile the lamp firmware and copy it into the web app's setup page (webapp/public/flash/),
# so the desktop app and the control page flash the newest version. Needs arduino-cli with
# the esp32 core and the ESP32Servo library installed.
set -e
cd "$(dirname "$0")/.."
BUILD="${BUILD:-$(mktemp -d)}"
arduino-cli compile --fqbn esp32:esp32:esp32 --build-path "$BUILD" firmware/prism_lamp
F=webapp/public/flash/firmware
mkdir -p "$F"
cp "$BUILD/prism_lamp.ino.bootloader.bin" "$F/bootloader.bin"
cp "$BUILD/prism_lamp.ino.partitions.bin" "$F/partitions.bin"
cp "$BUILD/boot_app0.bin" "$F/boot_app0.bin"
cp "$BUILD/prism_lamp.ino.bin" "$F/prism_lamp.bin"
VER=$(sed -n 's/.*FW_VERSION = "\([^"]*\)".*/\1/p' firmware/prism_lamp/lamp_core.h)
sed -i.bak "s/\"version\": \"[^\"]*\"/\"version\": \"$VER\"/" webapp/public/flash/manifest.json && rm webapp/public/flash/manifest.json.bak
echo "Setup page now has firmware $VER"
