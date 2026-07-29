FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/adapter-whatsapp/package.json packages/adapter-whatsapp/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN --mount=type=secret,id=corporate_ca,required=false,target=/tmp/corporate-ca.crt \
	if [ -f /tmp/corporate-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/corporate-ca.crt; fi; \
	pnpm install --frozen-lockfile

FROM base AS builder
ENV NEXT_OUTPUT_MODE=standalone
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=dependencies /app/packages/adapter-whatsapp/node_modules ./packages/adapter-whatsapp/node_modules
COPY --from=dependencies /app/packages/core/node_modules ./packages/core/node_modules
COPY --from=dependencies /app/packages/ui/node_modules ./packages/ui/node_modules
COPY . .
RUN --mount=type=secret,id=corporate_ca,required=false,target=/tmp/corporate-ca.crt \
	if [ -f /tmp/corporate-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/corporate-ca.crt; fi; \
	pnpm --filter @popapost/web build

FROM node:22-alpine AS runner
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "apps/web/server.js"]