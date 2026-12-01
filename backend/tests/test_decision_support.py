import unittest
from unittest.mock import patch

from app.api.routes import what_if
from app.schemas import FarmerInput, WhatIfInput, YieldInput
from app.services.ml_engine import explain


class DecisionSupportTests(unittest.TestCase):
    def setUp(self):
        self.farmer = FarmerInput(
            location="Mandya, Karnataka",
            latitude=12.52,
            longitude=76.89,
            soil_type="Clayey",
            season="Kharif",
            land_area=2,
            area_unit="acres",
            selected_crop="Paddy",
            temperature=28,
            humidity=70,
            rainfall=800,
        )

    def test_demo_explanation_reports_rules_not_shap_or_fixed_importance(self):
        with patch("app.services.ml_engine.load_model", return_value=None):
            result = explain(self.farmer)

        crop = result["explanations"][0]
        self.assertEqual(crop["explanation_method"], "Rule-based suitability explanation")
        self.assertFalse(crop["shap_available"])
        self.assertEqual(crop["features"][0]["contribution"], 38)
        self.assertFalse(next(item for item in crop["features"] if item["feature"] == "Humidity")["used"])
        self.assertNotIn("importance", crop["features"][0])

    def test_what_if_preserves_unmodified_costs_and_recalculates_finance(self):
        data = WhatIfInput(
            yield_input=YieldInput(**self.farmer.model_dump(), crop="Paddy"),
            original_profit={
                "production_kg": 4000,
                "revenue": 40000,
                "total_cost": 300,
                "profit": 39700,
                "selling_price_per_quintal": 1000,
                "costs": {"seeds": 100, "fertilizers": 200},
            },
            overrides={"land_area": 4, "selling_price": 2000},
        )

        with patch("app.services.ml_engine.load_model", return_value=None):
            result = what_if(data)

        self.assertEqual(result["new_total_cost"], 300)
        self.assertEqual(result["new_yield"]["land_area_acres"], 4)
        self.assertEqual(result["new_revenue"], result["new_yield"]["production_kg"] * 20)
        self.assertEqual(result["profit_change"], result["new_profit"] - 39700)
        self.assertIn("scenario_explanation", result)

    def test_invalid_scenario_overrides_are_rejected(self):
        with self.assertRaises(ValueError):
            WhatIfInput(
                yield_input=YieldInput(**self.farmer.model_dump(), crop="Paddy"),
                original_profit={},
                overrides={"humidity": 120},
            )


if __name__ == "__main__":
    unittest.main()
