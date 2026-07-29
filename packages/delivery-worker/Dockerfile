FROM node:22-alpine AS builder
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/adapter-whatsapp/package.json packages/adapter-whatsapp/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/delivery-worker/package.json packages/delivery-worker/package.json
RUN --mount=type=secret,id=corporate_ca,required=false,target=/tmp/corporate-ca.crt \
	if [ -f /tmp/corporate-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/corporate-ca.crt; fi; \
	pnpm install --frozen-lockfile
COPY packages/adapter-whatsapp packages/adapter-whatsapp
COPY packages/core packages/core
COPY packages/delivery-worker packages/delivery-worker
RUN pnpm --filter @popapost/delivery-worker build

FROM node:22-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup --system --gid 1001 worker && adduser --system --uid 1001 worker
COPY --from=builder --chown=worker:worker /app/packages/delivery-worker/dist/run-continuous.mjs ./run-continuous.mjs
USER worker
CMD ["node", "run-continuous.mjs"]