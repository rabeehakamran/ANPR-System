import cv2
import os
from .detector import VehicleAndPlateDetector
from .ocr import preprocess_for_ocr, read_text

# Initialize detector once (loads model into memory)
detector = VehicleAndPlateDetector()


def process_image(image_path_or_ndarray):
    """
    Orchestrates the ANPR pipeline:
    1. Reads image
    2. Detects license plates directly with trained YOLOv8 model
    3. Preprocesses each plate crop
    4. Extracts text via EasyOCR
    """
    if isinstance(image_path_or_ndarray, str):
        if not os.path.exists(image_path_or_ndarray):
            raise FileNotFoundError(f"Image not found at {image_path_or_ndarray}")
        img = cv2.imread(image_path_or_ndarray)
    else:
        img = image_path_or_ndarray

    if img is None:
        raise ValueError("Failed to load image.")

    plates = detector.detect(img)
    results = []

    for (x, y, w, h) in plates:
        # Clamp to image bounds
        x1 = max(x, 0)
        y1 = max(y, 0)
        x2 = min(x + w, img.shape[1])
        y2 = min(y + h, img.shape[0])

        plate_crop = img[y1:y2, x1:x2]
        if plate_crop.size == 0:
            continue

        # Run OCR — preprocess returns multiple variants, read_text picks the best
        variants = preprocess_for_ocr(plate_crop)
        text, confidence = read_text(variants)

        if not text:
            continue

        results.append({
            "box": {"x": int(x1), "y": int(y1), "w": int(x2 - x1), "h": int(y2 - y1)},
            "text": str(text),
            "confidence": float(confidence)
        })

    return {
        "plates_detected": len(results),
        "results": results,
        "image_shape": [int(v) for v in img.shape]
    }
