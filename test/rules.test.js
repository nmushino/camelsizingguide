const test = require('node:test');
const assert = require('node:assert');
const { evaluate, ceilings } = require('../public/js/rules');

const ids = (config) => evaluate(config).map((f) => f.id);

const cases = [
  ['R1', { aggregate: true }, { aggregate: true, completionTimeout: true }],
  ['R2', { kafkaProducers: 1 }, { kafkaProducers: 0 }],
  ['R3', { parallelSplit: true }, { parallelSplit: true, splitStreaming: true }],
  ['R4', { largeDocuments: true, jaxb: true }, { jaxb: true }],
  ['R5', { httpProducer: true }, {}],
  ['R6', { streamCachingOff: true }, { highSpoolThreshold: true }],
  ['R7', { redeliveries: 10 }, { redeliveries: 9, redeliveryDelay: 29 }],
  ['R8', { micrometer: true, tracing: true }, { micrometer: true }],
  ['R9', { uniqueToD: true }, {}],
  ['R10', { singletonRoute: true }, {}]
];

for (const [id, hit, miss] of cases) {
  test(id + ' matches only when its condition holds', () => {
    assert.ok(ids(hit).includes(id));
    assert.ok(!ids(miss).includes(id));
  });
}

test('ceilings use defaults and accept overrides', () => {
  assert.deepStrictEqual(ceilings({ kafkaProducers: 5, kafkaConsumers: 2, platformThreads: 50 }),
    { producerBufferMB: 160, consumerFetchMB: 100, threadStackMB: 50 });
  assert.strictEqual(ceilings({ kafkaProducers: 2, bufferMemoryMB: 16 }).producerBufferMB, 32);
});
