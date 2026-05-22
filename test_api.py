import requests

try:
    with open('images/car.jpg', 'rb') as f:
        files = {'file': f}
        response = requests.post('http://127.0.0.1:8000/api/v1/scan-plate', files=files)
        print(response.status_code)
        print(response.json())
except Exception as e:
    print(f"Error: {e}")
