"""
ml/models/shap_analysis.py
──────────────────────────
Objective 4: SHAP TreeExplainer for both trained models.
Outputs saved to ml/artifacts/:
  - shap_volume_global.csv          (mean |SHAP| per feature, top 20)
  - shap_volume_local_sample.csv    (SHAP values for 100 random test rows)
  - shap_structure_global.csv
  - shap_structure_local_sample.csv
  - shap_summary.json               (top-10 features per model for report)
"""

from __future__ import annotations
import json, os, sys
import numpy as np
import pandas as pd
import shap

from .common import (
    load_dataset, get_features_targets, build_preprocessor,
    get_encoded_feature_names, train_test_splitter,
    ARTIFACTS, TARGET_REGRESS, TARGET_CLASSIFY,
)


CLASS_NAMES = ["percolation_pit", "storage_tank", "recharge_trench"]


def compute_shap_volume(n_test_sample: int = 200, random_state: int = 42) -> dict:
    """
    Compute SHAP values for the volume regressor.
    Uses TreeExplainer on the fitted RandomForestRegressor.
    Returns summary dict.
    """
    print("\n── SHAP: Volume Regressor ──────────────────────────────────")
    from sklearn.pipeline import Pipeline
    import joblib

    pipe: Pipeline = joblib.load(os.path.join(ARTIFACTS, "volume_regressor.joblib"))
    preprocessor = pipe.named_steps["preprocessor"]
    model = pipe.named_steps["regressor"]

    df = load_dataset()
    X, y = get_features_targets(df, target_col=TARGET_REGRESS)
    _, X_test, _, _ = train_test_splitter(X, y, random_state=random_state)

    # Transform to encoded feature space
    X_test_enc = preprocessor.transform(X_test)
    feat_names = get_encoded_feature_names(preprocessor)

    # Sub-sample for SHAP (TreeExplainer on full test set is fine but slow to write)
    rng = np.random.default_rng(random_state)
    idx = rng.choice(len(X_test_enc), size=min(n_test_sample, len(X_test_enc)), replace=False)
    X_shap = X_test_enc[idx]

    print(f"  Running TreeExplainer on {len(X_shap)} samples ...")
    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X_shap)

    # shap_values is a single array for regression (n_samples × n_features)
    if isinstance(shap_values, np.ndarray) and shap_values.ndim == 3:
        # some RF versions return (n_classes, n_samples, n_features)
        shap_values = shap_values.mean(axis=0)

    mean_abs = np.abs(shap_values).mean(axis=0)
    global_df = pd.DataFrame({
        "feature":        feat_names,
        "mean_abs_shap":  np.round(mean_abs, 6),
    }).sort_values("mean_abs_shap", ascending=False).reset_index(drop=True)

    # Local SHAP sample
    local_df = pd.DataFrame(shap_values, columns=feat_names)
    local_df.insert(0, "sample_idx", idx)

    summary = {
        "top_10": global_df.head(10).to_dict("records"),
        "n_test": int(len(X_test)),
        "n_shap_samples": int(len(X_shap)),
    }

    # Save
    global_df.to_csv(os.path.join(ARTIFACTS, "shap_volume_global.csv"), index=False)
    local_df.head(100).to_csv(os.path.join(ARTIFACTS, "shap_volume_local_sample.csv"), index=False)
    print(f"  Top 10 features (volume):")
    for _, row in global_df.head(10).iterrows():
        bar = "█" * int(row["mean_abs_shap"] / global_df["mean_abs_shap"].max() * 30)
        print(f"    {row['feature']:25s}  {row['mean_abs_shap']:.4f}  {bar}")

    return summary


def compute_shap_structure(n_test_sample: int = 200, random_state: int = 42) -> dict:
    """
    Compute SHAP values for the structure classifier.
    TreeExplainer returns per-class SHAP values for classifiers;
    we report the mean absolute SHAP across all classes.
    """
    print("\n── SHAP: Structure Classifier ──────────────────────────────")
    from sklearn.pipeline import Pipeline
    import joblib

    pipe: Pipeline = joblib.load(os.path.join(ARTIFACTS, "structure_classifier.joblib"))
    preprocessor = pipe.named_steps["preprocessor"]
    model = pipe.named_steps["classifier"]

    df = load_dataset()
    X, y = get_features_targets(df, target_col=TARGET_CLASSIFY)
    _, X_test, _, _ = train_test_splitter(X, y, stratify=y, random_state=random_state)

    X_test_enc = preprocessor.transform(X_test)
    feat_names = get_encoded_feature_names(preprocessor)

    rng = np.random.default_rng(random_state)
    idx = rng.choice(len(X_test_enc), size=min(n_test_sample, len(X_test_enc)), replace=False)
    X_shap = X_test_enc[idx]

    print(f"  Running TreeExplainer on {len(X_shap)} samples ...")
    explainer = shap.TreeExplainer(model)

    # For classifiers with multi-output, shap_values is list of arrays (one per class)
    shap_values_raw = explainer.shap_values(X_shap)
    # For scikit-learn ≥1.3 RFClassifier with >2 classes, returns (n_classes, n_samples, n_features)
    if isinstance(shap_values_raw, np.ndarray) and shap_values_raw.ndim == 3:
        # Mean absolute across classes for global ranking
        mean_abs_all = np.abs(shap_values_raw).mean(axis=(0, 2))  # per-class mean → per-feature
        shap_global = mean_abs_all
        # Per-class SHAP for local: report class with highest SHAP (most different from average)
    elif isinstance(shap_values_raw, list):
        stacked = np.stack(shap_values_raw, axis=0)  # (n_classes, n_samples, n_features)
        shap_global = np.abs(stacked).mean(axis=(0, 2))
    else:
        shap_global = np.abs(shap_values_raw).mean(axis=0)

    global_df = pd.DataFrame({
        "feature":        feat_names,
        "mean_abs_shap":  np.round(shap_global, 6),
    }).sort_values("mean_abs_shap", ascending=False).reset_index(drop=True)

    summary = {
        "top_10": global_df.head(10).to_dict("records"),
        "n_test": int(len(X_test)),
        "n_shap_samples": int(len(X_shap)),
    }

    global_df.to_csv(os.path.join(ARTIFACTS, "shap_structure_global.csv"), index=False)

    # Local sample: store raw shap values for each class
    # shap_values_raw can be:
    #   - (n_samples, n_features, n_classes) — recent shap versions
    #   - list of (n_samples, n_features) arrays — one per class
    local_frames = []
    if isinstance(shap_values_raw, np.ndarray) and shap_values_raw.ndim == 3:
        n_cls = shap_values_raw.shape[2]
        for ci in range(n_cls):
            cls_name = CLASS_NAMES[ci] if ci < len(CLASS_NAMES) else f"class_{ci}"
            frame = pd.DataFrame(shap_values_raw[:, :, ci], columns=feat_names)
            frame.insert(0, "sample_idx", idx)
            frame.insert(1, "shap_for_class", cls_name)
            local_frames.append(frame.head(100))
    elif isinstance(shap_values_raw, list):
        for ci, arr in enumerate(shap_values_raw):
            cls_name = CLASS_NAMES[ci] if ci < len(CLASS_NAMES) else f"class_{ci}"
            frame = pd.DataFrame(arr, columns=feat_names)
            frame.insert(0, "sample_idx", idx)
            frame.insert(1, "shap_for_class", cls_name)
            local_frames.append(frame.head(100))
    else:
        frame = pd.DataFrame(shap_values_raw, columns=feat_names)
        frame.insert(0, "sample_idx", idx)
        local_frames.append(frame.head(100))

    local_df = pd.concat(local_frames, ignore_index=True)

    local_df.head(100).to_csv(os.path.join(ARTIFACTS, "shap_structure_local_sample.csv"), index=False)

    print(f"  Top 10 features (structure):")
    for _, row in global_df.head(10).iterrows():
        bar = "█" * int(row["mean_abs_shap"] / global_df["mean_abs_shap"].max() * 30)
        print(f"    {row['feature']:25s}  {row['mean_abs_shap']:.4f}  {bar}")

    return summary


def run_all_shap(n_test_sample: int = 200) -> dict:
    """
    Run SHAP analysis for both models. Returns combined summary.
    """
    print("\n═══════════════════════════════════════════════════════════════")
    print(" Objective 4 — SHAP Explanations")
    print("═══════════════════════════════════════════════════════════════")

    summary = {}
    summary["volume"] = compute_shap_volume(n_test_sample=n_test_sample)
    summary["structure"] = compute_shap_structure(n_test_sample=n_test_sample)

    # Save combined summary
    path = os.path.join(ARTIFACTS, "shap_summary.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(f"\n  [saved] {path}")

    return summary


def main():
    summary = run_all_shap()
    print("\n✓ Objective 4 complete.")
    return summary


if __name__ == "__main__":
    main()
