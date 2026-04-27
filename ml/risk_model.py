"""
NutriNudge — ML Risk Model (v2).

Uses two sklearn models:
1. GradientBoostingClassifier  → predict risk class (low/medium/high)
2. IsolationForest             → detect anomalous eating decisions

Model starts with synthetic Indian eating priors, then adapts
to each user's visit history via periodic retraining.

Per-user models are stored as pickle files in /tmp/nn_models/.
"""

import os
import pickle
import random
import numpy as np
from pathlib import Path

try:
    from sklearn.ensemble import GradientBoostingClassifier, IsolationForest
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False

MODEL_DIR = Path("/tmp/nn_models")
MODEL_DIR.mkdir(exist_ok=True)

N_FEATURES = 40
RISK_LABELS = ["low", "medium", "high"]
RISK_TO_INT = {"low": 0, "medium": 1, "high": 2}
INT_TO_RISK = {0: "low", 1: "medium", 2: "high"}


# ── Synthetic prior data (Indian eating patterns) ────────────────────────────

def _generate_synthetic_priors(n: int = 300) -> tuple[list, list]:
    """
    Generate synthetic (features, label) pairs encoding:
    - Street food + afternoon + diabetic → high risk
    - South Indian + morning + any → low risk
    - Fast food + evening + any → high risk
    - Cafe + morning → low risk
    etc.
    """
    rng = random.Random(42)
    X, y = [], []

    for _ in range(n):
        feat = [rng.random() * 0.1 for _ in range(N_FEATURES)]  # noise baseline

        # Time bucket: indices 0-5
        tb = rng.randint(0, 5)
        feat[tb] = 1.0

        # Day: indices 6-12
        dow = rng.randint(0, 6)
        feat[6 + dow] = 1.0

        # Outlet type: indices 13-20
        ot = rng.randint(0, 7)
        feat[13 + ot] = 1.0

        # Menu type: indices 21-32
        mt = rng.randint(0, 11)
        feat[21 + mt] = 1.0

        # dist, cal, weather, freq, consec, hours_since, severity → indices 33-39
        feat[33] = rng.random()       # dist
        feat[34] = rng.random()       # cal
        feat[35] = rng.random()       # weather
        feat[36] = rng.random() * 0.5 # freq
        feat[37] = rng.random() * 0.3 # consecutive
        feat[38] = rng.random()       # hours_since
        feat[39] = rng.choice([0.0, 0.67, 1.0])  # severity

        # Determine label from rules
        is_fast_food = (ot == 0) or (mt in [0, 2, 4, 6])  # fast/chaat/fried/pizza
        is_healthy_menu = (mt in [8, 1])  # healthy or juice_bar
        is_high_severity = feat[39] >= 0.67
        is_afternoon = (tb == 3)
        is_evening = (tb == 4)
        is_close = feat[33] < 0.3
        is_high_cal = feat[34] > 0.5

        score = 0
        if is_fast_food:
            score += 2
        if is_healthy_menu:
            score -= 2
        if is_high_severity:
            score += 1
        if is_afternoon or is_evening:
            score += 1
        if is_close:
            score += 1
        if is_high_cal:
            score += 1
        if feat[36] > 0.4:  # frequent visitor
            score += 1

        if score >= 4:
            label = 2  # high
        elif score >= 2:
            label = 1  # medium
        else:
            label = 0  # low

        X.append(feat)
        y.append(label)

    return X, y


# ── Model persistence ────────────────────────────────────────────────────────

def _model_path(profile_id: str) -> Path:
    safe = profile_id.replace("-", "_")[:32]
    return MODEL_DIR / f"{safe}_model.pkl"


def _load_models(profile_id: str) -> tuple:
    path = _model_path(profile_id)
    if path.exists():
        try:
            with open(path, "rb") as f:
                return pickle.load(f)
        except Exception:
            pass
    return None, None


def _save_models(profile_id: str, clf, iso) -> None:
    with open(_model_path(profile_id), "wb") as f:
        pickle.dump((clf, iso), f)


def _build_default_models() -> tuple:
    X_syn, y_syn = _generate_synthetic_priors(300)
    X_arr = np.array(X_syn)
    y_arr = np.array(y_syn)

    clf = GradientBoostingClassifier(
        n_estimators=80, max_depth=4, learning_rate=0.1, random_state=42
    )
    clf.fit(X_arr, y_arr)

    iso = IsolationForest(
        n_estimators=100, contamination=0.15, random_state=42
    )
    iso.fit(X_arr)

    return clf, iso


# ── Public API ───────────────────────────────────────────────────────────────

def predict_risk(profile_id: str, feature_vector: list[float]) -> dict:
    """
    Returns:
        risk_level: 'low' | 'medium' | 'high'
        risk_score: 0.0 - 1.0
        is_anomaly: bool  (IsolationForest flag)
        confidence: 0.0 - 1.0
    """
    if not SKLEARN_AVAILABLE:
        # Fallback: rule-based score from feature 39 (severity) and 13 (fast_food)
        severity = feature_vector[39] if len(feature_vector) > 39 else 0.5
        fast_food = feature_vector[13] if len(feature_vector) > 13 else 0.0
        score = 0.4 * severity + 0.4 * fast_food + 0.2 * feature_vector[35]
        level = "high" if score > 0.6 else "medium" if score > 0.3 else "low"
        return {"risk_level": level, "risk_score": round(score, 3), "is_anomaly": False, "confidence": 0.6}

    clf, iso = _load_models(profile_id)
    if clf is None:
        clf, iso = _build_default_models()
        _save_models(profile_id, clf, iso)

    X = np.array([feature_vector])
    proba = clf.predict_proba(X)[0]  # [p_low, p_med, p_high]
    pred_class = int(np.argmax(proba))
    confidence = float(proba[pred_class])
    risk_score = float(proba[1] * 0.5 + proba[2] * 1.0)  # weighted sum

    iso_pred = iso.predict(X)[0]  # 1 = normal, -1 = anomaly
    is_anomaly = iso_pred == -1

    return {
        "risk_level": INT_TO_RISK[pred_class],
        "risk_score": round(risk_score, 3),
        "is_anomaly": is_anomaly,
        "confidence": round(confidence, 3),
    }


def retrain_with_feedback(
    profile_id: str,
    feature_vectors: list[list[float]],
    labels: list[str],
) -> bool:
    """
    Retrain the user's model by combining synthetic priors with real feedback.
    Call this after accumulating ≥10 user interactions.
    """
    if not SKLEARN_AVAILABLE or len(feature_vectors) < 5:
        return False

    try:
        X_syn, y_syn = _generate_synthetic_priors(200)
        X_user = feature_vectors
        y_user = [RISK_TO_INT.get(l, 1) for l in labels]

        X_all = np.array(X_syn + X_user)
        y_all = np.array(y_syn + y_user)

        clf = GradientBoostingClassifier(
            n_estimators=80, max_depth=4, learning_rate=0.1, random_state=42
        )
        clf.fit(X_all, y_all)

        iso = IsolationForest(n_estimators=100, contamination=0.15, random_state=42)
        iso.fit(X_all)

        _save_models(profile_id, clf, iso)
        return True
    except Exception:
        return False
