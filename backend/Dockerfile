FROM python:3.11-slim

LABEL maintainer="BSL Team" \
      description="Black Soldier Farm – FastAPI Backend"

# ── System dependencies (curl needed for healthcheck in docker-compose) ──
RUN apt-get update && apt-get install -y --no-install-recommends \
        curl \
        gcc \
        build-essential \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Layer-cached dependency install
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
