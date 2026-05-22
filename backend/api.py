import time
import uuid
import os
import io
import cv2
import numpy as np

from fastapi import FastAPI, File, UploadFile, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from backend import models, database
from backend.core.pipeline import process_image

# Create database tables
models.Base.metadata.create_all(bind=database.engine)

app = FastAPI(title="ANPR Backend API", version="1.0.0")

# Setup CORS for the Next.js Frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this to your frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure upload directory exists
UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@app.get("/")
def read_root():
    return {"status": "ANPR Engine is running"}

@app.post("/api/v1/scan-plate")
async def scan_plate(file: UploadFile = File(...), db: Session = Depends(database.get_db)):
    """
    Endpoint to receive an image, run the ANPR pipeline, and save the result to the DB.
    """
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image.")
        
    start_time = time.time()
    
    # Read the uploaded file into memory
    contents = await file.read()
    nparr = np.frombuffer(contents, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    if img is None:
        raise HTTPException(status_code=400, detail="Could not decode image.")
        
    # Generate a unique filename and save the original image
    filename = f"{uuid.uuid4()}_{file.filename}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    
    # Process the image with our core pipeline
    try:
        results = process_image(img)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error in processing pipeline: {str(e)}")
        
    cv2.imwrite(filepath, img)
    
    # Save the detected results into the Database
    saved_records = []
    processing_time_ms = (time.time() - start_time) * 1000
    
    for plate in results["results"]:
        # Flag low-confidence or incomplete reads instead of saving bad data
        plate["warning"] = None
        if plate["confidence"] < 0.5:
            plate["warning"] = "Low confidence read — result may be inaccurate."
        elif len(plate["text"]) < 6:
            plate["warning"] = "Partial plate detected — some characters may be obscured or out of frame."

        db_record = models.ScanResult(
            plate_text=plate["text"],
            confidence=plate.get("confidence"),
            image_filename=filepath,
            processing_time_ms=processing_time_ms
        )
        db.add(db_record)
        db.commit()
        db.refresh(db_record)
        saved_records.append({"id": db_record.id, "text": db_record.plate_text})
        
    return {
        "success": True,
        "processing_time_ms": round(processing_time_ms, 2),
        "plates_detected": results["plates_detected"],
        "records_saved": saved_records,
        "results": results["results"]
    }

@app.get("/api/v1/history")
def get_scan_history(skip: int = 0, limit: int = 20, db: Session = Depends(database.get_db)):
    """
    Endpoint to fetch previous scans for the frontend dashboard.
    """
    records = db.query(models.ScanResult).order_by(models.ScanResult.scan_timestamp.desc()).offset(skip).limit(limit).all()
    return records
