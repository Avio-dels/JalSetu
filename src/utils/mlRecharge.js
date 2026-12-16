/**
 * ML Recharge Model — browser-side decision tree inference.
 * Loads public/model.json and traverses the tree to predict recharge structure type.
 */

let modelCache = null;

export async function loadModel() {
  if (modelCache) return modelCache;
  const res = await fetch("/model.json");
  if (!res.ok) throw new Error("Failed to load ML model");
  modelCache = await res.json();
  return modelCache;
}

/**
 * Predict recharge structure type from site parameters.
 * @param {Object} params - { gwDepth, soilPerm, slope, rainfall, totalArea, population }
 * @returns {{ class: string, reason: string, confidence: number, path: string[] }}
 */
export async function predictRecharge(params) {
  const model = await loadModel();
  const { gwDepth, soilPerm, slope, rainfall, totalArea, population } = params;

  const features = { gwDepth, soilPerm, slope, rainfall, totalArea, population };
  const path = [];

  let node = model.tree;
  while (node.feature) {
    const val = features[node.feature];
    const direction = val <= node.threshold ? "left" : "right";
    path.push(`${node.feature}=${val.toFixed(1)} ${direction === "left" ? "≤" : ">"} ${node.threshold}`);
    node = node[direction];
  }

  // Confidence = proportion of training samples that reached this leaf
  const totalSamples = model.metadata.nSamples;
  const confidence = Math.min((node.samples || 100) / totalSamples, 1).toFixed(2);

  return {
    class: node.class,
    reason: node.reason || "ML model prediction",
    confidence: parseFloat(confidence),
    path,
  };
}

/**
 * Get model metadata for display.
 */
export async function getModelInfo() {
  const model = await loadModel();
  return {
    name: model.name,
    version: model.version,
    depth: model.metadata.depth,
    nSamples: model.metadata.nSamples,
    classes: model.classes,
    features: model.features,
  };
}
