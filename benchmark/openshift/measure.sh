#!/usr/bin/env bash
# Measures the three routes inside the cluster: short runs at increasing user counts,
# then three 60 s runs at the best user count that passed.
set -euo pipefail
cd "$(dirname "$0")/.."
NS=camel-sizing
export GANGI_PORT=${MEASURE_PORT:-28091} TARGET_URL=http://sizing-app:8080

oc -n $NS apply -f openshift/gangi.yaml
oc -n $NS rollout status deployment/gangi --timeout=5m
python3 load/payloads.py load/payloads

forward=
trap '[ -z "$forward" ] || kill $forward 2>/dev/null || true' EXIT
connect() {
  curl -fs -o /dev/null "http://localhost:$GANGI_PORT/api/hosts" && return 0
  [ -z "$forward" ] || kill $forward 2>/dev/null || true
  oc -n $NS port-forward deployment/gangi "$GANGI_PORT:8089" >/dev/null 2>&1 &
  forward=$!
  for _ in $(seq 30); do
    sleep 2
    curl -fs -o /dev/null "http://localhost:$GANGI_PORT/api/hosts" && return 0
  done
  echo "cannot reach Gangi" >&2
  return 1
}
load() { connect && python3 load/gangi.py "$@" 2>&1; }

for spec in "simple 16 32 64 128" "medium 16 32 64 128 256" "complex 1 2 4 8 16"; do
  set -- $spec; pattern=$1; shift
  ./openshift/deploy.sh up $pattern >/dev/null
  RUNS=1 load $pattern $1 30 >/dev/null || true   # warm-up
  best=0; best_users=$1
  for users in "$@"; do
    out=$(RUNS=1 load $pattern $users 30) || true
    echo "sweep $pattern users=$users"; echo "$out" | grep -E 'requests/s|NOT|Error' || true
    rps=$(echo "$out" | sed -n 's/^average of 1 runs: \([0-9.]*\).*/\1/p')
    if ! echo "$out" | grep -q 'NOT PASSED' && awk -v a="${rps:-0}" -v b=$best 'BEGIN{exit !(a>b*1.05)}'; then
      best=$rps; best_users=$users
    fi
  done
  echo "== final $pattern users=$best_users"
  (sleep 100; oc -n $NS adm top pod --no-headers | grep -v build) &
  RUNS=3 load $pattern $best_users 60 | grep -E 'requests/s|average|coefficient|NOT|Error' || true
  wait $!
  oc -n $NS get pods -l app=sizing-app --no-headers
done
echo DONE
