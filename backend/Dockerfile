FROM python:3.11-slim

# GDAL dependencies for geopandas/fiona
RUN apt-get update && apt-get install -y \
    gdal-bin libgdal-dev gcc g++ git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps first (cached layer)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download sentence-transformers model so startup is fast
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"

# Copy application code
COPY . .

# HuggingFace Spaces runs as non-root user
RUN useradd -m -u 1000 user
RUN chown -R user:user /app
USER user

# HuggingFace Spaces requires port 7860
EXPOSE 7860

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
