from datetime import datetime
from sqlalchemy import DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base

class Analysis(Base):
    __tablename__ = "analyses"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    location: Mapped[str] = mapped_column(String(200))
    soil_type: Mapped[str] = mapped_column(String(100))
    season: Mapped[str] = mapped_column(String(50))
    land_area_acres: Mapped[float] = mapped_column(Float)
    selected_crop: Mapped[str | None] = mapped_column(String(100), nullable=True)
    weather_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    recommendations_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    yield_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    profit_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    scenario_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

