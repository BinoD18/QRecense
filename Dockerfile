FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-fra && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV PORT=10000 PYTHONUNBUFFERED=1
# 1 processus + 4 threads : SQLite reste sans conflit d'écriture
CMD gunicorn -w 1 --threads 4 -t 120 -b 0.0.0.0:$PORT app:app
