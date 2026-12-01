# AgriWise

AgriWise is a full-stack agricultural decision support application built with React/Vite, FastAPI, SQLAlchemy, and scikit-learn. It supports weather-aware crop recommendations, yield estimates, profitability calculations, scenario analysis, explainability status, and saved analysis history.

## Features

- Live location search and current weather through Open-Meteo
- Soil, season, crop, and land-area inputs
- Ranked crop recommendations
- Yield estimation with model/demo distinction
- Dynamic revenue and expense analysis
- Interactive Recharts visualizations
- What-if simulation tied to the prediction/calculation engine
- SQLite history with delete support
- Downloadable JSON analysis report
- Mobile-responsive agricultural dashboard
- Device-local preferences (theme, area units, default location/area) and local demo profile

## Technology stack

- Frontend: React, Vite, Tailwind-compatible CSS architecture, Recharts, Lucide React
- Backend: Python, FastAPI, Pydantic, SQLAlchemy
- ML: pandas, NumPy, scikit-learn, Random Forest
- Database: SQLite (PostgreSQL-ready configuration)
- Weather: Open-Meteo geocoding and forecast APIs

## Project structure

```text
AgriWise/
├── frontend/
│   ├── src/
│   │   ├── services/api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/routes.py
│   │   ├── database.py
│   │   ├── models/analysis.py
│   │   ├── schemas.py
│   │   └── services/
│   ├── ml/
│   │   ├── datasets/
│   │   ├── training/train_models.py
│   │   ├── saved_models/
│   │   └── evaluation/
│   ├── requirements.txt
│   └── .env.example
└── README.md
```

## Important demo limitation

No validated agricultural yield/recommendation dataset or trained `joblib` files are bundled. Crop and yield outputs therefore use explicitly labelled **demonstration rules**, not a trained model.

The Explainable AI page reports this model status and shows the actual rule factors used by demo calculations. It does not label rule scores as SHAP or feature importance. When compatible trained Random Forest pipelines and the optional `shap` package are present, `/api/explain-prediction` uses `shap.TreeExplainer` and returns per-prediction contributions. Install SHAP separately with `pip install shap` in the backend environment if the selected Python/platform has a compatible package.

The FV profile is a local demo profile. It is not connected to authentication or a user account. Settings and profile data are saved in that browser's local storage; clearing browser site data removes them.

## Dataset sources and preparation

Use an appropriately licensed agricultural dataset or authoritative local institution data. A source could include:

- Crop recommendation datasets containing soil type, temperature, humidity, rainfall, season, and crop
- District/state yield records containing crop, location, season, weather, area, and realized production

Do not merge incompatible features or train on duplicate/leaky rows.

## Model training

Place CSV files in `backend/ml/datasets/`.

Crop CSV:

```text
soil_type,temperature,humidity,rainfall,season,crop
Loamy,28,70,900,Kharif,Paddy
```

Yield CSV:

```text
crop,latitude,longitude,soil_type,temperature,humidity,rainfall,season,land_area,production_kg
Paddy,12.5218,76.8951,Loamy,28,70,900,Kharif,2,4200
```

Run:

```powershell
cd C:\Users\KAVYA\Documents\OneDrive\Notes\AA\EL\EL_Project\backend
python -m ml.training.train_models
```

The script uses separate training/testing splits and writes evaluation metrics to `backend/ml/evaluation/metrics.json`.

The current crop recommender accepts `soil_type`, `temperature`, `humidity`, `rainfall`, and `season`; the yield model accepts `crop`, `latitude`, `longitude`, `soil_type`, `temperature`, `humidity`, `rainfall`, `season`, and `land_area`. Keep these CSV column names and data units consistent with the training script.

## Installation and run commands

Open the project in VS Code, then run these PowerShell commands.

Backend:

```powershell
cd C:\Users\KAVYA\Documents\OneDrive\Notes\AA\EL\EL_Project
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
cd backend
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Frontend in a second terminal:

```powershell
cd C:\Users\KAVYA\Documents\OneDrive\Notes\AA\EL\EL_Project
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. API documentation is available at `http://127.0.0.1:8000/docs`.

## API endpoints

- `GET /api/health`
- `GET /api/locations?q=Mandya`
- `GET /api/weather?latitude=12.5218&longitude=76.8951`
- `POST /api/recommend-crops`
- `POST /api/predict-yield`
- `POST /api/analyze-profit`
- `POST /api/explain-prediction`
- `POST /api/what-if-analysis`
- `GET /api/history`
- `GET /api/history/{id}`
- `DELETE /api/history/{id}`

## Weather behavior

Location search uses the Open-Meteo geocoding API. Current temperature, relative humidity, and current rain are fetched from the Open-Meteo forecast API. The UI shows loading, timestamps, source, and connection errors. No replacement weather values are silently fabricated.

## Profitability formula

```text
Revenue = (Production kg / 100) × Selling price per quintal
Total cost = seeds + fertilizers + labour + irrigation +
             pesticides + machinery + transportation + other
Profit = Revenue - Total cost
Profit per acre = Profit / Land area in acres
Profit margin = (Profit / Revenue) × 100
```

## Tests

Run focused backend regression tests:

```powershell
cd C:\Users\KAVYA\Documents\OneDrive\Notes\AA\EL\EL_Project\backend
..\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Frontend production build:

```powershell
cd C:\Users\KAVYA\Documents\OneDrive\Notes\AA\EL\EL_Project\frontend
npm run build
```

## Limitations and future enhancements

- Add a validated district-level crop/yield dataset and retrain both models.
- Add calibrated probabilities and model uncertainty intervals.
- Train/evaluate using validated local agricultural data; add SHAP contributions after compatible models are available.
- Integrate authenticated farmer profiles.
- Add an official market-price feed.
- Add server-generated PDF reports and image exports.
