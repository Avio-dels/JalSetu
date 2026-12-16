"""
ml/models/__init__.py
─────────────────────
Runner: `python -m ml.models` trains both models, runs SHAP, and validates.
"""
from .train_volume    import train_volume_model
from .train_structure import train_structure_model
from .shap_analysis   import run_all_shap
from .validate_vs_physics import validate_vs_physics


def main():
    print("\n" + "═" * 60)
    print(" JalSetu ML — Objectives 2-4: Models + SHAP + Validation")
    print("═" * 60)

    vol_metrics  = train_volume_model()
    cls_metrics  = train_structure_model()
    shap_summary = run_all_shap()
    val_results  = validate_vs_physics()

    print("\n" + "═" * 60)
    print(" All objectives complete!")
    print(" Artifacts: ml/artifacts/")
    print("   volume_regressor.joblib")
    print("   structure_classifier.joblib")
    print("   volume_eval.json / volume_cv.json")
    print("   structure_eval.json / structure_cv.json")
    print("   shap_summary.json / shap_*_global.csv / shap_*_local_sample.csv")
    print("   validation_vs_physics.json")
    print(" Reports:")
    print("   ml/reports/ml_vs_physics_report.md")
    print("═" * 60)


if __name__ == "__main__":
    raise SystemExit(main())
