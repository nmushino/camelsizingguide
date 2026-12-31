"""Writes the request bodies with the sizes of docs/benchmark-plan.md."""
import json
import os
import sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
TEXT = "sizing test data " * 10


def records(target_bytes, render):
    items, size, i = [], 0, 0
    while size < target_bytes:
        item = render(i)
        items.append(item)
        size += len(item) + 1
        i += 1
    return items


def as_json(i):
    return json.dumps({"id": i, "name": f"item-{i}", "description": TEXT}, separators=(",", ":"))


def as_xml(i):
    return f"<record><id>{i}</id><name>item-{i}</name><description>{TEXT}</description></record>"


for name, kb in (("simple", 300), ("medium", 500)):
    with open(os.path.join(out, name + ".json"), "w") as f:
        f.write('{"records":[' + ",".join(records(kb * 1000, as_json)) + "]}")
with open(os.path.join(out, "complex.xml"), "w") as f:
    f.write("<records>" + "".join(records(20000 * 1000, as_xml)) + "</records>")
