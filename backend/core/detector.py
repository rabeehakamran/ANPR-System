from ultralytics import YOLO

class VehicleAndPlateDetector:
    def __init__(self, model_filename='best.pt'):
        self.model = YOLO(model_filename)

    def detect(self, img):
        """
        Runs the trained plate detection model and returns bounding boxes
        (x, y, w, h) for every detected license plate.
        """
        results = self.model(img, verbose=False)[0]
        detections = []

        for box in results.boxes:
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            detections.append((x1, y1, x2 - x1, y2 - y1))

        return detections
