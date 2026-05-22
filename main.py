import os

import cv2

# Import our new modular pipeline
from backend.core.pipeline import process_image

def main():
    # Make sure we have an output directory for saving results
    os.makedirs('outputs', exist_ok=True)
    
    image_path = 'images/car.jpg'
    print(f"[*] Processing image: {image_path}")
    
    try:
        # Run our new advanced pipeline
        results = process_image(image_path)
        
        print(f"[*] Plates Detected: {results['plates_detected']}")
        
        # Re-load image to draw bounding boxes and text
        img = cv2.imread(image_path)
        
        for i, plate in enumerate(results["results"]):
            text = plate['text']
            box = plate['box']
            print(f"  -> Plate {i+1}: '{text}' at {box}")
            
            # Draw green rectangle around the plate
            cv2.rectangle(img, 
                          (box['x'], box['y']), 
                          (box['x']+box['w'], box['y']+box['h']), 
                          (0, 255, 0), 2)
            
            # Draw the extracted text above the rectangle
            cv2.putText(img, text, 
                        (box['x'], max(box['y'] - 10, 10)), 
                        cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 0), 2)
                        
        output_path = 'outputs/predicted_result.jpg'
        cv2.imwrite(output_path, img)
        print(f"[*] Result image saved to {output_path}")
        
        # Optionally show the image window (press any key to close)
        cv2.imshow('ANPR Advanced Results', img)
        cv2.waitKey(0)
        cv2.destroyAllWindows()
            
    except Exception as e:
        print(f"[!] Error processing image: {e}")

if __name__ == "__main__":
    main()
