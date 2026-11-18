FROM oven/bun:1 AS base
WORKDIR /app

# CI sends a Git archive of the exact checked-out commit and its SHA-256.
# Local unbound builds continue to accept a normal Docker build context.
FROM base AS source
COPY . .
ARG FUELWELL_RELEASE_GIT_SHA
ARG FUELWELL_ARCHIVE_SHA256
RUN if [ -n "$FUELWELL_RELEASE_GIT_SHA" ] || [ -n "$FUELWELL_ARCHIVE_SHA256" ]; then \
      test -n "$FUELWELL_RELEASE_GIT_SHA" && test -n "$FUELWELL_ARCHIVE_SHA256" && \
      printf '%s  fuelwell-source.tar\n' "$FUELWELL_ARCHIVE_SHA256" | sha256sum -c - && \
      mkdir /verified && tar -xf fuelwell-source.tar -C /verified && \
      test "$(cat /verified/tools/release/source-commit.txt)" = "$FUELWELL_RELEASE_GIT_SHA"; \
    else mkdir /verified && cp -a /app/. /verified/; fi

# Install dependencies
FROM base AS deps
COPY --from=source /verified/package.json /verified/bun.lock ./
RUN bun install --frozen-lockfile

# Build the app
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=source /verified/ ./
ARG FUELWELL_RELEASE_GIT_SHA

# Next.js inlines NEXT_PUBLIC_* at build time
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY

RUN bun run build

# Production image
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
# Next standalone binds 127.0.0.1 unless HOSTNAME is set; Fly's proxy needs
# the app on 0.0.0.0 or every edge request 503s while the app looks healthy.
ENV HOSTNAME=0.0.0.0
# ARGs are per-stage: without re-declaring here the middleware's runtime
# hasSupabaseConfig() check sees empty env and fails closed with a 503.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 3000
CMD ["bun", "server.js"]
