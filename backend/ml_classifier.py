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

from sklearn.preprocessing import StandardScaler
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score

MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
PIPELINE_PATH = os.path.join(MODEL_DIR, "waste_ml_pipeline.joblib")

# Respective dataset directory -> default class mapping
DATASET_FOLDER_CLASS = {
    "garbage": "litter_pile",
    "waterlogging": "waterlogging",
    "drainage_problem": "blocked_drain",
    "clean_areas": "bin_empty",
}

# Ground truth annotations organized by respective dataset directory (73 verified unique samples)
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
    "waterlogging/images (9).jpeg": "waterlogging",
    "waterlogging/images (25).jpeg": "waterlogging",
    "waterlogging/1560047-dra.webp": "waterlogging",
    "waterlogging/images.jpeg": "waterlogging",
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

    # 4. Clean Areas / Parts Dataset (Corridors, Washrooms, Lawns, Roads & Sanitary Bins)
    "clean_areas/Hostel_Dormitory.jpg": "bin_empty",
    "clean_areas/supermarket_store_aisle_clean.jpg": "bin_empty",
    "clean_areas/clean_highway_autumn_road.jpg": "bin_empty",
    "clean_areas/civil_pipe_construction_clean.jpg": "bin_empty",
    "clean_areas/images (2).jpeg": "bin_empty",
    "clean_areas/images (4).jpeg": "bin_empty",
    "clean_areas/images (5).jpeg": "bin_empty",
    "clean_areas/images (6).jpeg": "bin_empty",
    "clean_areas/images (7).jpeg": "bin_empty",
    "clean_areas/images (8).jpeg": "bin_empty",
    "clean_areas/images (21).jpeg": "bin_empty",
    "clean_areas/images (28).jpeg": "bin_empty",
    "clean_areas/images (30).jpeg": "bin_empty",
    "clean_areas/images (35).jpeg": "bin_empty",
    "clean_areas/images (36).jpeg": "bin_empty",
    "clean_areas/images (37).jpeg": "bin_empty",
    "clean_areas/images (38).jpeg": "bin_empty",
    "clean_areas/unnamed.jpg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.50.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.51.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.52.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.54.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.55.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.13.58.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.23.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.50.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.50 (1).jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.51.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.52.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.53.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.54.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.55.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.57.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.58.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.14.59.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.15.02.jpeg": "bin_empty",
    "clean_areas/WhatsApp Image 2026-10-15 at 14.15.04.jpeg": "bin_empty"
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


def extract_visual_features_from_pil(pil_img: Image.Image) -> np.ndarray:
    """
    Extracts a composite multi-modal feature vector from a PIL Image:
    - 2048-dim L2-normalized Deep ResNet-50 visual feature embedding
    - 22 semantic category probability activations
    - 18 color, waterlogging & chromatic distribution statistics (RGB + HSV + puddle reflection)
    - 8 texture, edge density and spatial clutter patch metrics
    - 3 geometric grate & line structure metrics
    """
    pil_img = pil_img.convert("RGB")
    img_w, img_h = pil_img.size
    arr = np.array(pil_img, dtype=np.float32)

    # 2. Deep Features (ResNet-50)
    model, weights, transform, pool5_extractor = _get_feature_extractor()
    deep_embedding = np.zeros(2048, dtype=np.float32)
    semantic_scores = np.zeros(22, dtype=np.float32)

    if model and transform and pool5_extractor:
        try:
            batch = transform(pil_img).unsqueeze(0)
            with torch.no_grad():
                # 2048-d pool5 vector (L2-normalized for stable linear/PCA margins)
                emb = pool5_extractor(batch).squeeze().cpu().numpy().flatten()
                norm = np.linalg.norm(emb)
                deep_embedding = (emb / norm) if norm > 1e-8 else emb

                # Probabilities
                preds = model(batch).squeeze(0).softmax(0)
                cats = weights.meta['categories']

                # Target class activations
                target_cats = [
                    'ashcan', 'plastic_bag', 'garbage_truck', 'dam', 'submarine',
                    'lumbermill', 'toilet_seat', 'grate', 'patio', 'park_bench',
                    'palace', 'mosque', 'library', 'breakwater', 'sandbar', 'valley',
                    'grocery_store', 'confectionery', 'bookshop', 'cliff',
                    'water_bottle', 'worm_fence'
                ]
                for idx, t_cat in enumerate(target_cats):
                    for c_idx, c_name in enumerate(cats):
                        if t_cat in c_name.lower().replace(' ', '_'):
                            semantic_scores[idx] = max(semantic_scores[idx], float(preds[c_idx].item()))
        except Exception as e:
            print(f"[MLClassifier] Deep feature extraction warning: {e}")

    # 3. Color, Waterlogging & Chromatic Features
    bgr = cv2.cvtColor(arr.astype(np.uint8), cv2.COLOR_RGB2BGR)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)

    # Green vegetation ratio (lawn / quad)
    green_mask = cv2.inRange(hsv, np.array([35, 25, 25]), np.array([85, 255, 255]))
    green_ratio = np.count_nonzero(green_mask) / float(img_w * img_h)

    # Brown / amber foliage ratio
    brown_mask = cv2.inRange(hsv, np.array([10, 60, 25]), np.array([32, 220, 180]))
    brown_ratio = np.count_nonzero(brown_mask) / float(img_w * img_h)

    # Dark water / sludge mask
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 40, 130)
    dark_water_mask = (hsv[:, :, 2] < 70) & (edges == 0)
    dark_water_ratio = np.count_nonzero(dark_water_mask) / float(img_w * img_h)

    # Standing water / puddle specular reflection in lower half of image
    half_h = max(1, img_h // 2)
    lower_hsv = hsv[half_h:, :, :]
    lower_edges = edges[half_h:, :]
    # Standing water reflects sky/ambient light with low saturation & smooth texture or cool/muddy sheen
    puddle_mask = (lower_hsv[:, :, 1] < 85) & (lower_hsv[:, :, 2] > 65) & (lower_edges == 0)
    puddle_ratio = np.count_nonzero(puddle_mask) / float(max(1, lower_hsv.shape[0] * lower_hsv.shape[1]))

    # Cool blue/slate water tint in lower half (B > R)
    lower_arr = arr[half_h:, :, :]
    cool_water_ratio = float(np.mean(lower_arr[:, :, 2] > lower_arr[:, :, 0] + 6.0))

    # Channel stats (RGB & HSV means + stds)
    r_mean, r_std = float(np.mean(arr[:, :, 0])), float(np.std(arr[:, :, 0]))
    g_mean, g_std = float(np.mean(arr[:, :, 1])), float(np.std(arr[:, :, 1]))
    b_mean, b_std = float(np.mean(arr[:, :, 2])), float(np.std(arr[:, :, 2]))

    h_mean, h_std = float(np.mean(hsv[:, :, 0])), float(np.std(hsv[:, :, 0]))
    s_mean, s_std = float(np.mean(hsv[:, :, 1])), float(np.std(hsv[:, :, 1]))
    v_mean, v_std = float(np.mean(hsv[:, :, 2])), float(np.std(hsv[:, :, 2]))

    # Lower vs upper edge density ratio (flooded ground tends to smooth out bottom-half road texture)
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

    # 4. Texture, Edge & Spatial Clutter Features
    edge_density = np.count_nonzero(edges) / float(img_w * img_h)
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    # Spatial Clutter analysis (4x4 patch grid)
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

    # 5. Grate & Geometric Line Structures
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

    # Combine into unified feature representation
    feature_vector = np.concatenate([
        deep_embedding,
        semantic_scores,
        color_feats,
        texture_feats,
        geo_feats
    ])

    return feature_vector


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


class WasteMLPipeline:
    """
    Supervised Machine Learning Pipeline for Campus Waste, Waterlogging, Drainage & Clean Areas.
    Extracts L2-normalized ResNet-50 embeddings & morphological features, applies PCA compression,
    and blends calibrated Logistic Regression + Random Forest + Gradient Boosting classifiers.
    """

    def __init__(self, n_pca: int = 36):
        self.n_pca = n_pca
        self.pca = PCA(n_components=n_pca, random_state=42)
        self.scaler = StandardScaler()
        self.is_waste_lr = LogisticRegression(C=0.8, class_weight='balanced', max_iter=1000, random_state=42)
        self.is_waste_classifier = RandomForestClassifier(n_estimators=200, max_depth=8, class_weight='balanced', random_state=42)
        self.category_lr = LogisticRegression(C=1.0, class_weight='balanced', max_iter=1000, random_state=42)
        self.category_rf = RandomForestClassifier(n_estimators=200, max_depth=8, class_weight='balanced', random_state=42)
        self.category_gb = GradientBoostingClassifier(n_estimators=80, max_depth=3, learning_rate=0.08, random_state=42)
        self.classes_ = ["bin_empty", "blocked_drain", "litter_pile", "overflow", "waterlogging"]
        self.is_fitted = False

    def fit(self, X_deep: np.ndarray, X_cv: np.ndarray, y: list):
        """
        Fits the pipeline on extracted features:
        - X_deep: (N, 2048) ResNet feature vectors
        - X_cv: (N, D_cv) Statistical CV, waterlogging & semantic score features
        - y: (N,) target category labels
        """
        n_samples = X_deep.shape[0]
        eff_pca = min(self.n_pca, max(2, n_samples - 2), X_deep.shape[1])
        self.pca = PCA(n_components=eff_pca, random_state=42)

        # PCA on L2-normalized deep embedding
        X_pca = self.pca.fit_transform(X_deep)

        # Concatenate PCA features with hand-crafted CV features
        X_combined = np.hstack([X_pca, X_cv])
        X_scaled = self.scaler.fit_transform(X_combined)

        # 1. Binary target: 0 for clean (bin_empty), 1 for civic issue (garbage/waterlogging/drain)
        y_binary = np.array([0 if label == "bin_empty" else 1 for label in y])
        self.is_waste_lr.fit(X_scaled, y_binary)
        self.is_waste_classifier.fit(X_scaled, y_binary)

        # 2. Multi-class ensemble targets
        self.category_lr.fit(X_scaled, y)
        self.category_rf.fit(X_scaled, y)
        self.category_gb.fit(X_scaled, y)
        self.classes_ = list(self.category_lr.classes_)
        self.is_fitted = True

        # Evaluate blended train accuracy
        correct = 0
        for vec, true_lbl in zip(np.hstack([X_deep, X_cv]), y):
            if self.predict(vec)["primaryClass"] == true_lbl:
                correct += 1
        train_acc = correct / max(1, len(y))
        print(f"[MLPipeline] Blended Ensemble Training Accuracy: {train_acc * 100:.2f}%")
        return train_acc

    def predict(self, feature_vector: np.ndarray) -> dict:
        """
        Performs inference on a single 2099-dimensional feature vector.
        """
        if not self.is_fitted:
            raise RuntimeError("Pipeline has not been trained yet.")

        deep_feat = feature_vector[:2048].reshape(1, -1)
        cv_feat = feature_vector[2048:].reshape(1, -1)

        # Transform
        deep_pca = self.pca.transform(deep_feat)
        combined = np.hstack([deep_pca, cv_feat])
        scaled = self.scaler.transform(combined)

        # Binary prediction (is issue detected)
        rf_bin = self.is_waste_classifier.predict_proba(scaled)[0]
        if hasattr(self, "is_waste_lr"):
            lr_bin = self.is_waste_lr.predict_proba(scaled)[0]
            p_clean_binary = 0.55 * float(lr_bin[0]) + 0.45 * float(rf_bin[0])
            p_waste_binary = 1.0 - p_clean_binary
        else:
            p_clean_binary = float(rf_bin[0])
            p_waste_binary = float(rf_bin[1]) if len(rf_bin) > 1 else 1.0 - p_clean_binary

        # Multi-class probability blend (50% LogisticRegression + 25% RandomForest + 25% GradientBoosting)
        lr_probs = self.category_lr.predict_proba(scaled)[0]
        rf_probs = self.category_rf.predict_proba(scaled)[0]
        gb_probs = self.category_gb.predict_proba(scaled)[0]

        cat_classes = list(self.category_lr.classes_)
        prob_dict = {}
        for i, cls_name in enumerate(cat_classes):
            p_blend = 0.50 * float(lr_probs[i]) + 0.25 * float(rf_probs[i]) + 0.25 * float(gb_probs[i])
            prob_dict[str(cls_name)] = p_blend

        issue_classes = [c for c in cat_classes if c != "bin_empty"]
        p_cat_issue = sum(prob_dict.get(c, 0.0) for c in issue_classes)
        p_cat_clean = prob_dict.get("bin_empty", 0.0)

        combined_clean = 0.65 * p_cat_clean + 0.35 * p_clean_binary
        combined_issue = 0.65 * p_cat_issue + 0.35 * p_waste_binary

        if p_cat_clean >= 0.50 or combined_clean >= combined_issue:
            is_issue = False
            predicted_cat = "bin_empty"
            confidence = max(p_cat_clean, combined_clean)
        else:
            is_issue = True
            best_issue_cat = max(issue_classes, key=lambda c: prob_dict.get(c, 0.0))
            predicted_cat = best_issue_cat
            confidence = max(prob_dict.get(best_issue_cat, 0.5), combined_issue)

        if predicted_cat == "bin_empty":
            is_issue = False
            class_label = "Sanitary Clean Environment / Dustbin"
        elif predicted_cat == "waterlogging":
            is_issue = True
            class_label = "Campus Waterlogging / Standing Water"
        elif predicted_cat == "blocked_drain":
            is_issue = True
            class_label = "Blocked Storm Drain / Drainage Problem"
        elif predicted_cat == "overflow":
            is_issue = True
            class_label = "Bin Overflow / Uncontained Waste"
        else:
            is_issue = True
            class_label = "Municipal Litter Pile / Solid Waste"

        return {
            "isGarbageDetected": is_issue,
            "primaryClass": predicted_cat,
            "classLabel": class_label,
            "confidence": round(confidence, 2),
            "probabilities": {k: round(float(v), 3) for k, v in prob_dict.items()}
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
