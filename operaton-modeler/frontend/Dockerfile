# Multi-stage Next.js build using the `output: 'standalone'` mode configured
# in next.config.js. The runner stage ships only the trimmed-down server
# bundle — full node_modules stays in the builder stage.

# ---- Dependencies ---------------------------------------------------------
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

# ---- Builder --------------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app

# NEXT_PUBLIC_* vars are inlined into the bundle at `next build` time, so
# they must be present during the build stage. The compose file passes these
# as build args. NEXT_PUBLIC_API_URL points at the BFF (e.g.
# http://localhost:3001/api) — MUNICIPALITY_ID lives on the BFF.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Workshop variant: skip the SAML login gate when the SPA talks directly to
# api-service-operaton instead of the BFF. Default empty = auth on.
ARG NEXT_PUBLIC_NO_AUTH
ENV NEXT_PUBLIC_NO_AUTH=$NEXT_PUBLIC_NO_AUTH
# Workshop variant: address the engine directly with /{municipalityId}/* paths
# instead of the BFF's /operaton/* proxy. Requires NEXT_PUBLIC_MUNICIPALITY_ID
# to be set when NO_BFF is true.
ARG NEXT_PUBLIC_NO_BFF
ENV NEXT_PUBLIC_NO_BFF=$NEXT_PUBLIC_NO_BFF
ARG NEXT_PUBLIC_MUNICIPALITY_ID
ENV NEXT_PUBLIC_MUNICIPALITY_ID=$NEXT_PUBLIC_MUNICIPALITY_ID

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
RUN yarn build

# ---- Runner ---------------------------------------------------------------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs \
	&& adduser --system --uid 1001 nextjs

# Copy the standalone server output and static assets. The `standalone`
# directory contains a minimal server.js + the node_modules it actually needs.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]
