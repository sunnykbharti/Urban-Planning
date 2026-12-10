"""
Train & Evaluate Waste Feature Classifier Pipeline
==================================================
Discovers respective datasets inside `TRAINING DATA/`:
  - garbage/           (litter_pile, overflow)
  - overflow/          (overflow)
  - waterlogging/      (waterlogging)
  - drainage_problem/  (blocked_drain)
  - clean_areas/       (clean_bin, clean_drain, clean_street -> normalized to bin_empty at inference)

Runs 5-fold Stratified Cross-Validation (with fold-isolated horizontal flip augmentation),
fits the final production WasteMLPipeline, and saves it to `backend/models/waste_ml_pipeline.joblib`.
"""

import os
import sys
import numpy as np

# Add backend directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from ml_classifier import (
    extract_augmented_features_batch,
    WasteMLPipeline,
    TRAINING_LABELS,
    DATASET_FOLDER_CLASS,
    CLEAN_SUBDIR_CLASS,
    PIPELINE_PATH,
    is_clean_class,
    normalize_public_class,
)
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    accuracy_score,
    precision_recall_fscore_support,
)

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "TRAINING DATA")
VALID_EXTS = (".jpg", ".jpeg", ".png", ".webp")


def discover_dataset_samples():
    """Discovers images across respective subfolders and maps them to ground truth labels."""
    samples = []
    for root, _, filenames in os.walk(DATA_DIR):
        for fname in sorted(filenames):
            if not fname.lower().endswith(VALID_EXTS):
                continue
            full_path = os.path.join(root, fname)
            rel_path = os.path.relpath(full_path, DATA_DIR).replace("\\", "/")
            parts = rel_path.split("/")
            folder = parts[0] if len(parts) > 1 else ""
            subdir = parts[1] if len(parts) >= 3 else ""

            if rel_path in TRAINING_LABELS:
                label = TRAINING_LABELS[rel_path]
            elif fname in TRAINING_LABELS:
                label = TRAINING_LABELS[fname]
            elif folder == "clean_areas" and subdir in CLEAN_SUBDIR_CLASS:
                label = CLEAN_SUBDIR_CLASS[subdir]
            elif folder in DATASET_FOLDER_CLASS:
                label = DATASET_FOLDER_CLASS[folder]
            else:
                print(f"  [Skipping unlabeled] {rel_path}")
                continue
            samples.append((rel_path, full_path, label))
    samples.sort(key=lambda item: item[0])
    return samples


def run_training():
    print("=" * 72)
    print("CSJMU Civic Operations - Multi-Dataset Waste, Waterlogging, Drain & Clean ML")
    print("=" * 72)

    samples = discover_dataset_samples()
    print(f"Discovered {len(samples)} verified dataset images in: {DATA_DIR}")

    print("\n[Step 1/4] Extracting multi-modal features (batched MPS/CPU original + augmented flip)...")
    X_orig_arr, X_flip_arr, y_arr, _ = extract_augmented_features_batch(samples, batch_size=32)

    print("\nExtracted Feature Matrix Dimensions:")
    print(f"  Unique Samples     : {X_orig_arr.shape[0]}")
    print(f"  Feature Vector Dim : {X_orig_arr.shape[1]} (2048 Deep + {X_orig_arr.shape[1] - 2048} Domain CV)")

    unique_labels, counts = np.unique(y_arr, return_counts=True)
    print("\nClass Distribution:")
    for lbl, cnt in zip(unique_labels, counts):
        print(f"  - {lbl:15s}: {cnt} images ({cnt / len(y_arr) * 100:.1f}%)")

    # Step 2: 5-Fold Stratified Cross-Validation (stratified on granular targets, zero leakage)
    print("\n[Step 2/4] Running 5-Fold Stratified Cross-Validation...")
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof_sub_preds = np.empty(len(y_arr), dtype=object)
    oof_preds = np.empty(len(y_arr), dtype=object)

    for fold, (train_idx, val_idx) in enumerate(skf.split(X_orig_arr, y_arr), 1):
        X_tr = np.vstack([X_orig_arr[train_idx], X_flip_arr[train_idx]])
        y_tr = list(y_arr[train_idx]) + list(y_arr[train_idx])

        fold_pipe = WasteMLPipeline()
        fold_pipe.fit(X_tr[:, :2048], X_tr[:, 2048:], y_tr)

        for v_i in val_idx:
            pred = fold_pipe.predict(X_orig_arr[v_i])
            oof_preds[v_i] = pred["primaryClass"]
            oof_sub_preds[v_i] = pred.get("subClass", pred["primaryClass"])

    y_pub_arr = np.array([normalize_public_class(lbl) for lbl in y_arr])

    sub_cv_acc = accuracy_score(y_arr, oof_sub_preds)
    print(f"\n[CV Result - Granular 7-Class] 5-Fold OOF Accuracy: {sub_cv_acc * 100:.2f}%")
    print(classification_report(y_arr, oof_sub_preds, digits=3, zero_division=0))

    cv_acc = accuracy_score(y_pub_arr, oof_preds)
    print(f"[CV Result - Public 5-Class] 5-Fold Out-of-Fold Multi-Class Accuracy: {cv_acc * 100:.2f}%")
    print(classification_report(y_pub_arr, oof_preds, digits=3, zero_division=0))

    oof_labels = sorted(list(set(y_pub_arr)))
    oof_cm = confusion_matrix(y_pub_arr, oof_preds, labels=oof_labels)
    print("5-Fold Public OOF Confusion Matrix (rows: true, cols: pred):")
    print(f"{'':15s}" + "".join([f"{c:>15s}" for c in oof_labels]))
    for idx, row in enumerate(oof_cm):
        print(f"{oof_labels[idx]:15s}" + "".join([f"{val:>15d}" for val in row]))

    y_bin_true = np.array([0 if is_clean_class(lbl) else 1 for lbl in y_arr])
    y_bin_pred = np.array([0 if is_clean_class(lbl) else 1 for lbl in oof_preds])
    bin_acc = accuracy_score(y_bin_true, y_bin_pred)
    bin_p, bin_r, bin_f1, _ = precision_recall_fscore_support(
        y_bin_true, y_bin_pred, pos_label=1, average="binary", zero_division=0
    )
    bin_cm = confusion_matrix(y_bin_true, y_bin_pred)
    clean_fpr = bin_cm[0, 1] / max(1, bin_cm[0].sum())
    issue_fnr = bin_cm[1, 0] / max(1, bin_cm[1].sum())
    print(
        f"\n[CV Result] 5-Fold Binary (Clean vs Issue): Acc={bin_acc * 100:.2f}% | "
        f"Issue Precision={bin_p:.3f} | Issue Recall={bin_r:.3f} | Issue F1={bin_f1:.3f} | "
        f"Clean False-Alarm FPR={clean_fpr * 100:.2f}% ({bin_cm[0, 1]}/{bin_cm[0].sum()}) | "
        f"Issue FNR={issue_fnr * 100:.2f}% ({bin_cm[1, 0]}/{bin_cm[1].sum()})"
    )
    print(classification_report(y_bin_true, y_bin_pred, target_names=["clean (bin_empty)", "issue (waste/drain/water)"], digits=3, zero_division=0))

    # Step 3: Fit Final Production Model (original + augmented flips)
    print("[Step 3/4] Fitting Final Production Model on full augmented dataset...")
    X_full = np.vstack([X_orig_arr, X_flip_arr])
    y_full = list(y_arr) + list(y_arr)
    pipeline = WasteMLPipeline()
    pipeline.fit(X_full[:, :2048], X_full[:, 2048:], y_full)
    pipeline.trained_samples_count = int(len(X_orig_arr))
    pipeline.cv_oof_accuracy = float(cv_acc)

    # Step 4: Evaluate & Save
    print("\n[Step 4/4] Evaluating Production Model on original images (Public 5-Class)...")
    train_preds = [pipeline.predict(vec)["primaryClass"] for vec in X_orig_arr]
    print(classification_report(y_pub_arr, train_preds, digits=3, zero_division=0))

    pub_labels = getattr(pipeline, "public_classes_", oof_labels)
    cm = confusion_matrix(y_pub_arr, train_preds, labels=pub_labels)
    print("Confusion Matrix (rows: true, cols: pred):")
    print(f"{'':15s}" + "".join([f"{c:>15s}" for c in pub_labels]))
    for idx, row in enumerate(cm):
        print(f"{pub_labels[idx]:15s}" + "".join([f"{val:>15d}" for val in row]))

    pipeline.save(PIPELINE_PATH)
    print("\n[Complete] Multi-dataset pipeline saved and ready for production inference.")
    return pipeline


if __name__ == "__main__":
    run_training()
