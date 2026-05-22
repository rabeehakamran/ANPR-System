import cv2
import numpy as np
import easyocr
import re

# Initialize EasyOCR reader once (loads model into memory).
_reader = easyocr.Reader(['en'], gpu=False)

# Common OCR misreads on license plates
_CHAR_TO_DIGIT = {'O': '0', 'I': '1', 'L': '1', 'Z': '2', 'S': '5', 'B': '8', 'G': '6', 'T': '7', 'Q': '0'}
_DIGIT_TO_CHAR = {'0': 'O', '1': 'I', '5': 'S', '8': 'B'}


def _correct_plate_text(text: str) -> str:
    """
    Applies positional correction for Indian plate format: SS DD LL DDDD
    Positions 0-1: letters (state code)
    Positions 2-3: digits (district number)
    Positions 4-5: letters (series, typically 1-2 chars but allow up to 3)
    Positions 6+:  digits (registration number)
    """
    text = re.sub(r'[^A-Z0-9]', '', text.upper())

    # Strip leading IND country code
    if text.startswith('IND') and len(text) > 3:
        text = text[3:]

    if len(text) < 6:
        return text

    # Detect the letter/digit boundary after position 3 to handle 1, 2, or 3 letter series
    # Find where digits start again after position 4
    series_end = 4
    for i in range(4, min(7, len(text))):
        if text[i].isdigit() or _CHAR_TO_DIGIT.get(text[i], text[i]).isdigit():
            series_end = i
            break
    else:
        series_end = min(6, len(text))

    corrected = list(text)
    for i, ch in enumerate(corrected):
        if i < 2:
            # State code: must be letters
            corrected[i] = _DIGIT_TO_CHAR.get(ch, ch)
        elif i < 4:
            # District number: must be digits
            corrected[i] = _CHAR_TO_DIGIT.get(ch, ch)
        elif i < series_end:
            # Series letters: must be letters
            corrected[i] = _DIGIT_TO_CHAR.get(ch, ch)
        else:
            # Registration number: must be digits
            corrected[i] = _CHAR_TO_DIGIT.get(ch, ch)

    return ''.join(corrected)


def _run_ocr_on(image) -> list:
    """Run EasyOCR and return sorted, joined result."""
    results = _reader.readtext(
        image,
        allowlist='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
        detail=1,
        paragraph=False,
        width_ths=0.9,
        contrast_ths=0.1,
        adjust_contrast=0.5,
    )
    return results


def _score(results) -> float:
    if not results:
        return 0.0
    return sum(r[2] for r in results) / len(results)


def preprocess_for_ocr(plate_crop):
    """Returns preprocessed variants for OCR voting."""
    variants = []

    h = plate_crop.shape[0]
    scale = max(2, int(200 / h))
    upscaled = cv2.resize(plate_crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    # Variant 1: upscaled color — EasyOCR's internal preprocessing works well on color
    variants.append(upscaled)

    gray = cv2.cvtColor(upscaled, cv2.COLOR_BGR2GRAY) if len(upscaled.shape) == 3 else upscaled

    # Variant 2: CLAHE + unsharp mask — best for real-world plate contrast/sharpness
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(4, 4))
    clahe_img = clahe.apply(gray)
    blur = cv2.GaussianBlur(clahe_img, (0, 0), 2)
    sharpened = cv2.addWeighted(clahe_img, 2.0, blur, -1.0, 0)
    variants.append(sharpened)

    # Variant 3: Otsu binarized on CLAHE — clean black/white for tricky lighting
    _, otsu = cv2.threshold(clahe_img, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    if cv2.countNonZero(otsu) < (otsu.size * 0.5):
        otsu = cv2.bitwise_not(otsu)
    variants.append(otsu)

    return variants


def read_text(preprocessed_variants):
    """
    Runs EasyOCR on multiple image variants and picks the result
    with the highest average confidence.
    """
    best_text = ""
    best_confidence = 0.0
    best_results = []

    for variant in preprocessed_variants:
        results = _run_ocr_on(variant)
        score = _score(results)
        if score > best_confidence:
            best_confidence = score
            best_results = results

    if not best_results:
        return "", 0.0

    results_sorted = sorted(best_results, key=lambda r: r[0][0][0])
    raw_text = "".join(r[1] for r in results_sorted).strip()
    corrected = _correct_plate_text(raw_text)

    return corrected, round(best_confidence, 4)
