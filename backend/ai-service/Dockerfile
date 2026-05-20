# ==========================================
# Stage 1: Builder
# ==========================================
FROM python:3.12-slim AS builder

WORKDIR /build

# Create virtual environment to isolate dependencies
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH" \
    PIP_NO_CACHE_DIR=0 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Copy requirements file first to leverage Docker layer caching
COPY requirements.txt .

# Install python dependencies using BuildKit cache mount for ultra-fast subsequent builds
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --upgrade pip && \
    pip install -r requirements.txt

# ==========================================
# Stage 2: Runner (Enterprise Hardened)
# ==========================================
FROM python:3.12-slim AS runner

# Set secure execution and Python optimization environment variables
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONFAULTHANDLER=1 \
    PYTHONHASHSEED=random \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# Install only essential tools (curl is required for the health check)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy virtual environment from builder stage
COPY --from=builder /opt/venv /opt/venv

# Create a highly-secure non-privileged user and group (no login shell for maximum safety)
RUN groupadd -g 10001 appgroup && \
    useradd -u 10001 -g appgroup -s /usr/sbin/nologin -M -d /app appuser

# Copy application source code and adjust ownership
COPY --chown=appuser:appgroup app/ ./app/

# Switch to the non-root user
USER appuser

# Expose microservice port
EXPOSE 8107

# Healthcheck for platform reliability
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:8107/health || exit 1

# Launch the FastAPI app with Uvicorn
ENTRYPOINT ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8107"]

