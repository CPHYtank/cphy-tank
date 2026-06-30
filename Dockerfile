# Dockerfile for CPHY Tank
FROM node:20-alpine

WORKDIR /app

# Copy server package files
COPY server/package*.json ./server/
RUN cd server && npm install --production

# Copy public assets
COPY public/ ./public/

# Copy server code
COPY server/ ./server/

# Copy tests (optional, for health checks)
COPY tests/ ./tests/
COPY jest.config.js .

WORKDIR /app/server

EXPOSE 3000

# Use PORT env var if provided (Render sets this)
ENV PORT=3000
ENV NODE_ENV=staging

CMD ["node", "server.js"]
