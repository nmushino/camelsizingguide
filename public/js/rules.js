// Flags common resource traps. See docs/design.md section 4.
// Section numbers (§) refer to the Camel 4.22 resource consumption guide.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rules = factory();
})(this, function () {
  const DEFAULTS = {
    producerBufferMB: 32,   // §4.3 bufferMemorySize
    consumerFetchMB: 50,    // §4.3 fetchMaxBytes
    threadStackMB: 1,       // §3.3
    redeliveryCount: 10,    // threshold chosen from the §4.8 example
    redeliveryDelaySec: 30
  };

  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const RULES = [
    { id: 'R1', ref: '§4.2', title: { ja: '無制限の集約', en: 'Unbounded aggregation' },
      when: (c) => c.aggregate && !c.completionTimeout,
      advice: { ja: '未完了のグループがメモリに残り続けます。completion timeout を設定し、永続リポジトリを検討してください。', en: 'Incomplete groups stay in memory. Add a completion timeout and consider a persistent repository.' } },
    { id: 'R2', ref: '§4.3', title: { ja: '大きな Kafka クライアントバッファ', en: 'Large Kafka client buffers' },
      when: (c) => num(c.kafkaProducers) + num(c.kafkaConsumers) > 0,
      advice: { ja: 'バッファの上限はインスタンスごとです。bufferMemorySize と fetchMaxBytes を見直してください。', en: 'Buffer limits apply per instance. Review bufferMemorySize and fetchMaxBytes.' } },
    { id: 'R3', ref: '§4.4', title: { ja: 'streaming なしの Parallel Split', en: 'Parallel split without streaming' },
      when: (c) => c.parallelSplit && !c.splitStreaming,
      advice: { ja: '全パートが同時にメモリに載ります。splitter の streaming を有効にしてください。', en: 'All parts are held in memory at once. Enable streaming on the splitter.' } },
    { id: 'R4', ref: '§4.5', title: { ja: '文書全体のメモリ展開', en: 'Whole document loaded into memory' },
      when: (c) => c.largeDocuments && (c.csvNoLazyLoad || c.jaxb || c.xslt),
      advice: { ja: 'streaming や遅延読み込みを使ってください（CSV は lazyLoad、大きな XML は xtokenize / StAX）。', en: 'Use streaming or lazy loading: CSV lazyLoad, or xtokenize / StAX for large XML.' } },
    { id: 'R5', ref: '§4.6', title: { ja: '接続プールの枯渇', en: 'Connection pool exhaustion' },
      when: (c) => c.httpProducer,
      advice: { ja: 'maxTotalConnections、connectionsPerRoute、タイムアウトを確認し、circuit breaker を検討してください。', en: 'Check maxTotalConnections, connectionsPerRoute and timeouts. Consider a circuit breaker.' } },
    { id: 'R6', ref: '§4.7', title: { ja: 'stream caching の設定', en: 'Stream caching configuration' },
      when: (c) => c.streamCachingOff || (c.highSpoolThreshold && c.largeDocuments),
      advice: { ja: '無効の場合、ストリームは一度しか読めません。spool 閾値が高いと大きな本文がヒープに残ります。', en: 'With caching off a stream can be read only once. A high spool threshold keeps large bodies on the heap.' } },
    { id: 'R7', ref: '§4.8', title: { ja: '過剰な再配信', en: 'Aggressive redelivery' },
      when: (c) => num(c.redeliveries) >= DEFAULTS.redeliveryCount ||
        (num(c.redeliveries) > 0 && num(c.redeliveryDelay) >= DEFAULTS.redeliveryDelaySec),
      advice: { ja: '障害中に失敗した exchange が滞留します。dead letter channel を使い、再試行回数を制限してください。', en: 'Failed exchanges pile up during an outage. Use a dead letter channel and limit retries.' } },
    { id: 'R8', ref: '§4.9', title: { ja: '可観測性のオーバーヘッド', en: 'Observability overhead' },
      when: (c) => [c.jmxExtended, c.micrometer, c.messageHistory, c.tracing].filter(Boolean).length >= 2,
      advice: { ja: 'コストは累積します。監視するものだけを有効にし、トレースのサンプリングを検討してください。', en: 'Costs add up. Enable only what you monitor, and consider trace sampling.' } },
    { id: 'R9', ref: '§4.10', title: { ja: '動的エンドポイントのキャッシュ入れ替わり', en: 'Dynamic endpoint cache churn' },
      when: (c) => c.uniqueToD,
      advice: { ja: '可変部分をヘッダーに移すか、toD() の cacheSize を設定してください。', en: 'Move the variable part into headers, or set cacheSize on toD().' } },
    { id: 'R10', ref: '§5.8', title: { ja: '水平スケールの制約', en: 'Limits on horizontal scaling' },
      when: (c) => c.inMemoryAggregate || c.exclusiveFile || c.singletonRoute,
      advice: { ja: 'このパターンはそのままではスケールアウトできません。ルートを再設計するか、状態を外部化してください。', en: 'These patterns do not scale out as they are. Redesign the route or externalise the state.' } }
  ];

  const evaluate = (config) => RULES.filter((r) => r.when(config))
    .map(({ id, ref, title, advice }) => ({ id, ref, title, advice }));

  // Configured ceilings, not estimates of actual use, so they are never summed.
  const ceilings = (c) => ({
    producerBufferMB: num(c.kafkaProducers) * (num(c.bufferMemoryMB) || DEFAULTS.producerBufferMB),
    consumerFetchMB: num(c.kafkaConsumers) * (num(c.fetchMaxMB) || DEFAULTS.consumerFetchMB),
    threadStackMB: num(c.platformThreads) * DEFAULTS.threadStackMB
  });

  return { DEFAULTS, evaluate, ceilings };
});
