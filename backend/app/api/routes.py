import json
import importlib.util
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.analysis import Analysis
from app.schemas import FarmerInput, YieldInput, ProfitInput, WhatIfInput
from app.services.weather import get_weather, search_location
from app.services.ml_engine import recommend, predict_yield, analyze_profit, explain, load_model

router = APIRouter(prefix="/api")

@router.get("/health")
def health():
    crop_model_loaded = load_model("crop_recommendation") is not None
    yield_model_loaded = load_model("yield_prediction") is not None
    return {
        "status": "ok",
        "demo_mode": not (crop_model_loaded and yield_model_loaded),
        "models": {
            "crop_recommendation_loaded": crop_model_loaded,
            "yield_prediction_loaded": yield_model_loaded,
        },
        "shap_installed": importlib.util.find_spec("shap") is not None,
    }

@router.get("/weather")
async def weather(latitude: float = Query(...), longitude: float = Query(...), location: str = ""):
    try:
        return await get_weather(latitude, longitude)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Live weather unavailable: {exc}")

@router.get("/locations")
async def locations(q: str = Query(..., min_length=2)):
    try:
        return await search_location(q)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Location search unavailable: {exc}")

@router.post("/recommend-crops")
def recommend_crops(data: FarmerInput, db: Session = Depends(get_db)):
    acres = data.land_area if data.area_unit == "acres" else data.land_area * 2.47105
    result = recommend(data)
    record = Analysis(location=data.location, soil_type=data.soil_type, season=data.season,
                      land_area_acres=acres, selected_crop=data.selected_crop,
                      weather_json=json.dumps({"temperature":data.temperature,"humidity":data.humidity,"rainfall":data.rainfall}),
                      recommendations_json=json.dumps(result))
    db.add(record); db.commit(); db.refresh(record)
    return {**result, "history_id":record.id}

@router.post("/predict-yield")
def yield_prediction(data: YieldInput, db: Session = Depends(get_db)):
    result = predict_yield(data)
    record = Analysis(location=data.location, soil_type=data.soil_type, season=data.season,
                      land_area_acres=result["land_area_acres"], selected_crop=data.crop,
                      weather_json=json.dumps({"temperature":data.temperature,"humidity":data.humidity,"rainfall":data.rainfall}),
                      yield_json=json.dumps(result))
    db.add(record); db.commit(); db.refresh(record)
    return {**result, "history_id":record.id}

@router.post("/analyze-profit")
def profit_analysis(data: ProfitInput, db: Session = Depends(get_db)):
    result = analyze_profit(data)
    record = Analysis(location="User-entered", soil_type="Not specified", season="Not specified",
                      land_area_acres=data.land_area_acres, selected_crop=None, profit_json=json.dumps(result))
    db.add(record); db.commit(); db.refresh(record)
    return {**result, "history_id":record.id}

@router.post("/explain-prediction")
def explain_prediction(data: FarmerInput):
    return explain(data)

@router.post("/what-if-analysis")
def what_if(data: WhatIfInput):
    scenario = data.yield_input.model_copy(update={
        "temperature": data.overrides.get("temperature", data.yield_input.temperature),
        "humidity": data.overrides.get("humidity", data.yield_input.humidity),
        "rainfall": data.overrides.get("rainfall", data.yield_input.rainfall),
        "land_area": data.overrides.get("land_area", data.yield_input.land_area),
        "area_unit": "acres",
    })
    new_yield = predict_yield(scenario)
    expense_keys = ("seeds", "fertilizers", "labour", "irrigation", "pesticides", "machinery", "transportation", "other")
    original_costs = data.original_profit.get("costs", {})
    costs = {
        key: float(data.overrides.get(key, original_costs.get(key, 0)))
        for key in expense_keys
    }
    original_yield = float(data.original_profit.get("production_kg", 0))
    original_price = data.original_profit.get("selling_price_per_quintal")
    scenario_price = float(data.overrides.get("selling_price", original_price or 0))
    original_revenue = float(data.original_profit.get("revenue", original_yield / 100 * (original_price or 0)))
    original_total_cost = float(data.original_profit.get("total_cost", sum(original_costs.values())))
    original_profit = float(data.original_profit.get("profit", original_revenue - original_total_cost))
    scenario_revenue = new_yield["production_kg"] / 100 * scenario_price
    scenario_cost = sum(costs.values())
    scenario_profit = scenario_revenue - scenario_cost
    scenario_input = scenario.model_copy(update={"selected_crop": scenario.crop})
    return {
        "original_yield_kg": round(original_yield, 1),
        "new_yield": new_yield,
        "yield_change_kg": round(new_yield["production_kg"] - original_yield, 1),
        "original_profit": {
            "revenue": round(original_revenue, 2),
            "total_cost": round(original_total_cost, 2),
            "profit": round(original_profit, 2),
            "costs": original_costs,
            "selling_price_per_quintal": original_price,
        },
        "new_profit": round(scenario_profit, 2),
        "new_revenue": round(scenario_revenue, 2),
        "new_total_cost": round(scenario_cost, 2),
        "profit_change": round(scenario_profit - original_profit, 2),
        "simulated": True,
        "scenario_explanation": explain(scenario_input),
    }

@router.get("/history")
def history(db: Session = Depends(get_db)):
    rows = db.query(Analysis).order_by(Analysis.created_at.desc()).limit(100).all()
    return [{"id":r.id,"location":r.location,"soil_type":r.soil_type,"season":r.season,
             "land_area_acres":r.land_area_acres,"selected_crop":r.selected_crop,
             "created_at":r.created_at.isoformat(),"yield":json.loads(r.yield_json) if r.yield_json else None,
             "profit":json.loads(r.profit_json) if r.profit_json else None} for r in rows]

@router.get("/history/{analysis_id}")
def history_detail(analysis_id:int, db: Session = Depends(get_db)):
    r=db.query(Analysis).filter(Analysis.id==analysis_id).first()
    if not r: raise HTTPException(404,"Analysis not found")
    return {"id":r.id,"location":r.location,"soil_type":r.soil_type,"season":r.season,
            "land_area_acres":r.land_area_acres,"selected_crop":r.selected_crop,
            "weather":json.loads(r.weather_json) if r.weather_json else None,
            "recommendations":json.loads(r.recommendations_json) if r.recommendations_json else None,
            "yield":json.loads(r.yield_json) if r.yield_json else None,
            "profit":json.loads(r.profit_json) if r.profit_json else None,
            "scenario":json.loads(r.scenario_json) if r.scenario_json else None,
            "created_at":r.created_at.isoformat()}

@router.delete("/history/{analysis_id}")
def delete_history(analysis_id:int, db: Session = Depends(get_db)):
    r=db.query(Analysis).filter(Analysis.id==analysis_id).first()
    if not r: raise HTTPException(404,"Analysis not found")
    db.delete(r); db.commit()
    return {"deleted":True}

