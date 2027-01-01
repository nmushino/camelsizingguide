#!/usr/bin/env bash
# Local try-out with Podman. Figures measured here are NOT official coefficients.
set -euo pipefail
cd "$(dirname "$0")"

NET=sizing
APP_PORT=${APP_PORT:-28080}
GANGI_IMAGE=${GANGI_IMAGE:-quay.io/nmushino/gangi:latest}
export GANGI_PORT=${GANGI_PORT:-28090}
JDK_IMAGE=registry.access.redhat.com/ubi9/openjdk-21

usage() {
  echo "usage: $0 build | up <simple|medium|complex> | gangi | load <pattern> <users> [seconds] | stats | down"
  exit 1
}

delay_of() {
  case "$1" in
    simple) echo 10 ;;
    medium) echo 50 ;;
    complex) echo 500 ;;
    *) usage ;;
  esac
}

down() { podman rm -f sizing-app sizing-stub >/dev/null 2>&1 || true; }

# A separate Gangi container, so that other Gangi instances on this machine are not touched.
gangi() {
  if [ "$(podman inspect -f '{{.State.Running}}' sizing-gangi 2>/dev/null)" != true ]; then
    podman rm -f sizing-gangi >/dev/null 2>&1 || true
    podman run -d --name sizing-gangi --network $NET -p "127.0.0.1:$GANGI_PORT:8089" \
      -v sizing-gangi-data:/deployments/data "$GANGI_IMAGE" >/dev/null
  fi
  for _ in $(seq 60); do
    curl -fs "http://localhost:$GANGI_PORT/api/hosts" >/dev/null 2>&1 && return 0
    sleep 2
  done
  echo "Gangi did not start; see: podman logs sizing-gangi" >&2
  exit 1
}

case "${1:-}" in
  build)
    podman build -t localhost/sizing-app -f app/Containerfile app
    ;;
  up)
    delay=$(delay_of "${2:-}")
    down
    podman network exists $NET || podman network create $NET >/dev/null
    podman run -d --name sizing-stub --network $NET --cpus 1 --memory 1g \
      -e DELAY_MS="$delay" -v "$PWD/stub:/stub:ro,Z" $JDK_IMAGE java /stub/Stub.java >/dev/null
    podman run -d --name sizing-app --network $NET --cpus 2 --memory 2g -p "$APP_PORT:8080" \
      -e STUB_URL=http://sizing-stub:9000 \
      -e JAVA_TOOL_OPTIONS="-XX:+UseG1GC -XX:MaxRAMPercentage=70 -Xlog:gc" \
      localhost/sizing-app >/dev/null
    for _ in $(seq 60); do
      if curl -fs "http://localhost:$APP_PORT/actuator/health" >/dev/null; then
        echo "ready: http://localhost:$APP_PORT ($2, stub delay ${delay} ms)"
        exit 0
      fi
      sleep 2
    done
    echo "the application did not start; see: podman logs sizing-app" >&2
    exit 1
    ;;
  gangi)
    podman network exists $NET || podman network create $NET >/dev/null
    gangi
    echo "ready: http://localhost:$GANGI_PORT"
    ;;
  load)
    delay_of "${2:-}" >/dev/null
    [ -n "${3:-}" ] || usage
    python3 load/payloads.py load/payloads
    gangi
    python3 load/gangi.py "$2" "$3" "${4:-60}"
    ;;
  stats)
    podman stats --no-stream sizing-app sizing-stub
    curl -fs "http://localhost:$APP_PORT/actuator/prometheus" |
      grep -E '^(jvm_gc_live_data_size_bytes|jvm_memory_used_bytes|process_cpu_usage)' || true
    ;;
  down)
    down
    podman rm -f sizing-gangi >/dev/null 2>&1 || true
    podman network rm $NET >/dev/null 2>&1 || true
    ;;
  *) usage ;;
esac
