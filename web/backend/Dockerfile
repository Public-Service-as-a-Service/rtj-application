# Byggs från repots rot, eftersom förbundets fil i mappen forbund ska med:
#   docker build -f web/backend/Dockerfile .

# Install dependencies only when needed
FROM node:24-slim AS deps
RUN npm install -g --force yarn@1.22.22
WORKDIR /app
COPY web/backend/package.json web/backend/yarn.lock* ./
RUN yarn install --frozen-lockfile

# Build the source
FROM node:24-slim AS builder
RUN npm install -g --force yarn@1.22.22
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY web/backend .
RUN yarn build

# Production runner
FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nodejs

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY forbund ./forbund
ENV FORBUND_KATALOG=/app/forbund

# Anläggningsregistret (prototyp) sparas på volymen /data, som måste vara skrivbar för nodejs.
RUN mkdir -p /data && chown nodejs:nodejs /data

USER nodejs

EXPOSE 3000
ENV PORT=3000

CMD ["node", "./dist/server.js"]
