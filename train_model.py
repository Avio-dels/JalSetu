"""
JalSetu ML Recharge Model Trainer
Trains a Decision Tree on synthetic IS:15797 / CGWB-style data and exports
it as JSON for browser inference.

Usage:
    pip install numpy scikit-learn
    python train_model.py [output_path]      # default: public/model.json

Browser rule: at each node, x[feature] <= threshold -> left, else right.
"""

import json
import os
import sys

import numpy as np
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier, _tree

SEED = 42

FEATURE_NAMES = [
    "gwDepth",     # groundwater depth (m bgl)
    "soilPerm",    # soil permeability k (mm/hr)
    "slope",       # ground slope (%)
    "rainfall",    # annual rainfall (mm)
    "totalArea",   # roof catchment area (m²)
    "population",  # building population
]
# NOTE: totalArea and population are not used by the rule engine, so the tree
# will (correctly) ignore them. Kept so the browser feature vector is unchanged.


# ─── RULE ENGINE (label source) ──────────────────────────────────────────────
def rule_label(gw, k, slope, rain, area, pop):
    if gw < 5:
        return "Recharge Shaft"
    if k < 0.1:
        return "Storage Tank Only"
    if slope > 10:
        return "Recharge Trench"

    s = 0
    s += 30 if gw > 20 else 20 if gw > 10 else 10
    s += 30 if k > 5 else 20 if k > 1 else 10
    s += 25 if rain > 800 else 15 if rain > 500 else 5
    s += 15 if slope < 2 else 10 if slope < 5 else 5
    score = min(s, 100)

    if score >= 70:
        return "Recharge Pit + Storage"
    if score >= 40:
        return "Recharge Pit"
    return "Storage Tank"


# ─── DATA ────────────────────────────────────────────────────────────────────
def generate_data(n=20000, seed=SEED):
    rng = np.random.default_rng(seed)
    X = np.column_stack([
        rng.uniform(1, 40, n),                 # gwDepth
        np.exp(rng.uniform(-3, 3, n)),         # soilPerm, log-uniform ~0.05–20
        rng.uniform(0, 25, n),                 # slope
        rng.uniform(300, 2500, n),             # rainfall
        rng.uniform(20, 800, n),               # totalArea
        rng.uniform(2, 500, n),                # population
    ])
    y = np.array([rule_label(*row) for row in X])
    return X, y


# ─── EXPORT ──────────────────────────────────────────────────────────────────
def tree_to_dict(clf, feature_names):
    t = clf.tree_
    classes = clf.classes_  # sklearn sorts labels alphabetically; always use this

    def recurse(i):
        if t.children_left[i] == _tree.TREE_LEAF:
            counts = t.value[i][0]
            probs = counts / counts.sum()
            idx = int(np.argmax(probs))
            return {
                "class": str(classes[idx]),
                "confidence": round(float(probs[idx]), 4),
                "samples": int(t.n_node_samples[i]),
            }
        return {
            "feature": feature_names[int(t.feature[i])],
            "threshold": round(float(t.threshold[i]), 4),
            "left": recurse(t.children_left[i]),
            "right": recurse(t.children_right[i]),
        }

    return recurse(0)


def predict_json(node, sample):
    """Mirror of the browser inference, used to verify the export."""
    while "class" not in node:
        node = node["left"] if sample[node["feature"]] <= node["threshold"] else node["right"]
    return node["class"]


def export_model(clf, feature_names, metrics, path):
    model = {
        "name": "JalSetu Recharge Predictor",
        "version": "1.1.0",
        "type": "DecisionTreeClassifier",
        "features": feature_names,
        "classes": [str(c) for c in clf.classes_],
        "tree": tree_to_dict(clf, feature_names),
        "metadata": {
            "trainedOn": "synthetic IS:15797/CGWB rule-based data",
            "nTrain": metrics["n_train"],
            "depth": int(clf.get_depth()),
            "leaves": int(clf.get_n_leaves()),
            "testAccuracy": round(metrics["test_acc"], 4),
            "note": "Labels come from the rule engine; model approximates its boundaries.",
        },
    }
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(model, f, indent=2)
    print(f"✓ Exported {path} (depth {clf.get_depth()}, {clf.get_n_leaves()} leaves)")


# ─── MAIN ────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("-o", "--out", default="public/model.json")
    out_path = ap.parse_args().out

    X, y = generate_data()
    for label, c in zip(*np.unique(y, return_counts=True)):
        print(f"  {label}: {c} ({c / len(y):.0%})")

    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=0.2, random_state=SEED, stratify=y
    )

    clf = DecisionTreeClassifier(
        max_depth=10,
        min_samples_leaf=10,
        min_samples_split=20,
        class_weight="balanced",
        random_state=SEED,
    ).fit(X_tr, y_tr)

    y_pred = clf.predict(X_te)
    test_acc = accuracy_score(y_te, y_pred)
    print(f"\nTrain acc: {clf.score(X_tr, y_tr):.1%} | Test acc: {test_acc:.1%}")
    print(classification_report(y_te, y_pred, zero_division=0))

    # Verify JSON tree == sklearn predictions
    tree = tree_to_dict(clf, FEATURE_NAMES)
    mismatches = sum(
        predict_json(tree, dict(zip(FEATURE_NAMES, row))) != p
        for row, p in zip(X_te, y_pred)
    )
    assert mismatches == 0, f"JSON tree disagrees with sklearn on {mismatches} samples"
    print("✓ JSON tree matches sklearn predictions")

    export_model(
        clf, FEATURE_NAMES,
        {"n_train": len(y_tr), "test_acc": test_acc},
        out_path,
    )
