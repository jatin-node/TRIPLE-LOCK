// Pure-JS Isolation Forest (Liu et al., 2008). No dependencies.
// Anomalies are isolated in fewer random splits -> shorter path -> higher score.

export const mulberry32 = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Average path length of an unsuccessful BST search over n points.
const c = (n) => (n <= 1 ? 0 : n === 2 ? 1 : 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n);

const buildTree = (rows, depth, maxDepth, rand) => {
  if (depth >= maxDepth || rows.length <= 1) return { size: rows.length };
  const dims = rows[0].length;
  // Pick a feature that actually varies; give up after a few tries.
  for (let attempt = 0; attempt < dims; attempt++) {
    const f = Math.floor(rand() * dims);
    let min = Infinity, max = -Infinity;
    for (const r of rows) { if (r[f] < min) min = r[f]; if (r[f] > max) max = r[f]; }
    if (min === max) continue;
    const split = min + rand() * (max - min);
    const left = [], right = [];
    for (const r of rows) (r[f] < split ? left : right).push(r);
    return {
      f, split,
      left: buildTree(left, depth + 1, maxDepth, rand),
      right: buildTree(right, depth + 1, maxDepth, rand),
    };
  }
  return { size: rows.length };
};

const pathLength = (node, x, depth = 0) => {
  if (node.f === undefined) return depth + c(node.size);
  return pathLength(x[node.f] < node.split ? node.left : node.right, x, depth + 1);
};

export class IsolationForest {
  constructor({ trees = 100, sampleSize = 256, seed = 42 } = {}) {
    this.nTrees = trees;
    this.sampleSize = sampleSize;
    this.seed = seed;
    this.trees = [];
    this.psi = 0;
  }

  fit(data) {
    const rand = mulberry32(this.seed);
    this.psi = Math.min(this.sampleSize, data.length);
    const maxDepth = Math.ceil(Math.log2(Math.max(this.psi, 2)));
    this.trees = [];
    for (let t = 0; t < this.nTrees; t++) {
      const sample = [];
      for (let i = 0; i < this.psi; i++) sample.push(data[Math.floor(rand() * data.length)]);
      this.trees.push(buildTree(sample, 0, maxDepth, rand));
    }
    return this;
  }

  // Raw anomaly score in (0,1). ~0.5 typical, towards 1 = anomalous.
  score(x) {
    const avg = this.trees.reduce((s, tree) => s + pathLength(tree, x), 0) / this.trees.length;
    return 2 ** (-avg / c(this.psi));
  }
}
