# Demo lamp: the real ESP32 firmware compiled for Linux against the mock libraries.
# Build context is the repo root (it needs ../firmware):  docker build -f simulator/Dockerfile .
FROM alpine:3.20 AS build
RUN apk add --no-cache g++ make
WORKDIR /src
COPY firmware ./firmware
COPY simulator ./simulator
RUN make -C simulator CXX=g++

FROM alpine:3.20
RUN apk add --no-cache libstdc++ libgcc
COPY --from=build /src/simulator/lamp_sim /usr/local/bin/lamp_sim
COPY simulator/docker-entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh && mkdir -p /data
ENV SIM_PORT=80 SIM_PREFS=/data/prefs.txt SIM_SERVO_LOG=/data/servo.csv LAMP_NAME="Prism Lamp Demo"
EXPOSE 80
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
