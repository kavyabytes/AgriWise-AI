"""Train validated models from a CSV dataset.

Crop dataset: columns soil_type,temperature,humidity,rainfall,season,crop.
Yield dataset: columns crop,latitude,longitude,soil_type,temperature,humidity,rainfall,season,land_area,production_kg.
No models are created from this script unless real CSV files are supplied.
"""
import json
from pathlib import Path
import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "ml" / "datasets"
MODELS = ROOT / "ml" / "saved_models"
EVAL = ROOT / "ml" / "evaluation"
MODELS.mkdir(parents=True, exist_ok=True)
EVAL.mkdir(parents=True, exist_ok=True)

def train_crop(path):
    df = pd.read_csv(path)
    X = df.drop(columns=["crop"])
    y = df["crop"]
    cat = [c for c in X.columns if X[c].dtype == "object"]
    num = [c for c in X.columns if c not in cat]
    prep = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), cat),
                              ("num", "passthrough", num)])
    pipe = Pipeline([("prep", prep), ("model", RandomForestClassifier(n_estimators=300, random_state=42))])
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=.2, random_state=42, stratify=y)
    pipe.fit(Xtr, ytr)
    joblib.dump(pipe, MODELS / "crop_recommendation.joblib")
    return {"accuracy": round(float(pipe.score(Xte, yte)), 4)}

def train_yield(path):
    df = pd.read_csv(path)
    X = df.drop(columns=["production_kg"])
    y = df["production_kg"]
    cat = [c for c in X.columns if X[c].dtype == "object"]
    num = [c for c in X.columns if c not in cat]
    prep = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), cat),
                              ("num", "passthrough", num)])
    pipe = Pipeline([("prep", prep), ("model", RandomForestRegressor(n_estimators=300, random_state=42))])
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=.2, random_state=42)
    pipe.fit(Xtr, ytr)
    pred = pipe.predict(Xte)
    joblib.dump(pipe, MODELS / "yield_prediction.joblib")
    return {"mae":round(float(mean_absolute_error(yte,pred)),2),
            "rmse":round(float(mean_squared_error(yte,pred)**0.5),2),
            "r2":round(float(r2_score(yte,pred)),4)}

if __name__ == "__main__":
    crop = DATA / "crop_recommendation.csv"
    yield_data = DATA / "yield.csv"
    metrics = {}
    if crop.exists():
        metrics["crop"] = train_crop(crop)
    if yield_data.exists():
        metrics["yield"] = train_yield(yield_data)
    (EVAL / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2) if metrics else "No datasets found; demonstration mode retained.")

