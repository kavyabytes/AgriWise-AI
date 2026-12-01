import os
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.models import analysis
from app.api.routes import router

Base.metadata.create_all(bind=engine)

app = FastAPI(title="AgriWise API", version="1.0.0",
              description="Smart agricultural decision support APIs")
origins = [x.strip() for x in os.getenv("CORS_ORIGINS","http://localhost:5173").split(",")]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(router)

