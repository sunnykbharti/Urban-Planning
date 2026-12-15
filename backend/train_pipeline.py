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
    print("\n[Step 2/4] Running 5-Fold Stratified Cross-Validation & Threshold Sweep...")
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    fold_evals = []

    for fold, (train_idx, val_idx) in enumerate(skf.split(X_orig_arr, y_arr), 1):
        X_tr = np.vstack([X_orig_arr[train_idx], X_flip_arr[train_idx]])
        y_tr = list(y_arr[train_idx]) + list(y_arr[train_idx])

        fold_pipe = WasteMLPipeline(issue_threshold=0.50)
        fold_pipe.fit(X_tr[:, :2048], X_tr[:, 2048:], y_tr)
        fold_evals.append((fold_pipe, val_idx))

    y_pub_arr = np.array([normalize_public_class(lbl) for lbl in y_arr])
    y_bin_true = np.array([0 if is_clean_class(lbl) else 1 for lbl in y_arr])

    def _eval_oof_at_threshold(thresh: float):
        preds_pub = np.empty(len(y_arr), dtype=object)
        preds_sub = np.empty(len(y_arr), dtype=object)
        for fp, v_idx in fold_evals:
            for v_i in v_idx:
                res = fp.predict(X_orig_arr[v_i], threshold_override=thresh)
                preds_pub[v_i] = res["primaryClass"]
                preds_sub[v_i] = res.get("subClass", res["primaryClass"])
        yb_pred = np.array([0 if is_clean_class(lbl) else 1 for lbl in preds_pub])
        bcm = confusion_matrix(y_bin_true, yb_pred)
        c_fpr = bcm[0, 1] / max(1, bcm[0].sum())
        i_fnr = bcm[1, 0] / max(1, bcm[1].sum())
        bp, br, bf1, _ = precision_recall_fscore_support(y_bin_true, yb_pred, pos_label=1, average="binary", zero_division=0)
        m_acc = accuracy_score(y_pub_arr, preds_pub)
        return preds_pub, preds_sub, yb_pred, m_acc, accuracy_score(y_bin_true, yb_pred), bp, br, bf1, c_fpr, i_fnr, bcm

    thresholds = [round(0.50 + 0.02 * i, 2) for i in range(8)]  # 0.50 .. 0.64
    print("\n--- 5-Fold OOF Threshold Sweep (0.50 -> 0.64) ---")
    print(f"{'Thresh':>6s} | {'3-Cls Acc':>9s} | {'Bin Acc':>7s} | {'Clean FPR':>10s} | {'Issue Rec':>9s} | {'Issue Prec':>10s} | {'Issue FNR':>9s}")
    sweep_rows = []
    for t in thresholds:
        row = _eval_oof_at_threshold(t)
        sweep_rows.append((t, row))
        print(f"{t:6.2f} | {row[3]*100:8.2f}% | {row[4]*100:6.2f}% | {row[8]*100:9.2f}% | {row[6]*100:8.2f}% | {row[5]*100:9.2f}% | {row[9]*100:8.2f}%")

    # Select lowest threshold achieving Clean FPR < 10% and Issue Recall > 92%
    qualifying = [(t, r) for t, r in sweep_rows if r[8] < 0.10 and r[6] > 0.92]
    if qualifying:
        best_threshold, best_row = qualifying[0]
    else:
        # Fallback: lowest FPR with Issue Recall >= 0.90, else best Youden J
        rec90 = [(t, r) for t, r in sweep_rows if r[6] >= 0.90]
        if rec90:
            best_threshold, best_row = min(rec90, key=lambda x: x[1][8])
        else:
            best_threshold, best_row = max(sweep_rows, key=lambda x: x[1][6] - x[1][8])

    oof_preds, oof_sub_preds, y_bin_pred, cv_acc, bin_acc, bin_p, bin_r, bin_f1, clean_fpr, issue_fnr, bin_cm = best_row
    print(f"\n[Threshold Calibration] Selected issue_threshold = {best_threshold:.2f} (Clean FPR={clean_fpr*100:.2f}%, Issue Recall={bin_r*100:.2f}%)")

    sub_cv_acc = accuracy_score(y_arr, oof_sub_preds)
    print(f"\n[CV Result - Granular 7-Class @ t={best_threshold:.2f}] 5-Fold OOF Accuracy: {sub_cv_acc * 100:.2f}%")
    print(classification_report(y_arr, oof_sub_preds, digits=3, zero_division=0))

    print(f"[CV Result - Public 3-Class @ t={best_threshold:.2f}] 5-Fold Out-of-Fold Multi-Class Accuracy: {cv_acc * 100:.2f}%")
    print(classification_report(y_pub_arr, oof_preds, digits=3, zero_division=0))

    oof_labels = sorted(list(set(y_pub_arr)))
    oof_cm = confusion_matrix(y_pub_arr, oof_preds, labels=oof_labels)
    print("5-Fold Public 3-Class OOF Confusion Matrix (rows: true, cols: pred):")
    print(f"{'':22s}" + "".join([f"{c:>22s}" for c in oof_labels]))
    for idx, row in enumerate(oof_cm):
        print(f"{oof_labels[idx]:22s}" + "".join([f"{val:>22d}" for val in row]))

    print(
        f"\n[CV Result @ t={best_threshold:.2f}] 5-Fold Binary (Clean vs Issue): Acc={bin_acc * 100:.2f}% | "
        f"Issue Precision={bin_p:.3f} | Issue Recall={bin_r:.3f} | Issue F1={bin_f1:.3f} | "
        f"Clean False-Alarm FPR={clean_fpr * 100:.2f}% ({bin_cm[0, 1]}/{bin_cm[0].sum()}) | "
        f"Issue FNR={issue_fnr * 100:.2f}% ({bin_cm[1, 0]}/{bin_cm[1].sum()})"
    )
    print(classification_report(y_bin_true, y_bin_pred, target_names=["clean (bin_empty)", "issue (waste/drain/water)"], digits=3, zero_division=0))

    # Step 3: Fit Final Production Model (original + augmented flips) with calibrated threshold
    print(f"[Step 3/4] Fitting Final Production Model (issue_threshold={best_threshold:.2f}) on full augmented dataset...")
    X_full = np.vstack([X_orig_arr, X_flip_arr])
    y_full = list(y_arr) + list(y_arr)
    pipeline = WasteMLPipeline(issue_threshold=best_threshold)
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
