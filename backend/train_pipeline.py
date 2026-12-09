"""
Train & Evaluate Waste Feature Classifier Pipeline
==================================================
Discovers respective datasets inside `TRAINING DATA/`:
  - garbage/           (litter_pile, overflow)
  - waterlogging/      (waterlogging)
  - drainage_problem/  (blocked_drain)
  - clean_areas/       (bin_empty)

Runs 5-fold Stratified Cross-Validation (with fold-isolated horizontal flip augmentation),
fits the final production WasteMLPipeline, and saves it to `backend/models/waste_ml_pipeline.joblib`.
"""

import os
import sys
import numpy as np

# Add backend directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from ml_classifier import (
    extract_augmented_features,
    WasteMLPipeline,
    TRAINING_LABELS,
    DATASET_FOLDER_CLASS,
    PIPELINE_PATH,
)
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score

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
            folder = rel_path.split("/")[0] if "/" in rel_path else ""

            if rel_path in TRAINING_LABELS:
                label = TRAINING_LABELS[rel_path]
            elif fname in TRAINING_LABELS:
                label = TRAINING_LABELS[fname]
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

    X_orig = []
    X_flip = []
    y_list = []

    print("\n[Step 1/4] Extracting multi-modal features (original + augmented flip)...")
    for idx, (rel_path, img_path, label) in enumerate(samples):
        try:
            orig_vec, flip_vec = extract_augmented_features(img_path)
            X_orig.append(orig_vec)
            X_flip.append(flip_vec)
            y_list.append(label)

            if (idx + 1) % 10 == 0 or (idx + 1) == len(samples):
                print(f"  Processed {idx + 1}/{len(samples)} ({rel_path[:34]}... -> {label})")
        except Exception as e:
            print(f"  Error processing {rel_path}: {e}")

    X_orig_arr = np.array(X_orig, dtype=np.float32)
    X_flip_arr = np.array(X_flip, dtype=np.float32)
    y_arr = np.array(y_list)

    print("\nExtracted Feature Matrix Dimensions:")
    print(f"  Unique Samples     : {X_orig_arr.shape[0]}")
    print(f"  Feature Vector Dim : {X_orig_arr.shape[1]} (2048 Deep + {X_orig_arr.shape[1] - 2048} Domain CV)")

    unique_labels, counts = np.unique(y_arr, return_counts=True)
    print("\nClass Distribution:")
    for lbl, cnt in zip(unique_labels, counts):
        print(f"  - {lbl:15s}: {cnt} images ({cnt / len(y_arr) * 100:.1f}%)")

    # Step 2: 5-Fold Stratified Cross-Validation (zero data leakage)
    print("\n[Step 2/4] Running 5-Fold Stratified Cross-Validation...")
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof_preds = np.empty(len(y_arr), dtype=object)

    for fold, (train_idx, val_idx) in enumerate(skf.split(X_orig_arr, y_arr), 1):
        X_tr = np.vstack([X_orig_arr[train_idx], X_flip_arr[train_idx]])
        y_tr = list(y_arr[train_idx]) + list(y_arr[train_idx])

        fold_pipe = WasteMLPipeline()
        fold_pipe.fit(X_tr[:, :2048], X_tr[:, 2048:], y_tr)

        for v_i in val_idx:
            oof_preds[v_i] = fold_pipe.predict(X_orig_arr[v_i])["primaryClass"]

    cv_acc = accuracy_score(y_arr, oof_preds)
    print(f"\n[CV Result] 5-Fold Out-of-Fold Accuracy: {cv_acc * 100:.2f}%")
    print(classification_report(y_arr, oof_preds, digits=3, zero_division=0))

    # Step 3: Fit Final Production Model (original + augmented flips)
    print("[Step 3/4] Fitting Final Production Model on full augmented dataset...")
    X_full = np.vstack([X_orig_arr, X_flip_arr])
    y_full = list(y_arr) + list(y_arr)
    pipeline = WasteMLPipeline()
    pipeline.fit(X_full[:, :2048], X_full[:, 2048:], y_full)

    # Step 4: Evaluate & Save
    print("\n[Step 4/4] Evaluating Production Model on original images...")
    train_preds = [pipeline.predict(vec)["primaryClass"] for vec in X_orig_arr]
    print(classification_report(y_arr, train_preds, digits=3, zero_division=0))

    cm = confusion_matrix(y_arr, train_preds, labels=pipeline.classes_)
    print("Confusion Matrix (rows: true, cols: pred):")
    print(f"{'':15s}" + "".join([f"{c:>15s}" for c in pipeline.classes_]))
    for idx, row in enumerate(cm):
        print(f"{pipeline.classes_[idx]:15s}" + "".join([f"{val:>15d}" for val in row]))

    pipeline.save(PIPELINE_PATH)
    print("\n[Complete] Multi-dataset pipeline saved and ready for production inference.")
    return pipeline


if __name__ == "__main__":
    run_training()
