import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime
from .database import Base

class ScanResult(Base):
    __tablename__ = "scan_results"

    id = Column(Integer, primary_key=True, index=True)
    plate_text = Column(String, index=True)
    confidence = Column(Float, nullable=True) # If OCR engine provides it
    image_filename = Column(String) # Path to the saved crop or original image
    scan_timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    processing_time_ms = Column(Float, nullable=True)
