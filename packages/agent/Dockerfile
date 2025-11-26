FROM python:3.11-slim

WORKDIR /app

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv

# Copy dependency files
COPY pyproject.toml uv.lock ./

# Install dependencies
# --frozen: sync exactly from uv.lock
# --no-cache: don't cache packages to save space
RUN uv sync --frozen --no-cache

# Copy source code
COPY . .

# Cloud Run sets PORT environment variable, default to 8000
ENV PORT=8000

# Run the application using uv run to ensure virtual environment is used
CMD ["uv", "run", "main.py"]
