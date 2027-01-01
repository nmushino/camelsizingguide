const test = require('node:test');
const assert = require('node:assert');
const { estimate } = require('../public/js/estimate');

// The defaults of the Fuse 7 Sizing Guide v1.0.
const base = {
  ssize: 300, speak: 40000, msize: 500, mpeak: 90, hsize: 20000, hpeak: 2,
  logsize: 2, contingency: 90, extraload: 10, growth: 45
};

test('matches the previous calculator for its default inputs', () => {
  assert.deepStrictEqual(estimate(base).result, {
    year1: { cores: 16, pods: 8, memory: 4, disk: 27 },
    year2: { cores: 24, pods: 12, memory: 6, disk: 40 }
  });
});

test('rejects invalid input', () => {
  for (const [key, value] of [['mpeak', 'abc'], ['hsize', ''], ['speak', -1], ['contingency', 0], ['contingency', 100]]) {
    const out = estimate({ ...base, [key]: value });
    assert.ok(out.errors[key], key + '=' + value);
    assert.strictEqual(out.result, null);
  }
});

test('uses the chosen figures', () => {
  const slower = estimate(base, { s: 5000, m: 5000, h: 100 }).result.year1;
  assert.ok(slower.cores > estimate(base).result.year1.cores);
  assert.ok(estimate(base, { s: 1, m: '', h: 1 }).errors.load_m);
});
