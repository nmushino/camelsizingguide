#!/usr/bin/env bash
# Deploys the test application to the cluster that oc (KUBECONFIG) points at.
set -euo pipefail
cd "$(dirname "$0")/.."

NS=camel-sizing
oc_() { oc -n $NS "$@"; }

usage() {
  echo "usage: $0 build | up <simple|medium|complex> | url | down"
  exit 1
}

case "${1:-}" in
  build)
    oc get namespace $NS >/dev/null 2>&1 || oc create namespace $NS
    if ! oc_ get bc sizing-app >/dev/null 2>&1; then
      oc_ new-build --binary --strategy=docker --name=sizing-app
      oc_ patch bc sizing-app --type=merge -p '{"spec":{"strategy":{"dockerStrategy":{"dockerfilePath":"Containerfile"}}}}'
    fi
    oc_ start-build sizing-app --from-dir=app --follow
    ;;
  up)
    case "${2:-}" in simple) delay=10 ;; medium) delay=50 ;; complex) delay=500 ;; *) usage ;; esac
    oc_ create configmap sizing-stub --from-file=stub/Stub.java --dry-run=client -o yaml | oc_ apply -f -
    oc_ apply -f openshift/app.yaml
    oc_ set env deployment/sizing-stub DELAY_MS=$delay
    oc_ rollout restart deployment/sizing-app   # a fresh JVM for each pattern
    oc_ rollout status deployment/sizing-stub --timeout=5m
    oc_ rollout status deployment/sizing-app --timeout=5m
    "$0" url
    ;;
  url)
    echo "https://$(oc_ get route sizing-app -o jsonpath='{.spec.host}')"
    ;;
  down)
    oc delete namespace $NS
    ;;
  *) usage ;;
esac
