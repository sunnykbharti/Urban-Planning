"""
CSJMU Civic Operations & Urban Planning
Machine Learning Feature Extraction & Waste Classification Pipeline
===================================================================
Extracts high-dimensional visual feature vectors from civic & campus imagery:
1. Deep Semantic Representation (ResNet-50 Convolutional Feature Embeddings)
2. Domain Class Activations (Litter, Dustbin, Storm Drain, Water, Landmark probabilities)
3. Chromatic & Color Distributions (Green lawn vegetation, dark water/sludge, dried foliage)
4. Texture & Spatial Clutter Grids (Canny edge density, Laplacian variance, patch gradients)
5. Geometric & Grate Structures (Hough line orientation peaks for storm grates and canals)

Trained with supervised multi-class and binary ensemble classifiers to accurately identify:
- Clean Areas / Parts & Sanitary Environments (bin_empty) -> Clean Space Verified
- Campus Waterlogging & Standing Water (waterlogging) -> Waterlogging
- Blocked Storm Drains, Gutters & Drainage Canals (blocked_drain) -> Drainage Problem
- Solid Waste Piles & Scattered Trash (litter_pile) -> Garbage / Solid Waste
- Overflowing Bins & Receptacles (overflow) -> Garbage (Bin Overflow)
"""

import os
import sys
import warnings
from concurrent.futures import ThreadPoolExecutor
warnings.filterwarnings("ignore", category=RuntimeWarning)

import cv2
import numpy as np
import torch
from torchvision import models
from PIL import Image, ImageOps
import joblib

# Register alias in sys.modules so joblib unpickling succeeds whether loaded as 'ml_classifier' or 'backend.ml_classifier'
if "ml_classifier" not in sys.modules:
    sys.modules["ml_classifier"] = sys.modules[__name__]

from sklearn.preprocessing import StandardScaler, normalize
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score

MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
PIPELINE_PATH = os.path.join(MODEL_DIR, "waste_ml_pipeline.joblib")

DEFAULT_ISSUE_THRESHOLD = 0.50
CLEAN_SUBCLASSES = ("bin_empty", "clean_bin", "clean_drain", "clean_street")

# Subdirectory -> granular clean target mapping inside `TRAINING DATA/clean_areas/`
CLEAN_SUBDIR_CLASS = {
    "rf_overflow_clean_bins": "clean_bin",
    "k_smartwaste_empty": "clean_bin",
    "k_cont_empty": "clean_bin",
    "rf_bin_fill2_empty": "clean_bin",
    "k_outdoor_empty": "clean_bin",
    "rf_closed_manhole": "clean_drain",
    "rf_good_manhole": "clean_drain",
    "rf_clean_drains_v2": "clean_drain",
    "k_clean_room": "clean_street",
    "k_good_road": "clean_street",
    "k_indian_campus_clean": "clean_street",
}


PUBLIC_CLASSES = ["bin_empty", "drainage_waterlogging", "garbage_overflow"]
DRAINAGE_WATERLOGGING_SUBCLASSES = {"blocked_drain", "waterlogging", "drainage_waterlogging"}
GARBAGE_OVERFLOW_SUBCLASSES = {"litter_pile", "overflow", "garbage_overflow", "bin_full", "bin_partial", "garbage"}


def is_clean_class(label: str) -> bool:
    """Returns True if label is the public `bin_empty` or any granular clean sub-class."""
    return label in CLEAN_SUBCLASSES


def normalize_public_class(label: str) -> str:
    """Maps granular training targets and legacy labels into the 3 public categories."""
    if not label:
        return "bin_empty"
    if is_clean_class(label):
        return "bin_empty"
    if label in DRAINAGE_WATERLOGGING_SUBCLASSES:
        return "drainage_waterlogging"
    if label in GARBAGE_OVERFLOW_SUBCLASSES:
        return "garbage_overflow"
    return "garbage_overflow"


# Respective dataset directory -> default class mapping
DATASET_FOLDER_CLASS = {
    "garbage": "litter_pile",
    "overflow": "overflow",
    "waterlogging": "waterlogging",
    "drainage_problem": "blocked_drain",
    "clean_areas": "clean_street",
}

# Ground truth annotations organized by respective dataset directory (110 verified unique samples)
TRAINING_LABELS = {
    # 1. Garbage Dataset (Solid Waste, Litter & Bin Overflow)
    "garbage/garbage-2729608_1280.jpg": "overflow",
    "garbage/image4_233cbd8a59.jpg": "overflow",
    "garbage/images (23).jpeg": "overflow",
    "garbage/WhatsApp Image 2026-11-23 at 00.15.33.jpeg": "overflow",
    "garbage/hostel_bin_overflow_litter.jpeg": "overflow",
    "garbage/images (3).jpeg": "litter_pile",
    "garbage/images (14).jpeg": "litter_pile",
    "garbage/images (20).jpeg": "litter_pile",
    "garbage/images (22).jpeg": "litter_pile",
    "garbage/images (24).jpeg": "litter_pile",
    "garbage/images (26).jpeg": "litter_pile",
    "garbage/images (27).jpeg": "litter_pile",
    "garbage/images (29).jpeg": "litter_pile",
    "garbage/images (31).jpeg": "litter_pile",
    "garbage/images (32).jpeg": "litter_pile",
    "garbage/images (34).jpeg": "litter_pile",
    "garbage/gettyimages-1497035393-612x612.jpg": "litter_pile",
    "garbage/urban-sanitation-in-india-past-present-and-future_1.jpg": "litter_pile",
    "garbage/WhatsApp Image 2026-10-15 at 14.13.56.jpeg": "litter_pile",
    "garbage/WhatsApp Image 2026-10-15 at 14.15.03.jpeg": "litter_pile",
    "garbage/images (1) 2.jpeg": "litter_pile",

    # 2. Waterlogging Dataset (Flooded Streets, Alleys & Standing Water)
    "waterlogging/1560047-dra.webp": "waterlogging",
    "waterlogging/images (1).jpeg": "waterlogging",
    "waterlogging/images (2).jpeg": "waterlogging",
    "waterlogging/images (3).jpeg": "waterlogging",
    "waterlogging/images (4).jpeg": "waterlogging",
    "waterlogging/images (5).jpeg": "waterlogging",
    "waterlogging/images (6).jpeg": "waterlogging",
    "waterlogging/images (7).jpeg": "waterlogging",
    "waterlogging/images (8).jpeg": "waterlogging",
    "waterlogging/images (9).jpeg": "waterlogging",
    "waterlogging/images (10).jpeg": "waterlogging",
    "waterlogging/images (11).jpeg": "waterlogging",
    "waterlogging/images (12).jpeg": "waterlogging",
    "waterlogging/images (13).jpeg": "waterlogging",
    "waterlogging/images (14).jpeg": "waterlogging",
    "waterlogging/images (15).jpeg": "waterlogging",
    "waterlogging/images (16).jpeg": "waterlogging",
    "waterlogging/images (17).jpeg": "waterlogging",
    "waterlogging/images (18).jpeg": "waterlogging",
    "waterlogging/images (19).jpeg": "waterlogging",
    "waterlogging/images (20).jpeg": "waterlogging",
    "waterlogging/images (21).jpeg": "waterlogging",
    "waterlogging/images (22).jpeg": "waterlogging",
    "waterlogging/images (23).jpeg": "waterlogging",
    "waterlogging/images (24).jpeg": "waterlogging",
    "waterlogging/images (25).jpeg": "waterlogging",
    "waterlogging/images (26).jpeg": "waterlogging",
    "waterlogging/images (27).jpeg": "waterlogging",
    "waterlogging/images (28).jpeg": "waterlogging",
    "waterlogging/images (29).jpeg": "waterlogging",
    "waterlogging/images (30).jpeg": "waterlogging",
    "waterlogging/images (31).jpeg": "waterlogging",
    "waterlogging/images (32).jpeg": "waterlogging",
    "waterlogging/images (33).jpeg": "waterlogging",
    "waterlogging/images (34).jpeg": "waterlogging",
    "waterlogging/images (25) 2.jpeg": "waterlogging",
    "waterlogging/images (40).jpeg": "waterlogging",
    "waterlogging/images (9) 2.jpeg": "waterlogging",
    "waterlogging/images 2.jpeg": "waterlogging",
    "waterlogging/images.jpeg": "waterlogging",
    "waterlogging/muddy-floodwater-rushing-into-street-260nw-2843987999.webp": "waterlogging",
    "waterlogging/muddy_field_waterlogging.jpeg": "waterlogging",

    # 3. Drainage Problem Dataset (Blocked Storm Grates, Choked Canals & Clogged Drains)
    "drainage_problem/download.jpeg": "blocked_drain",
    "drainage_problem/images (13).jpeg": "blocked_drain",
    "drainage_problem/ditch_clogged_drain.jpg": "blocked_drain",
    "drainage_problem/river_ghat_canal_waste.jpg": "blocked_drain",
    "drainage_problem/culvert_grate_drain_blocked.jpg": "blocked_drain",
    "drainage_problem/images (12).jpeg": "blocked_drain",
    "drainage_problem/iStock-1312738739-1080x675.jpg": "blocked_drain",
    "drainage_problem/images (33).jpeg": "blocked_drain",
    "drainage_problem/market_drain_clogged_16.jpeg": "blocked_drain",
    "drainage_problem/drain_pit_garbage_17.jpeg": "blocked_drain",

    # 4. Clean Areas / Parts Dataset (Corridors, Washrooms, Lawns, Roads -> clean_street)
    "clean_areas/Hostel_Dormitory.jpg": "clean_street",
    "clean_areas/supermarket_store_aisle_clean.jpg": "clean_street",
    "clean_areas/clean_highway_autumn_road.jpg": "clean_street",
    "clean_areas/civil_pipe_construction_clean.jpg": "clean_street",
    "clean_areas/images (2).jpeg": "clean_street",
    "clean_areas/images (4).jpeg": "clean_street",
    "clean_areas/images (5).jpeg": "clean_street",
    "clean_areas/images (6).jpeg": "clean_street",
    "clean_areas/images (7).jpeg": "clean_street",
    "clean_areas/images (8).jpeg": "clean_street",
    "clean_areas/images (21).jpeg": "clean_street",
    "clean_areas/images (28).jpeg": "clean_street",
    "clean_areas/images (30).jpeg": "clean_street",
    "clean_areas/images (35).jpeg": "clean_street",
    "clean_areas/images (36).jpeg": "clean_street",
    "clean_areas/images (37).jpeg": "clean_street",
    "clean_areas/images (38).jpeg": "clean_street",
    "clean_areas/unnamed.jpg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.50.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.51.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.52.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.54.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.55.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.58.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.23.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.50.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.50 (1).jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.51.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.52.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.53.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.54.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.55.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.57.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.58.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.59.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.15.02.jpeg": "clean_street",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.15.04.jpeg": "clean_street"
}

_resnet_full = None
_resnet_weights = None
_resnet_transform = None
_resnet_pool5 = None


def _get_feature_extractor():
    global _resnet_full, _resnet_weights, _resnet_transform, _resnet_pool5
    if _resnet_full is None:
        try:
            _resnet_weights = models.ResNet50_Weights.DEFAULT
            _resnet_full = models.resnet50(weights=_resnet_weights).eval()
            _resnet_transform = _resnet_weights.transforms()

            # Extractor module without final linear classifier (produces 2048-dim embedding)
            _resnet_pool5 = torch.nn.Sequential(*list(_resnet_full.children())[:-1]).eval()
        except Exception as e:
            print(f"[MLClassifier] ResNet load warning: {e}")
    return _resnet_full, _resnet_weights, _resnet_transform, _resnet_pool5


_TARGET_SEMANTIC_CATS = [
    'ashcan', 'plastic_bag', 'garbage_truck', 'dam', 'submarine',
    'lumbermill', 'toilet_seat', 'grate', 'patio', 'park_bench',
    'palace', 'mosque', 'library', 'breakwater', 'sandbar', 'valley',
    'grocery_store', 'confectionery', 'bookshop', 'cliff',
    'water_bottle', 'worm_fence'
]
_SEMANTIC_INDEX_GROUPS = None


def _get_semantic_index_groups(categories: list) -> list:
    global _SEMANTIC_INDEX_GROUPS
    if _SEMANTIC_INDEX_GROUPS is None:
        norm_cats = [c.lower().replace(' ', '_') for c in categories]
        _SEMANTIC_INDEX_GROUPS = [
            [c_idx for c_idx, c_name in enumerate(norm_cats) if t_cat in c_name]
            for t_cat in _TARGET_SEMANTIC_CATS
        ]
    return _SEMANTIC_INDEX_GROUPS


def _compute_semantic_scores_batch(probs_np: np.ndarray, categories: list) -> np.ndarray:
    """Computes (B, 22) max class-probability activations from (B, 1000) ImageNet softmax probs."""
    groups = _get_semantic_index_groups(categories)
    out = np.zeros((probs_np.shape[0], len(_TARGET_SEMANTIC_CATS)), dtype=np.float32)
    for idx, col_indices in enumerate(groups):
        if col_indices:
            out[:, idx] = probs_np[:, col_indices].max(axis=1)
    return out


def _extract_cv_domain_features(pil_img: Image.Image) -> np.ndarray:
    """
    Extracts the 29 domain CV features from a PIL image:
    - 18 color, waterlogging & chromatic distribution statistics (RGB + HSV + puddle reflection)
    - 8 texture, edge density and spatial clutter patch metrics
    - 3 geometric grate & line structure metrics
    """
    img_w, img_h = pil_img.size
    arr = np.array(pil_img, dtype=np.float32)

    # Color, Waterlogging & Chromatic Features
    bgr = cv2.cvtColor(arr.astype(np.uint8), cv2.COLOR_RGB2BGR)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)

    green_mask = cv2.inRange(hsv, np.array([35, 25, 25]), np.array([85, 255, 255]))
    green_ratio = np.count_nonzero(green_mask) / float(img_w * img_h)

    brown_mask = cv2.inRange(hsv, np.array([10, 60, 25]), np.array([32, 220, 180]))
    brown_ratio = np.count_nonzero(brown_mask) / float(img_w * img_h)

    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 40, 130)
    dark_water_mask = (hsv[:, :, 2] < 70) & (edges == 0)
    dark_water_ratio = np.count_nonzero(dark_water_mask) / float(img_w * img_h)

    half_h = max(1, img_h // 2)
    lower_hsv = hsv[half_h:, :, :]
    lower_edges = edges[half_h:, :]
    puddle_mask = (lower_hsv[:, :, 1] < 85) & (lower_hsv[:, :, 2] > 65) & (lower_edges == 0)
    puddle_ratio = np.count_nonzero(puddle_mask) / float(max(1, lower_hsv.shape[0] * lower_hsv.shape[1]))

    lower_arr = arr[half_h:, :, :]
    cool_water_ratio = float(np.mean(lower_arr[:, :, 2] > lower_arr[:, :, 0] + 6.0))

    r_mean, r_std = float(np.mean(arr[:, :, 0])), float(np.std(arr[:, :, 0]))
    g_mean, g_std = float(np.mean(arr[:, :, 1])), float(np.std(arr[:, :, 1]))
    b_mean, b_std = float(np.mean(arr[:, :, 2])), float(np.std(arr[:, :, 2]))

    h_mean, h_std = float(np.mean(hsv[:, :, 0])), float(np.std(hsv[:, :, 0]))
    s_mean, s_std = float(np.mean(hsv[:, :, 1])), float(np.std(hsv[:, :, 1]))
    v_mean, v_std = float(np.mean(hsv[:, :, 2])), float(np.std(hsv[:, :, 2]))

    upper_edge_d = np.count_nonzero(edges[:half_h, :]) / float(max(1, half_h * img_w))
    lower_edge_d = np.count_nonzero(lower_edges) / float(max(1, (img_h - half_h) * img_w))
    lower_upper_edge_ratio = lower_edge_d / max(0.01, upper_edge_d)

    color_feats = np.array([
        green_ratio, brown_ratio, dark_water_ratio,
        puddle_ratio, cool_water_ratio, min(3.0, lower_upper_edge_ratio) / 3.0,
        r_mean / 255.0, r_std / 128.0,
        g_mean / 255.0, g_std / 128.0,
        b_mean / 255.0, b_std / 128.0,
        h_mean / 180.0, h_std / 90.0,
        s_mean / 255.0, s_std / 128.0,
        v_mean / 255.0, v_std / 128.0
    ], dtype=np.float32)

    # Texture, Edge & Spatial Clutter Features
    edge_density = np.count_nonzero(edges) / float(img_w * img_h)
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    rows, cols = 4, 4
    patch_h, patch_w = max(1, img_h // rows), max(1, img_w // cols)
    patch_vars = []
    patch_cstds = []
    clutter_patches = 0

    for r in range(rows):
        for c in range(cols):
            p = arr[r*patch_h:(r+1)*patch_h, c*patch_w:(c+1)*patch_w]
            cstd = float(np.mean(np.std(p, axis=(0, 1))))
            patch_cstds.append(cstd)

            pgray = np.mean(p, axis=2)
            gy, gx = np.gradient(pgray)
            pgrad = np.sqrt(gx**2 + gy**2)
            pedens = float(np.mean(pgrad))
            pevar = float(np.var(pgrad))
            patch_vars.append(pevar)

            if pedens > 13.0 and pevar > 170.0 and cstd > 22.0:
                clutter_patches += 1

    texture_feats = np.array([
        edge_density,
        min(1.0, laplacian_var / 1000.0),
        clutter_patches / 16.0,
        float(np.mean(patch_vars)) / 400.0,
        float(np.max(patch_vars)) / 600.0,
        float(np.std(patch_vars)) / 200.0,
        float(np.mean(patch_cstds)) / 100.0,
        float(np.max(patch_cstds)) / 100.0
    ], dtype=np.float32)

    # Grate & Geometric Line Structures
    lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=25, minLineLength=15, maxLineGap=4)
    grate_lines = 0
    total_lines = len(lines) if lines is not None else 0

    if lines is not None and total_lines > 15:
        angles = [np.degrees(np.arctan2(l[0][3] - l[0][1], l[0][2] - l[0][0])) % 180 for l in lines]
        hist, _ = np.histogram(angles, bins=18, range=(0, 180))
        grate_lines = int(np.max(hist))

    geo_feats = np.array([
        min(1.0, total_lines / 500.0),
        min(1.0, grate_lines / 100.0),
        grate_lines / max(1, total_lines)
    ], dtype=np.float32)

    return np.concatenate([color_feats, texture_feats, geo_feats])


def extract_visual_features_from_pil(pil_img: Image.Image) -> np.ndarray:
    """
    Extracts a composite multi-modal feature vector from a PIL Image:
    - 2048-dim L2-normalized Deep ResNet-50 visual feature embedding
    - 22 semantic category probability activations
    - 29 chromatic, puddle, texture & geometric grate domain CV features
    """
    pil_img = pil_img.convert("RGB")
    model, weights, transform, pool5_extractor = _get_feature_extractor()
    deep_embedding = np.zeros(2048, dtype=np.float32)
    semantic_scores = np.zeros(len(_TARGET_SEMANTIC_CATS), dtype=np.float32)

    if model and transform and pool5_extractor:
        try:
            batch = transform(pil_img).unsqueeze(0)
            with torch.no_grad():
                emb_tensor = pool5_extractor(batch)
                emb = emb_tensor.squeeze().cpu().numpy().flatten()
                norm = np.linalg.norm(emb)
                deep_embedding = (emb / norm) if norm > 1e-8 else emb

                probs_np = model.fc(torch.flatten(emb_tensor, 1)).softmax(1).cpu().numpy()
                semantic_scores = _compute_semantic_scores_batch(probs_np, weights.meta['categories'])[0]
        except Exception as e:
            print(f"[MLClassifier] Deep feature extraction warning: {e}")

    cv_feats = _extract_cv_domain_features(pil_img)
    return np.concatenate([deep_embedding, semantic_scores, cv_feats])


def extract_visual_features(image_path: str) -> np.ndarray:
    """Extracts composite feature vector from an image file path."""
    pil_img = Image.open(image_path).convert("RGB")
    return extract_visual_features_from_pil(pil_img)


def extract_augmented_features(image_path: str) -> list:
    """Extracts original and horizontally-flipped feature vectors for training augmentation."""
    pil_img = Image.open(image_path).convert("RGB")
    orig_feats = extract_visual_features_from_pil(pil_img)
    flipped_img = ImageOps.mirror(pil_img)
    flip_feats = extract_visual_features_from_pil(flipped_img)
    return [orig_feats, flip_feats]


def extract_augmented_features_batch(samples: list, batch_size: int = 32):
    """
    Batched (MPS/CPU) extraction of original + horizontally-flipped 2099-dim feature matrices.
    Returns (X_orig, X_flip, labels, kept_samples) while staying mathematically identical to
    extract_visual_features_from_pil().
    """
    model, weights, transform, pool5_extractor = _get_feature_extractor()
    device = torch.device("mps") if hasattr(torch.backends, "mps") and torch.backends.mps.is_available() else torch.device("cpu")
    cats = weights.meta['categories'] if weights else []

    X_orig_list, X_flip_list, y_list, kept = [], [], [], []
    if model and pool5_extractor:
        model.to(device)
        pool5_extractor.to(device)

    def _prep_sample(item):
        rel_path, img_path, label = item
        try:
            pil_orig = Image.open(img_path).convert("RGB")
            pil_flip = ImageOps.mirror(pil_orig)
            cvo = _extract_cv_domain_features(pil_orig)
            cvf = _extract_cv_domain_features(pil_flip)
            to = transform(pil_orig) if transform else None
            tf = transform(pil_flip) if transform else None
            return (rel_path, img_path, label, cvo, cvf, to, tf)
        except Exception as e:
            print(f"  Error processing {rel_path}: {e}")
            return None

    try:
        total = len(samples)
        with ThreadPoolExecutor(max_workers=8) as pool:
            for start in range(0, total, batch_size):
                chunk = samples[start:start + batch_size]
                prepped = [r for r in pool.map(_prep_sample, chunk) if r is not None]
                if not prepped:
                    continue

                tensors_orig = [r[5] for r in prepped if r[5] is not None]
                tensors_flip = [r[6] for r in prepped if r[6] is not None]
                cv_orig = [r[3] for r in prepped]
                cv_flip = [r[4] for r in prepped]
                chunk_meta = [(r[0], r[1], r[2]) for r in prepped]

                n_valid = len(chunk_meta)
                deep_all = np.zeros((2 * n_valid, 2048), dtype=np.float32)
                sem_all = np.zeros((2 * n_valid, len(_TARGET_SEMANTIC_CATS)), dtype=np.float32)

                if model and pool5_extractor and tensors_orig:
                    batch_tensor = torch.stack(tensors_orig + tensors_flip).to(device)
                    with torch.no_grad():
                        emb_tensor = pool5_extractor(batch_tensor)
                        emb_np = emb_tensor.flatten(1).cpu().numpy().astype(np.float32)
                        norms = np.linalg.norm(emb_np, axis=1, keepdims=True)
                        deep_all = np.where(norms > 1e-8, emb_np / np.maximum(norms, 1e-8), emb_np)
                        probs_np = model.fc(torch.flatten(emb_tensor, 1)).softmax(1).cpu().numpy()
                        sem_all = _compute_semantic_scores_batch(probs_np, cats)

                for i, meta in enumerate(chunk_meta):
                    X_orig_list.append(np.concatenate([deep_all[i], sem_all[i], cv_orig[i]]))
                    X_flip_list.append(np.concatenate([deep_all[n_valid + i], sem_all[n_valid + i], cv_flip[i]]))
                    y_list.append(meta[2])
                    kept.append(meta)

                done = min(start + batch_size, total)
                if done % (batch_size * 10) == 0 or done == total:
                    print(f"  Processed {done}/{total} ({chunk_meta[-1][0][:34]}... -> {chunk_meta[-1][2]})")
    finally:
        if model and pool5_extractor and device.type != "cpu":
            model.to("cpu")
            pool5_extractor.to("cpu")

    return (
        np.array(X_orig_list, dtype=np.float32),
        np.array(X_flip_list, dtype=np.float32),
        np.array(y_list),
        kept,
    )


class WasteMLPipeline:
    """
    Supervised Machine Learning Pipeline for Campus Waste, Waterlogging, Drainage & Clean Areas.
    Uses L2-normalized ResNet-50 deep embeddings blended with lightly-weighted standardized CV features
    and calibrated L2-regularized Logistic Regression classifiers for high generalization across small classes.
    """

    def __init__(self, cv_weight: float = 0.10, issue_threshold: float = DEFAULT_ISSUE_THRESHOLD):
        self.cv_weight = cv_weight
        self.issue_threshold = float(issue_threshold)
        self.scaler = StandardScaler()
        self.is_waste_lr = LogisticRegression(C=10.0, class_weight='balanced', max_iter=2000, random_state=42)
        self.category_lr = LogisticRegression(C=15.0, class_weight='balanced', max_iter=2000, random_state=42)
        self.classes_ = ["blocked_drain", "clean_bin", "clean_drain", "clean_street", "litter_pile", "overflow", "waterlogging"]
        self.public_classes_ = ["bin_empty", "drainage_waterlogging", "garbage_overflow"]
        self.is_fitted = False
        self.trained_samples_count = 0
        self.cv_oof_accuracy = None

    def _build_feature_matrix(self, X_deep: np.ndarray, X_cv: np.ndarray, fit_scaler: bool = False) -> np.ndarray:
        deep_norm = normalize(X_deep, norm="l2")
        if fit_scaler:
            cv_scaled = self.scaler.fit_transform(X_cv)
        else:
            cv_scaled = self.scaler.transform(X_cv)
        cv_norm = normalize(cv_scaled, norm="l2") * self.cv_weight
        return normalize(np.hstack([deep_norm, cv_norm]), norm="l2")

    def fit(self, X_deep: np.ndarray, X_cv: np.ndarray, y: list):
        """
        Fits the pipeline on extracted features:
        - X_deep: (N, 2048) ResNet feature vectors
        - X_cv: (N, D_cv) Statistical CV, waterlogging & semantic score features
        - y: (N,) target category labels
        """
        X_joint = self._build_feature_matrix(X_deep, X_cv, fit_scaler=True)

        # 1. Binary target: 0 for any clean class (`bin_empty`, `clean_bin`, `clean_drain`, `clean_street`), 1 for civic issue
        y_binary = np.array([0 if is_clean_class(label) else 1 for label in y])
        self.is_waste_lr.fit(X_joint, y_binary)

        # 2. Multi-class target across granular clean & issue classes
        self.category_lr.fit(X_joint, y)
        self.classes_ = list(self.category_lr.classes_)
        self.public_classes_ = sorted({normalize_public_class(c) for c in self.classes_})
        self.is_fitted = True

        # Evaluate train accuracy against the 3 public categories
        correct = 0
        for vec, true_lbl in zip(np.hstack([X_deep, X_cv]), y):
            if self.predict(vec)["primaryClass"] == normalize_public_class(true_lbl):
                correct += 1
        train_acc = correct / max(1, len(y))
        print(f"[MLPipeline] 3-Class Training Accuracy: {train_acc * 100:.2f}%")
        return train_acc

    def predict(self, feature_vector: np.ndarray, threshold_override: float = None) -> dict:
        """
        Performs inference on a single 2099-dimensional feature vector.
        Uses `self.issue_threshold` (or `threshold_override`) on `combined_issue`
        to calibrate Clean False-Alarm FPR vs. Issue Recall.
        """
        if not self.is_fitted:
            raise RuntimeError("Pipeline has not been trained yet.")

        threshold = float(threshold_override if threshold_override is not None else getattr(self, "issue_threshold", DEFAULT_ISSUE_THRESHOLD))

        deep_feat = feature_vector[:2048].reshape(1, -1)
        cv_feat = feature_vector[2048:].reshape(1, -1)
        X_joint = self._build_feature_matrix(deep_feat, cv_feat, fit_scaler=False)

        # Binary prediction (is issue detected)
        lr_bin = self.is_waste_lr.predict_proba(X_joint)[0]
        p_clean_binary = float(lr_bin[0])
        p_waste_binary = float(lr_bin[1]) if len(lr_bin) > 1 else 1.0 - p_clean_binary

        # Multi-class probability distribution
        lr_probs = self.category_lr.predict_proba(X_joint)[0]
        cat_classes = list(self.category_lr.classes_)
        prob_dict = {str(cls_name): float(lr_probs[i]) for i, cls_name in enumerate(cat_classes)}

        clean_classes = [c for c in cat_classes if is_clean_class(c)]
        issue_classes = [c for c in cat_classes if not is_clean_class(c)]
        p_cat_issue = sum(prob_dict.get(c, 0.0) for c in issue_classes)
        p_cat_clean = sum(prob_dict.get(c, 0.0) for c in clean_classes)

        # Collapse 7 granular sub-classes into the 3 public categories
        p_drain_water = prob_dict.get("blocked_drain", 0.0) + prob_dict.get("waterlogging", 0.0)
        p_garbage_ov = prob_dict.get("litter_pile", 0.0) + prob_dict.get("overflow", 0.0)

        combined_clean = 0.75 * p_cat_clean + 0.25 * p_clean_binary
        combined_issue = 0.75 * p_cat_issue + 0.25 * p_waste_binary

        if p_cat_clean >= max(p_drain_water, p_garbage_ov) or combined_issue < threshold:
            is_issue = False
            predicted_sub = max(clean_classes, key=lambda c: prob_dict.get(c, 0.0)) if clean_classes else "bin_empty"
            predicted_cat = "bin_empty"
            class_label = "Clean"
            confidence = max(p_cat_clean, combined_clean)
        elif p_drain_water >= p_garbage_ov:
            is_issue = True
            predicted_cat = "drainage_waterlogging"
            predicted_sub = (
                "blocked_drain"
                if prob_dict.get("blocked_drain", 0.0) >= prob_dict.get("waterlogging", 0.0)
                else "waterlogging"
            )
            class_label = "Drainage / Waterlogging"
            confidence = max(p_drain_water, combined_issue)
        else:
            is_issue = True
            predicted_cat = "garbage_overflow"
            predicted_sub = (
                "overflow"
                if prob_dict.get("overflow", 0.0) >= prob_dict.get("litter_pile", 0.0)
                else "litter_pile"
            )
            class_label = "Garbage / Overflow Bin"
            confidence = max(p_garbage_ov, combined_issue)

        public_probs = {
            "bin_empty": round(float(p_cat_clean), 3),
            "drainage_waterlogging": round(float(p_drain_water), 3),
            "garbage_overflow": round(float(p_garbage_ov), 3),
        }

        return {
            "isGarbageDetected": is_issue,
            "primaryClass": predicted_cat,
            "subClass": predicted_sub,
            "classLabel": class_label,
            "confidence": round(confidence, 2),
            "combinedIssueScore": round(float(combined_issue), 4),
            "thresholdUsed": round(threshold, 2),
            "probabilities": public_probs,
            "subClassProbabilities": {k: round(float(v), 3) for k, v in prob_dict.items()},
        }

    def save(self, file_path: str = PIPELINE_PATH):
        os.makedirs(os.path.dirname(file_path), exist_ok=True)
        joblib.dump(self, file_path)
        print(f"[MLPipeline] Saved trained model to {file_path}")

    @classmethod
    def load(cls, file_path: str = PIPELINE_PATH):
        if os.path.exists(file_path):
            if "ml_classifier" not in sys.modules:
                sys.modules["ml_classifier"] = sys.modules[__name__]
            pipeline = joblib.load(file_path)
            print(f"[MLPipeline] Loaded model from {file_path}")
            return pipeline
        return None
