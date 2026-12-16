"""
ml/models/train_structure.py
────────────────────────────
Objective 3: Train a RandomForestClassifier for CGWB structure_label.

Handles 3-class imbalance via class_weight='balanced'.
Outputs saved to ml/artifacts/:
  - structure_classifier.joblib
  - structure_eval.json
  - structure_cv.json
  - structure_feature_importance.csv
  - structure_confusion_matrix.csv
"""

from __future__ import annotations
import json, os
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score, f1_score, precision_score, recall_score,
    classification_report, confusion_matrix,
)

from .common import (
    load_dataset, get_features_targets, build_preprocessor,
    get_encoded_feature_names, train_test_splitter,
    cross_validate_model, save_model,
    ARTIFACTS, TARGET_CLASSIFY,
)


CLASS_NAMES = ["percolation_pit", "storage_tank", "recharge_trench"]


def train_structure_model(random_state: int = 42) -> dict:
    """
    Train and evaluate the structure classifier.
    Returns a summary dict with metrics and paths.
    """
    print("\n═══════════════════════════════════════════════════════════════")
    print(" Objective 3 — Structure Classifier (RandomForest)")
    print("═══════════════════════════════════════════════════════════════\n")

    # ── 1. Load data ───────────────────────────────────────────────────────────
    print("[1/6] Loading cleaned dataset ...")
    df = load_dataset()
    print(f"  {len(df):,} rows × {len(df.columns)} cols")

    X, y = get_features_targets(df, target_col=TARGET_CLASSIFY)
    print(f"  Target: {TARGET_CLASSIFY}")
    print(f"  Class distribution:")
    dist = y.value_counts(normalize=True)
    for cls, frac in dist.items():
        print(f"    {cls:20s}  {frac:.3f}  (n={y.value_counts()[cls]})")

    # ── 2. Train/test split (stratified) ───────────────────────────────────────
    print("\n[2/6] Stratified train/test split (80/20) ...")
    X_train, X_test, y_train, y_test = train_test_splitter(
        X, y, stratify=y
    )
    print(f"  Train: {len(X_train):,}  |  Test: {len(X_test):,}")

    # ── 3. Build pipeline ──────────────────────────────────────────────────────
    print("\n[3/6] Building pipeline (ColumnTransformer + RandomForestClassifier) ...")
    preprocessor = build_preprocessor()
    classifier = RandomForestClassifier(
        n_estimators=300,
        max_depth=None,
        min_samples_leaf=5,
        class_weight="balanced",     # critical: recharge_trench is 2.3%
        n_jobs=-1,
        random_state=random_state,
    )
    from sklearn.pipeline import Pipeline
    pipeline = Pipeline([
        ("preprocessor", preprocessor),
        ("classifier",   classifier),
    ])

    # ── 4. Fit ─────────────────────────────────────────────────────────────────
    print("\n[4/6] Fitting model ...")
    pipeline.fit(X_train, y_train)
    print("  Done.")

    # ── 5. Evaluate ────────────────────────────────────────────────────────────
    print("\n[5/6] Evaluation ...")
    y_pred = pipeline.predict(X_test)
    y_train_pred = pipeline.predict(X_train)

    # Report per-class metrics
    report = classification_report(y_test, y_pred, output_dict=True)
    report_str = classification_report(y_test, y_pred, digits=4)

    metrics = {
        "train_accuracy": round(accuracy_score(y_train, y_train_pred), 4),
        "test_accuracy":  round(accuracy_score(y_test, y_pred), 4),
        "test_f1_macro":  round(f1_score(y_test, y_pred, average="macro"), 4),
        "test_f1_weighted": round(f1_score(y_test, y_pred, average="weighted"), 4),
        "test_precision_macro": round(precision_score(y_test, y_pred, average="macro"), 4),
        "test_recall_macro":    round(recall_score(y_test, y_pred, average="macro"), 4),
        "n_train": len(y_train),
        "n_test":  len(y_test),
    }

    # Per-class breakdown
    metrics["per_class"] = {}
    for cls in CLASS_NAMES:
        if cls in report:
            metrics["per_class"][cls] = {
                "precision": round(report[cls]["precision"], 4),
                "recall":    round(report[cls]["recall"], 4),
                "f1-score":  round(report[cls]["f1-score"], 4),
                "support":   int(report[cls]["support"]),
            }

    # Confusion matrix
    cm = confusion_matrix(y_test, y_pred, labels=CLASS_NAMES)
    cm_df = pd.DataFrame(cm, index=[f"true_{c}" for c in CLASS_NAMES],
                            columns=[f"pred_{c}" for c in CLASS_NAMES])

    print("  ┌────────────────────────────────────────────────────┐")
    print("  │  Structure Classifier — Test Set                   │")
    print("  ├──────────────────┬──────────────────────────────────┤")
    print(f"  │ Accuracy         │  {metrics['test_accuracy']:.4f}                       │")
    print(f"  │ F1 (macro)       │  {metrics['test_f1_macro']:.4f}                       │")
    print(f"  │ F1 (weighted)    │  {metrics['test_f1_weighted']:.4f}                       │")
    print("  └──────────────────┴──────────────────────────────────┘")
    print("\n  Per-class breakdown:")
    print(report_str)

    # ── Cross-validation ───────────────────────────────────────────────────────
    print("      5-fold CV (f1_macro) ...")
    cv_result = cross_validate_model(pipeline, X_train, y_train, cv=5,
                                     scoring="f1_macro")
    metrics["cv_5fold_f1_macro"] = {
        "mean": round(cv_result["mean"], 4),
        "std":  round(cv_result["std"], 4),
    }
    print(f"  CV F1-macro = {cv_result['mean']:.4f} ± {cv_result['std']:.4f}")

    # ── Feature importance ─────────────────────────────────────────────────────
    feat_names = get_encoded_feature_names(preprocessor)
    importances = pipeline.named_steps["classifier"].feature_importances_
    fi_df = pd.DataFrame({
        "feature":    feat_names,
        "importance": np.round(importances, 6),
    }).sort_values("importance", ascending=False).reset_index(drop=True)
    metrics["top_10_features"] = fi_df.head(10).to_dict("records")

    # ── 6. Save ────────────────────────────────────────────────────────────────
    print("\n[6/6] Saving artefacts ...")
    os.makedirs(ARTIFACTS, exist_ok=True)
    save_model(pipeline, "structure_classifier")

    eval_path = os.path.join(ARTIFACTS, "structure_eval.json")
    with open(eval_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
    print(f"  [saved] {eval_path}")

    fi_path = os.path.join(ARTIFACTS, "structure_feature_importance.csv")
    fi_df.to_csv(fi_path, index=False)
    print(f"  [saved] {fi_path}")

    cv_path = os.path.join(ARTIFACTS, "structure_cv.json")
    with open(cv_path, "w", encoding="utf-8") as f:
        json.dump(cv_result, f, indent=2)
    print(f"  [saved] {cv_path}")

    cm_path = os.path.join(ARTIFACTS, "structure_confusion_matrix.csv")
    cm_df.to_csv(cm_path)
    print(f"  [saved] {cm_path}")

    return metrics


def main():
    metrics = train_structure_model()
    print("\n✓ Objective 3 complete.")
    return metrics


if __name__ == "__main__":
    main()
