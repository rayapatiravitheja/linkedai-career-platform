# ================================================================
#  server/Dockerfile
#  Production Debian-based Container for Playwright & Express Engine
# ================================================================

FROM node:24-bookworm-slim AS base

ENV NODE_ENV=production
ENV PORT=5000
ENV HEADLESS=true
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app

# Copy dependency manifests first for layer caching
COPY package*.json ./

# Production dependency installation & bundled Playwright Chromium + OS deps
RUN npm ci --only=production && \
    npx playwright install chromium --with-deps && \
    rm -rf /var/lib/apt/lists/*

# Copy server application code (secrets/session state excluded via .dockerignore)
COPY . .

# Ensure writable runtime storage directories exist
RUN mkdir -p storage/audio storage/resumes storage/screenshots storage/sessions storage/uploads storage/media

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Start server
CMD ["node", "server.js"]
