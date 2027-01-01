"""Registers the scenario in Gangi Performance Suite, runs it and prints the result.

usage: gangi.py <simple|medium|complex> <virtual users> [seconds]

The load is run RUNS times (default 3) and the average is reported.
TARGET_URL points at another deployment (default http://sizing-app:8080);
CORES is the CPU limit of the application (default 2).
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
GANGI = "http://localhost:" + os.environ.get("GANGI_PORT", "28090")
TARGET_URL = os.environ.get("TARGET_URL", "http://sizing-app:8080").rstrip("/")
TARGET_HOST = urllib.parse.urlsplit(TARGET_URL).hostname
RUNS = int(os.environ.get("RUNS", "3"))
CORES = float(os.environ.get("CORES", "2"))
GOAL_P95 = {"simple": 0.5, "medium": 1.0, "complex": 30.0}


def api(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(GANGI + "/api" + path, data=data, method=method,
                                     headers={"Content-Type": "application/json", "X-Gangi": "1"})
    with urllib.request.urlopen(request, timeout=120) as response:
        text = response.read()
    return json.loads(text) if text else None


def scenario_id(pattern):
    xml = pattern == "complex"
    with open(os.path.join(HERE, "payloads", pattern + (".xml" if xml else ".json"))) as f:
        body = f.read()
    if not any(h["host"] == TARGET_HOST for h in api("GET", "/hosts")):
        api("POST", "/hosts", {"host": TARGET_HOST, "note": "sizing test", "consent": True})
    name = "sizing-" + pattern
    scenario = {
        "name": name,
        "baseUrl": TARGET_URL,
        "steps": [{
            "name": pattern, "method": "POST", "path": "/" + pattern,
            "headers": {"Content-Type": "application/xml" if xml else "application/json"},
            "body": body, "expectStatus": "200",
        }],
    }
    for existing in api("GET", "/scenarios"):
        if existing["name"] == name:
            api("PUT", "/scenarios/" + existing["id"], scenario)
            return existing["id"]
    return api("POST", "/scenarios", scenario)["id"]


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in GOAL_P95:
        sys.exit(__doc__)
    pattern, users = sys.argv[1], int(sys.argv[2])
    seconds = int(sys.argv[3]) if len(sys.argv) > 3 else 60
    scenario = scenario_id(pattern)
    totals = []
    for number in range(1, RUNS + 1):
        print(f"run {number}/{RUNS}: {pattern}, {users} users for {seconds} s (screen: {GANGI})", flush=True)
        totals.append(run(pattern, scenario, users, seconds))
    average = {key: sum(t[key] for t in totals) / len(totals) for key in ("rps", "p95Ms", "errorPercent")}
    goal = GOAL_P95[pattern] * 1000
    passed = all(t["errorPercent"] == 0 and t["p95Ms"] <= goal for t in totals)
    print(f"average of {RUNS} runs: {average['rps']:.1f} requests/s, p95 {average['p95Ms']:.0f} ms, errors {average['errorPercent']:.2f} %")
    print(f"coefficient (requests per core per 300 s): {average['rps'] / CORES * 300:,.0f}")
    if not passed:
        print("NOT PASSED: at least one run had errors or p95 above the goal; do not use this coefficient")


def run(pattern, scenario, users, seconds):
    before = {r["id"] for r in api("GET", "/reports")}
    # Fixed number of users without think time: the throughput is what the target sustains.
    api("POST", "/run", {
        "scenarioId": scenario, "startUsers": users, "maxUsers": users,
        "minIncrement": 1, "maxIncrement": 1, "stepSeconds": seconds, "seed": 1,
        "goalP95Seconds": GOAL_P95[pattern], "maxErrorPercent": 0, "targetUsers": users,
        "autoStop": False, "consent": True, "mode": "normal", "thinking": False,
    })
    deadline = time.time() + seconds + 180
    while time.time() < deadline:
        time.sleep(3)
        new = [r["id"] for r in api("GET", "/reports") if r["id"] not in before]
        if new:
            report = api("GET", "/reports/" + new[0])
            total = report["total"]
            print(f"  {total['rps']:.1f} requests/s, p95 {total['p95Ms']:.0f} ms, p99 {total['p99Ms']:.0f} ms, "
                  f"{total['requests']} requests, errors {total['errorPercent']:.2f} %, "
                  f"load generator CPU {report['generatorCpuPercent']:.0f} %")
            return total
    sys.exit("no report appeared; check the Gangi screen: " + GANGI)


if __name__ == "__main__":
    main()
