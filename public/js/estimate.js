// Rough design-time estimate, carried over from the Fuse 7 Sizing Guide v1.0.
// The benchmark figures are from that version and are NOT validated for Camel 4.22.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Estimate = factory();
})(this, function () {
  // Transactions per core per interval.
  const DATASETS = {
    fuse7: { s: 17651, m: 9098, h: 449 }, // Fuse 7 Sizing Guide v1.0
    local: { s: 84180, m: 10710, h: 195 }, // Camel 4.22 on a local Podman machine
    cluster: { s: 31239, m: 8768, h: 41 } // Camel 4.22 on OpenShift 4.21, average of 3 runs
  };
  const INTERVAL_SEC = 300;
  const PRODUCT_INSTALL_GB = 1;

  function estimate(input, load = DATASETS.fuse7) {
    const errors = {};
    const v = {};
    Object.keys(input).forEach((key) => {
      const n = Number(input[key]);
      if (String(input[key]).trim() === '' || !Number.isFinite(n) || n < 0) {
        errors[key] = { ja: '0 以上の数値を入力してください。', en: 'Enter a number of 0 or more.' };
      } else v[key] = n;
    });
    if (v.contingency !== undefined && (v.contingency < 1 || v.contingency > 99)) {
      errors.contingency = { ja: '1～99 の値を入力してください。', en: 'Use a value from 1 to 99.' };
    }
    Object.keys(DATASETS.fuse7).forEach((k) => {
      if (!(Number(load[k]) > 0)) errors['load_' + k] = { ja: '0 より大きい数値を入力してください。', en: 'Enter a number greater than 0.' };
    });
    if (Object.keys(errors).length) return { errors, result: null };

    const factor = 1 + v.extraload * 0.01;
    const usable = v.contingency * 0.01;
    let cores = 0;
    let memory = 1;
    Object.keys(DATASETS.fuse7).forEach((k) => {
      const peak = v[k + 'peak'];
      cores += Math.ceil((peak / 60 * factor) / (load[k] / INTERVAL_SEC) / usable);
      memory += Math.ceil((peak / 2 * factor) / usable / INTERVAL_SEC * v[k + 'size'] / 1000000);
    });
    const pods = Math.ceil(cores / 2);
    const disk = Math.ceil((v.logsize * (cores / 2) + PRODUCT_INSTALL_GB * (cores / 2)) * factor);
    const year1 = { cores, pods, memory, disk };
    const year2 = {};
    Object.keys(year1).forEach((k) => { year2[k] = Math.ceil(year1[k] * (1 + v.growth * 0.01)); });
    return { errors, result: { year1, year2 } };
  }

  return { estimate, DATASETS };
});
