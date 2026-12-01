from typing import Optional, Dict, List, Any
from pydantic import BaseModel, Field, model_validator

class FarmerInput(BaseModel):
    location: str = "Mandya, Karnataka"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    soil_type: str
    season: str
    land_area: float = Field(gt=0)
    area_unit: str = "acres"
    selected_crop: Optional[str] = None
    temperature: Optional[float] = None
    humidity: Optional[float] = None
    rainfall: Optional[float] = None

class YieldInput(FarmerInput):
    crop: str

class ProfitInput(BaseModel):
    predicted_production_kg: float = Field(gt=0)
    land_area_acres: float = Field(gt=0)
    selling_price_per_quintal: float = Field(ge=0)
    seeds: float = Field(ge=0, default=0)
    fertilizers: float = Field(ge=0, default=0)
    labour: float = Field(ge=0, default=0)
    irrigation: float = Field(ge=0, default=0)
    pesticides: float = Field(ge=0, default=0)
    machinery: float = Field(ge=0, default=0)
    transportation: float = Field(ge=0, default=0)
    other: float = Field(ge=0, default=0)

class WhatIfInput(BaseModel):
    yield_input: YieldInput
    original_profit: Dict[str, Any]
    overrides: Dict[str, float]

    @model_validator(mode="after")
    def validate_overrides(self):
        bounds = {
            "temperature": (-50, 60),
            "humidity": (0, 100),
            "rainfall": (0, 10000),
            "land_area": (0.01, 100000),
            "selling_price": (0, 10000000),
            "seeds": (0, 1000000000),
            "fertilizers": (0, 1000000000),
            "labour": (0, 1000000000),
            "irrigation": (0, 1000000000),
            "pesticides": (0, 1000000000),
            "machinery": (0, 1000000000),
            "transportation": (0, 1000000000),
            "other": (0, 1000000000),
        }
        for key, value in self.overrides.items():
            if key not in bounds:
                raise ValueError(f"Unsupported scenario field: {key}")
            minimum, maximum = bounds[key]
            if not minimum <= value <= maximum:
                raise ValueError(f"{key} must be between {minimum} and {maximum}")
        return self

