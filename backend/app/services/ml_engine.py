from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "ml" / "saved_models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)

SOIL_TYPES = ["Clayey", "Sandy", "Loamy", "Silty", "Black Soil", "Red Soil", "Alluvial Soil"]
SEASONS = ["Kharif", "Rabi", "Zaid"]
CROP_BASE = {
    "Paddy": {"soil": ["Clayey", "Black Soil", "Alluvial Soil"], "temp": (20, 35), "rain": (800, 1600), "yield": 2100},
    "Maize": {"soil": ["Loamy", "Alluvial Soil", "Black Soil"], "temp": (18, 32), "rain": (500, 1000), "yield": 1800},
    "Ragi": {"soil": ["Red Soil", "Sandy", "Loamy"], "temp": (20, 30), "rain": (400, 800), "yield": 1400},
    "Wheat": {"soil": ["Loamy", "Clayey", "Alluvial Soil"], "temp": (12, 25), "rain": (450, 650), "yield": 1700},
    "Jowar": {"soil": ["Black Soil", "Red Soil", "Sandy"], "temp": (25, 35), "rain": (450, 650), "yield": 1200},
    "Groundnut": {"soil": ["Sandy", "Red Soil", "Loamy"], "temp": (20, 30), "rain": (500, 1000), "yield": 1100},
    "Cotton": {"soil": ["Black Soil", "Clayey", "Red Soil"], "temp": (21, 35), "rain": (500, 800), "yield": 900},
    "Sugarcane": {"soil": ["Loamy", "Alluvial Soil", "Black Soil"], "temp": (20, 35), "rain": (1200, 2200), "yield": 3000},
    "Pulses": {"soil": ["Loamy", "Red Soil", "Black Soil"], "temp": (18, 30), "rain": (400, 800), "yield": 700},
    "Soybean": {"soil": ["Black Soil", "Loamy", "Clayey"], "temp": (20, 32), "rain": (600, 1000), "yield": 1000},
}


def load_model(name):
    path = MODEL_DIR / f"{name}.joblib"
    return joblib.load(path) if path.is_file() else None


def _value(data, name, default=None):
    if isinstance(data, dict):
        return data.get(name, default)
    return getattr(data, name, default)


def _crop_rule_components(data, crop):
    conditions = CROP_BASE[crop]
    temperature = _value(data, "temperature")
    rainfall = _value(data, "rainfall")
    if temperature is None:
        temperature = 25
    if rainfall is None:
        rainfall = 700

    soil_score = 38 if _value(data, "soil_type") in conditions["soil"] else 12
    low, high = conditions["temp"]
    temperature_score = 32 if low <= temperature <= high else max(
        5, 32 - abs((low + high) / 2 - temperature) * 1.5
    )
    low, high = conditions["rain"]
    rainfall_score = 30 if low <= rainfall <= high else max(
        5, 30 - abs((low + high) / 2 - rainfall) / 40
    )
    return {
        "soil": round(soil_score, 1),
        "temperature": round(temperature_score, 1),
        "rainfall": round(rainfall_score, 1),
    }


def _recommendation_frame(data):
    return pd.DataFrame([{
        "soil_type": _value(data, "soil_type"),
        "temperature": _value(data, "temperature"),
        "humidity": _value(data, "humidity"),
        "rainfall": _value(data, "rainfall"),
        "season": _value(data, "season"),
    }])


def _yield_frame(data):
    return pd.DataFrame([{
        "crop": _value(data, "crop"),
        "latitude": _value(data, "latitude"),
        "longitude": _value(data, "longitude"),
        "soil_type": _value(data, "soil_type"),
        "temperature": _value(data, "temperature"),
        "humidity": _value(data, "humidity"),
        "rainfall": _value(data, "rainfall"),
        "season": _value(data, "season"),
        "land_area": _value(data, "land_area"),
    }])


def recommend(data):
    model = load_model("crop_recommendation")
    if model is not None and hasattr(model, "predict_proba"):
        probabilities = model.predict_proba(_recommendation_frame(data))[0]
        ranked = sorted(zip(model.classes_, probabilities), key=lambda item: item[1], reverse=True)[:5]
        return {
            "recommendations": [
                {"crop": str(crop), "score": round(float(probability) * 100, 1),
                 "demo": False, "model_status": "trained"}
                for crop, probability in ranked
            ],
            "model_status": "trained",
            "model_name": type(model.named_steps.get("model", model)).__name__,
        }

    rows = []
    for crop in CROP_BASE:
        parts = _crop_rule_components(data, crop)
        rows.append({
            "crop": crop,
            "score": round(sum(parts.values()), 1),
            "demo": True,
            "model_status": "demonstration only",
        })
    rows.sort(key=lambda item: item["score"], reverse=True)
    return {
        "recommendations": rows[:5],
        "model_status": "demonstration only",
        "model_name": "Rule-based demonstration",
    }


def predict_yield(data):
    model = load_model("yield_prediction")
    acres = _value(data, "land_area") if _value(data, "area_unit", "acres") == "acres" else _value(data, "land_area") * 2.47105
    model_warning = None
    if model is not None:
        prediction = float(model.predict(_yield_frame(data))[0])
        model_status = "trained"
    else:
        crop = _value(data, "crop")
        conditions = CROP_BASE.get(crop, CROP_BASE["Paddy"])
        soil_factor = 1.12 if _value(data, "soil_type") in conditions["soil"] else 0.82
        temperature = _value(data, "temperature")
        humidity = _value(data, "humidity")
        temperature = 25 if temperature is None else temperature
        humidity = 60 if humidity is None else humidity
        low, high = conditions["temp"]
        temperature_factor = 1.08 if low <= temperature <= high else 0.78
        humidity_factor = 1.06 if 55 <= humidity <= 85 else 0.92
        per_acre = conditions["yield"] * soil_factor * temperature_factor * humidity_factor
        prediction = per_acre * acres
        model_status = "demonstration only"

    per_acre = prediction / acres
    return {
        "production_kg": round(prediction, 1),
        "per_acre_kg": round(per_acre, 1),
        "land_area_acres": round(acres, 3),
        "model_status": model_status,
        "model_name": "RandomForestRegressor" if model_status == "trained" else "Rule-based demonstration",
        "note": "Demonstration estimate; validated local yield data is required for a trained prediction."
        if model_status == "demonstration only" else "Prediction from the loaded trained model.",
        "model_warning": model_warning,
    }


def analyze_profit(profit):
    revenue = (profit.predicted_production_kg / 100) * profit.selling_price_per_quintal
    costs = {
        "seeds": profit.seeds, "fertilizers": profit.fertilizers, "labour": profit.labour,
        "irrigation": profit.irrigation, "pesticides": profit.pesticides, "machinery": profit.machinery,
        "transportation": profit.transportation, "other": profit.other,
    }
    total_cost = sum(costs.values())
    estimated_profit = revenue - total_cost
    margin = (estimated_profit / revenue * 100) if revenue else 0
    per_acre = estimated_profit / profit.land_area_acres
    return {
        "revenue": round(revenue, 2), "total_cost": round(total_cost, 2),
        "profit": round(estimated_profit, 2), "profit_per_acre": round(per_acre, 2),
        "profit_margin": round(margin, 2), "costs": costs,
        "summary": "Potentially promising" if estimated_profit > 0 else "At a loss under these assumptions",
    }


def _model_name(model, default):
    return type(model.named_steps.get("model", model)).__name__ if model is not None else default


def _yield_rule_factors(data, crop):
    conditions = CROP_BASE.get(crop, CROP_BASE["Paddy"])
    temperature = _value(data, "temperature")
    humidity = _value(data, "humidity")
    temperature = 25 if temperature is None else temperature
    humidity = 60 if humidity is None else humidity
    low, high = conditions["temp"]
    land_area = _value(data, "land_area")
    acres = land_area if _value(data, "area_unit", "acres") == "acres" else land_area * 2.47105
    return [
        {
            "feature": "Soil type", "value": _value(data, "soil_type"), "used": True,
            "factor": 1.12 if _value(data, "soil_type") in conditions["soil"] else 0.82,
            "reason": "Soil multiplier used by the demonstration yield formula.",
        },
        {
            "feature": "Temperature", "value": _value(data, "temperature"), "used": True,
            "factor": 1.08 if low <= temperature <= high else 0.78,
            "reason": "Temperature multiplier used by the demonstration yield formula.",
        },
        {
            "feature": "Humidity", "value": _value(data, "humidity"), "used": True,
            "factor": 1.06 if 55 <= humidity <= 85 else 0.92,
            "reason": "Humidity multiplier used by the demonstration yield formula.",
        },
        {
            "feature": "Land area", "value": f"{land_area} {_value(data, 'area_unit', 'acres')}", "used": True,
            "factor": round(acres, 3),
            "reason": "Land area is converted to acres and production scales linearly with the converted area.",
        },
    ] + [
        {
            "feature": feature, "value": _value(data, key), "used": False,
            "factor": None, "reason": "This feature is not used by the current demonstration yield formula.",
        }
        for feature, key in [
            ("Rainfall", "rainfall"), ("Season", "season"), ("Location", "location"),
        ]
    ]


def _shap_contributions(model, frame, output_index=None):
    try:
        import shap
    except ImportError:
        return None, "SHAP is not installed."

    if not hasattr(model, "named_steps") or "prep" not in model.named_steps or "model" not in model.named_steps:
        return None, "The loaded model pipeline does not expose a compatible preprocessing/model pair."

    prep = model.named_steps["prep"]
    estimator = model.named_steps["model"]
    transformed = prep.transform(frame)
    if hasattr(transformed, "toarray"):
        transformed = transformed.toarray()
    try:
        explainer = shap.TreeExplainer(estimator)
        values = explainer.shap_values(transformed)
        base_values = explainer.expected_value
        if isinstance(values, list):
            index = output_index or 0
            selected_values = np.asarray(values[index])[0]
            base_value = np.asarray(base_values).reshape(-1)[index]
        else:
            values = np.asarray(values)
            if values.ndim == 3:
                index = output_index or 0
                selected_values = values[0, :, index]
                base_value = np.asarray(base_values).reshape(-1)[index]
            else:
                selected_values = values[0]
                base_value = np.asarray(base_values).reshape(-1)[0]
        names = prep.get_feature_names_out()
        contributions = [
            {"feature": str(name), "contribution": round(float(value), 6),
             "direction": "positive" if value > 0 else "negative" if value < 0 else "neutral"}
            for name, value in zip(names, selected_values)
        ]
        contributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)
        return {
            "base_value": round(float(base_value), 6),
            "features": contributions[:15],
        }, None
    except (AttributeError, TypeError, ValueError, IndexError) as exc:
        return None, f"SHAP could not explain this model: {exc}"


def explain(data):
    requested_crop = _value(data, "selected_crop")
    recommendation_result = recommend(data)
    target_crop = requested_crop or recommendation_result["recommendations"][0]["crop"]
    crop_model = load_model("crop_recommendation")
    yield_model = load_model("yield_prediction")
    explanations = []

    if crop_model is not None and hasattr(crop_model, "predict_proba"):
        frame = _recommendation_frame(data)
        predicted_crop = str(crop_model.predict(frame)[0])
        class_index = list(crop_model.classes_).index(predicted_crop)
        shap_result, reason = _shap_contributions(crop_model, frame, class_index)
        explanations.append({
            "target": "Crop recommendation",
            "model_name": _model_name(crop_model, "Loaded crop model"),
            "model_type": _model_name(crop_model, "Unknown"),
            "trained_model_loaded": True,
            "prediction_status": "trained model prediction",
            "explanation_method": "SHAP TreeExplainer" if shap_result else "SHAP unavailable",
            "shap_available": shap_result is not None,
            "target_crop": predicted_crop,
            "base_value": shap_result["base_value"] if shap_result else None,
            "features": shap_result["features"] if shap_result else [],
            "message": reason or f"SHAP contributions for the model's predicted crop ({predicted_crop}).",
            "limitations": "Contributions explain this model prediction, not causal crop outcomes.",
        })
    else:
        parts = _crop_rule_components(data, target_crop)
        features = [
            {"feature": "Soil type", "value": _value(data, "soil_type"), "used": True,
             "contribution": parts["soil"], "direction": "positive" if parts["soil"] > 12 else "negative",
             "reason": "Soil match points from the demonstration rule."},
            {"feature": "Temperature", "value": _value(data, "temperature"), "used": True,
             "contribution": parts["temperature"], "direction": "positive" if parts["temperature"] >= 20 else "negative",
              "reason": "Temperature-range points from the demonstration rule; missing values use the 25°C assumption."},
            {"feature": "Rainfall", "value": _value(data, "rainfall"), "used": True,
             "contribution": parts["rainfall"], "direction": "positive" if parts["rainfall"] >= 20 else "negative",
             "reason": "Rain-range points in the demonstration rule; missing values use a 700 mm assumption and current rain is not seasonal rainfall."},
        ]
        for feature, key in [
            ("Humidity", "humidity"), ("Season", "season"), ("Location", "location"),
        ]:
            features.append({
                "feature": feature, "value": _value(data, key), "used": False,
                "contribution": None, "direction": "not used",
                "reason": "This feature is not used by the current demonstration crop scoring rule.",
            })
        explanations.append({
            "target": "Crop recommendation",
            "model_name": "Rule-based demonstration",
            "model_type": "Transparent suitability score",
            "trained_model_loaded": False,
            "prediction_status": "demonstration rule",
            "explanation_method": "Rule-based suitability explanation",
            "shap_available": False,
            "target_crop": target_crop,
            "features": features,
            "message": f"{target_crop} receives {sum(parts.values()):.1f}/100 demonstration points from soil, temperature, and rainfall range checks.",
            "limitations": "Not a trained ML model. Current rain is not seasonal rainfall; the rule does not account for season, humidity, or location.",
        })

    if yield_model is not None:
        crop = requested_crop or target_crop
        yield_input = {
            "crop": crop,
            "latitude": _value(data, "latitude"),
            "longitude": _value(data, "longitude"),
            "soil_type": _value(data, "soil_type"),
            "temperature": _value(data, "temperature"),
            "humidity": _value(data, "humidity"),
            "rainfall": _value(data, "rainfall"),
            "season": _value(data, "season"),
            "land_area": _value(data, "land_area"),
        }
        frame = _yield_frame(yield_input)
        shap_result, reason = _shap_contributions(yield_model, frame)
        explanations.append({
            "target": "Yield prediction",
            "model_name": _model_name(yield_model, "Loaded yield model"),
            "model_type": _model_name(yield_model, "Unknown"),
            "trained_model_loaded": True,
            "prediction_status": "trained model available",
            "explanation_method": "SHAP TreeExplainer" if shap_result else "SHAP unavailable",
            "shap_available": shap_result is not None,
            "target_crop": crop,
            "base_value": shap_result["base_value"] if shap_result else None,
            "features": shap_result["features"] if shap_result else [],
            "message": reason or "SHAP contributions for the yield model.",
            "limitations": "Explanation is local to this prediction and does not imply causation.",
        })
    else:
        crop = requested_crop or target_crop
        explanations.append({
            "target": "Yield prediction",
            "model_name": "Rule-based demonstration",
            "model_type": "Heuristic yield estimate",
            "trained_model_loaded": False,
            "prediction_status": "demonstration estimate",
            "explanation_method": "Rule-based yield formula factors",
            "shap_available": False,
            "target_crop": crop,
            "features": _yield_rule_factors(data, crop),
            "message": "These are the multipliers actually used by the demonstration yield formula, not feature contributions or SHAP values.",
            "limitations": "The estimate is not trained on validated local yields. Rainfall, season, and location are not used in this demo formula.",
        })

    return {
        "crop": target_crop,
        "model_status": "SHAP unavailable" if not any(item["shap_available"] for item in explanations) else "SHAP explanations available",
        "explanations": explanations,
    }
