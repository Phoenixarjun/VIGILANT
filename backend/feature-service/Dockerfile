# Stage 1: Builder (Compiles dependencies)
FROM python:3.12-slim AS builder
WORKDIR /app

# Install build dependencies if needed (gcc, etc.)
RUN apt-get update && apt-get install -y --no-install-recommends build-essential

# Copy only requirements to cache the dependency layer
COPY requirements.txt .
RUN pip wheel --no-cache-dir --no-deps --wheel-dir /app/wheels -r requirements.txt

# Stage 2: Runner (Lightweight, secure runtime)
FROM python:3.12-slim
WORKDIR /app

# Create a non-root user for security
RUN groupadd -r appgroup && useradd -r -g appgroup appuser

# Copy built wheels from builder
COPY --from=builder /app/wheels /wheels
COPY --from=builder /app/requirements.txt .

# Install packages from wheels
RUN pip install --no-cache /wheels/*

# Copy application code and assign ownership
COPY --chown=appuser:appgroup . .

# Switch to non-root user
USER appuser

# Expose FastAPI port
EXPOSE 8102

# Run the application
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8102"]