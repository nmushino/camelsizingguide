const test = require('node:test');
const assert = require('node:assert');
const { calculate, toYaml } = require('../public/js/sizing');

const base = {
  heapAfterGc: 700, nonHeap: 200, memPeak: 1000, memSteady: 800,
  cpuSteady: 420, cpuPeak: 900, headroom: 1.5
};
const run = (over) => calculate({ ...base, ...over });

test('limit comes from the observed peak when that is largest', () => {
  const { result } = run({ memPeak: 2000 });
  assert.deepStrictEqual(result, {
    xmx: 1024, memoryLimit: 3008, maxRamPercentage: 35,
    memoryRequest: 832, cpuRequest: 450, cpuLimit: 1350
  });
});

test('limit comes from the heap share when that is largest', () => {
  const { result } = run({ nonHeap: 100, memPeak: 800, memSteady: 700 });
  assert.strictEqual(result.memoryLimit, 1408);
  assert.strictEqual(result.maxRamPercentage, 73);
});

test('limit comes from heap plus non-heap when that is largest', () => {
  const { result } = run({ nonHeap: 600, memPeak: 1100 });
  assert.strictEqual(result.memoryLimit, 1664);
});

test('percentage never gives the JVM less than xmx', () => {
  const { result } = run({});
  assert.ok(result.memoryLimit * result.maxRamPercentage / 100 >= result.xmx);
});

test('warns when the CPU limit is one core or less', () => {
  assert.strictEqual(run({ cpuPeak: 600 }).warnings.length, 1);
  assert.strictEqual(run({ cpuPeak: 900 }).warnings.length, 0);
});

test('soak growth over 10% withholds the result', () => {
  assert.strictEqual(run({ soakStart: 500, soakEnd: 551 }).result, null);
  assert.ok(run({ soakStart: 500, soakEnd: 550 }).result);
});

test('rejects invalid input', () => {
  const cases = {
    heapAfterGc: { heapAfterGc: '' },
    nonHeap: { nonHeap: 'abc' },
    cpuPeak: { cpuPeak: -1 },
    headroom: { headroom: 2.1 },
    memSteady: { memSteady: 1001 },
    cpuSteady: { cpuSteady: 901 },
    memPeak: { heapAfterGc: 1100 },
    soakEnd: { soakStart: 500 }
  };
  for (const [field, over] of Object.entries(cases)) {
    const out = run(over);
    assert.ok(out.errors[field], field);
    assert.strictEqual(out.result, null, field);
  }
});

test('YAML carries the calculated values', () => {
  const yaml = toYaml(run({}).result);
  assert.match(yaml, /memory: "1536Mi"/);
  assert.match(yaml, /MaxRAMPercentage=67\.0/);
});

test('pod count rounds measured throughput up and is optional', () => {
  assert.strictEqual(run({ podRate: 3000, peakRate: 10000 }).result.replicas, 4);
  assert.strictEqual(run({ podRate: 3000, peakRate: 9000 }).result.replicas, 3);
  assert.strictEqual(run({}).result.replicas, undefined);
  assert.ok(run({ podRate: 3000 }).errors.peakRate);
});
