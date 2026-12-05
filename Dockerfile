# --- Stage 1: Base Workspace Dependencies & Prisma ---
FROM node:20-alpine AS deps

RUN apk add --no-cache openssl libc6-compat git

WORKDIR /app

# Copy workspace configuration
COPY package.json package-lock.json tsconfig.base.json turbo.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
COPY billing/package.json ./billing/
COPY database/package.json ./database/
COPY packages/config/package.json ./packages/config/
COPY packages/docker/package.json ./packages/docker/
COPY packages/logger/package.json ./packages/logger/
COPY packages/redis/package.json ./packages/redis/
COPY packages/types/package.json ./packages/types/

# Install dependencies cleanly using lockfile
RUN npm ci

# Copy source code and generate Prisma Client once
COPY . .
RUN cd database && npx prisma generate

# --- Stage 1a: API Builder ---
FROM deps AS api-builder
RUN npx turbo run build --no-daemon --filter=@codehost/api

# --- Stage 1b: Web Builder ---
FROM deps AS web-builder
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_RAZORPAY_KEY_ID
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_RAZORPAY_KEY_ID=${NEXT_PUBLIC_RAZORPAY_KEY_ID}
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY}
RUN npx turbo run build --no-daemon --filter=web

# --- Stage 2: API Runner ---
FROM node:20-alpine AS api

RUN apk add --no-cache openssl libc6-compat git docker-cli

WORKDIR /app

ENV NODE_ENV=production
ENV HOME=/tmp

# Install only production dependencies
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
COPY billing/package.json ./billing/
COPY database/package.json ./database/
COPY packages/config/package.json ./packages/config/
COPY packages/docker/package.json ./packages/docker/
COPY packages/logger/package.json ./packages/logger/
COPY packages/redis/package.json ./packages/redis/
COPY packages/types/package.json ./packages/types/

RUN npm ci --omit=dev

# Copy built assets and prisma client
COPY --from=api-builder /app/backend/dist ./backend/dist
COPY --from=api-builder /app/packages/config/dist ./packages/config/dist
COPY --from=api-builder /app/database/dist ./database/dist
COPY --from=api-builder /app/database/prisma ./database/prisma
COPY --from=api-builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=api-builder /app/packages/docker/dist ./packages/docker/dist
COPY --from=api-builder /app/packages/logger/dist ./packages/logger/dist
COPY --from=api-builder /app/packages/redis/dist ./packages/redis/dist
COPY --from=api-builder /app/packages/types/dist ./packages/types/dist

EXPOSE 4000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy --schema=./database/prisma/schema.prisma && exec node backend/dist/index.js"]

# --- Stage 3: Web Runner ---
FROM node:20-alpine AS web

RUN apk add --no-cache fontconfig font-dejavu font-liberation font-inter

WORKDIR /app
ENV NODE_ENV=production
ENV HOME=/tmp

# Next.js standalone setup
COPY --from=web-builder /app/frontend/public ./frontend/public
COPY --from=web-builder /app/frontend/.next/standalone ./
COPY --from=web-builder /app/frontend/.next/static ./frontend/.next/static

# Ensure Next.js cache directory exists and is writable by non-root PUID/PGID users
RUN mkdir -p /app/frontend/.next/cache && \
    chown -R node:node /app/frontend/.next && \
    chmod -R 775 /app/frontend/.next && \
    chmod -R 1777 /app/frontend/.next/cache

EXPOSE 3000
CMD ["node", "frontend/server.js"]
