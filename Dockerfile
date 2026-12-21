# syntax=docker/dockerfile:1
FROM node:26-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.11.2 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_MAIN_TENANT_KEY=main
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_AUTH_URL
ARG NEXT_PUBLIC_PLATFORM_BASE_DOMAIN
ARG NEXT_PUBLIC_APP_URL
# The rest of .env.example, each optional.
ARG NEXT_PUBLIC_IBL_PLATFORM
ARG NEXT_PUBLIC_OS_URL
ARG NEXT_PUBLIC_SIS_URL
ARG NEXT_PUBLIC_TAURI_CUSTOM_SCHEME
ARG NEXT_PUBLIC_DEFAULT_AGENT_ID
ARG NEXT_PUBLIC_AGENT_TURNS
ARG NEXT_PUBLIC_DEFAULT_CURRENCY
ARG NEXT_PUBLIC_ENABLE_RBAC
ARG NEXT_PUBLIC_SUPPORT_EMAIL
ARG NEXT_PUBLIC_APIFY_MCP_URL
ARG NEXT_PUBLIC_FIRECRAWL_MCP_URL
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S nextjs && adduser -S nextjs -G nextjs
COPY --from=build --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nextjs /app/public ./public
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
