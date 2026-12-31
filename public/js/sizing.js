// Derives Kubernetes settings from measured values. See docs/design.md section 5.
// Section numbers (§) refer to the Camel 4.22 resource consumption guide.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sizing = factory();
})(this, function () {
  const LIMITS = {
    heapTargetRatio: 0.70,   // §5.4.1: keep post-GC heap below 70-80% of max heap
    heapShareOfLimit: 0.75,  // §5.6: MaxRAMPercentage 70-75%
    headroomMin: 1.5,        // §5.2: 1.5-2x observed peak
    headroomMax: 2.0,
    soakGrowth: 0.10,        // threshold chosen by this application
    mismatchTolerance: 1.2,  // threshold chosen by this application
    memoryStepMiB: 64,
    cpuStepMillis: 50
  };

  const REQUIRED = ['heapAfterGc', 'nonHeap', 'memPeak', 'memSteady', 'cpuSteady', 'cpuPeak', 'headroom'];
  const OPTIONAL = ['soakStart', 'soakEnd', 'podRate', 'peakRate'];

  // The epsilon stops floating point noise from adding a whole step.
  const ceilTo = (value, step) => Math.ceil(value / step - 1e-9) * step;

  const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

  function validate(input) {
    const errors = {};
    const values = {};
    REQUIRED.concat(OPTIONAL).forEach((key) => {
      if (isBlank(input[key])) {
        if (REQUIRED.includes(key)) errors[key] = { ja: '入力してください。', en: 'Required.' };
        return;
      }
      const n = Number(input[key]);
      if (!Number.isFinite(n) || n <= 0) errors[key] = { ja: '0 より大きい数値を入力してください。', en: 'Enter a number greater than 0.' };
      else values[key] = n;
    });

    const v = values;
    if (v.headroom < LIMITS.headroomMin || v.headroom > LIMITS.headroomMax) {
      errors.headroom = { ja: '1.5～2.0 の値を入力してください。', en: 'Use a value from 1.5 to 2.0.' };
    }
    if (v.memSteady > v.memPeak) errors.memSteady = { ja: '定常メモリはピーク以下にしてください。', en: 'Steady memory cannot exceed peak memory.' };
    if (v.cpuSteady > v.cpuPeak) errors.cpuSteady = { ja: '定常 CPU はピーク以下にしてください。', en: 'Steady CPU cannot exceed peak CPU.' };
    if (v.heapAfterGc + v.nonHeap > v.memPeak * LIMITS.mismatchTolerance) {
      errors.memPeak = { ja: 'ヒープと非ヒープの合計がコンテナのピークを大きく超えています。測定値を確認してください。', en: 'Heap + non-heap is far above the container peak. Check the measurements.' };
    }
    if (isBlank(input.soakStart) !== isBlank(input.soakEnd)) {
      errors[isBlank(input.soakStart) ? 'soakStart' : 'soakEnd'] = { ja: 'ソーク試験の値は両方入力するか、両方空にしてください。', en: 'Enter both soak test values or neither.' };
    }
    if (isBlank(input.podRate) !== isBlank(input.peakRate)) {
      errors[isBlank(input.podRate) ? 'podRate' : 'peakRate'] = { ja: 'Pod 数を出すには両方入力してください。', en: 'Enter both values to get a pod count.' };
    }
    return { errors, values };
  }

  function calculate(input) {
    const { errors, values: v } = validate(input);
    if (Object.keys(errors).length) return { errors, warnings: [], result: null };

    const warnings = [];
    if (v.soakStart && (v.soakEnd - v.soakStart) / v.soakStart > LIMITS.soakGrowth) {
      warnings.push({ ja: 'ソーク試験中に GC 後ヒープが 10% を超えて増加しました。リークや無制限の蓄積が疑われます。' +
        '解消してから設定値を決めてください（§5.5）。', en: 'Post-GC heap grew more than 10% during the soak test. Suspect a leak or unbounded ' +
        'accumulation and fix it before setting resources (§5.5).' });
      return { errors, warnings, result: null };
    }

    const xmx = ceilTo(v.heapAfterGc / LIMITS.heapTargetRatio, LIMITS.memoryStepMiB);
    // Candidates for the memory limit; the largest one wins.
    const basis = {
      heapShare: xmx / LIMITS.heapShareOfLimit,
      heapPlusNonHeap: xmx + v.nonHeap,
      observedPeak: v.memPeak * v.headroom
    };
    const memoryLimit = ceilTo(Math.max(...Object.values(basis)), LIMITS.memoryStepMiB);
    const result = {
      xmx,
      memoryLimit,
      // Rounded up so the JVM never gets less than xmx.
      maxRamPercentage: Math.ceil(xmx / memoryLimit * 100 - 1e-9),
      memoryRequest: ceilTo(v.memSteady, LIMITS.memoryStepMiB),
      cpuRequest: ceilTo(v.cpuSteady, LIMITS.cpuStepMillis),
      cpuLimit: ceilTo(v.cpuPeak * v.headroom, LIMITS.cpuStepMillis)
    };

    // Only when both throughput values were measured or given.
    if (v.podRate && v.peakRate) result.replicas = Math.ceil(v.peakRate / v.podRate - 1e-9);

    if (result.cpuLimit <= 1000) {
      warnings.push({ ja: 'CPU limit が 1 コア以下の場合、JVM はプロセッサを 1 個と認識し、GC やスレッドプールの既定値が変わります（§5.6）。', en: 'With a CPU limit of 1 core or less the JVM sees 1 processor, which changes GC and ' +
        'thread pool defaults (§5.6).' });
    }
    return { errors, warnings, result, basis, values: v };
  }

  function toYaml(r) {
    return [
      'resources:',
      '  requests:',
      '    cpu: "' + r.cpuRequest + 'm"',
      '    memory: "' + r.memoryRequest + 'Mi"',
      '  limits:',
      '    cpu: "' + r.cpuLimit + 'm"',
      '    memory: "' + r.memoryLimit + 'Mi"',
      'env:',
      '  - name: JAVA_TOOL_OPTIONS',
      '    value: "-XX:MaxRAMPercentage=' + r.maxRamPercentage + '.0"'
    ].join('\n');
  }

  return { LIMITS, calculate, toYaml };
});
