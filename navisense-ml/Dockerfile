FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y gcc g++ libpq-dev && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py backbone.py geolocation_model.py geocells.py architectural_matcher.py enhanced_ocr.py navisense_v3.py retrieval_calibration.py gcs_storage.py ./
# Fail the build (not the deploy) if a local module is missing. Importing geolocation_model
# pulls in geocells and gcs_storage; retrieval_calibration is the calibration module.
RUN python -c "import geocells, gcs_storage, geolocation_model, retrieval_calibration; from enhanced_ocr import EnhancedOCR; o=EnhancedOCR(); assert o.extract_addresses('123 Main Street') == ['123 Main Street']; assert o.extract_phone_numbers('(555) 123-4567') == ['(555) 123-4567']"

ENV PORT=8080

CMD exec uvicorn app:app --host 0.0.0.0 --port ${PORT} --workers 1
