# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
RUN npm install -g pnpm@12.14.0
WORKDIR /app

# Dependências completas (inclui as de desenvolvimento: drizzle-kit, tsx...)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Imagem de ferramentas: aplica migrações e cria o admin.
#   docker compose --profile producao run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
FROM deps AS ferramentas
COPY . .
CMD ["pnpm", "db:migrar"]

# Build do Next.js
FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

# Imagem final, só com o servidor standalone
FROM node:24-alpine AS app
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app \
 && mkdir -p /app/arquivos && chown app:app /app/arquivos
COPY --from=builder --chown=app:app /app/.next/standalone ./
COPY --from=builder --chown=app:app /app/.next/static ./.next/static
COPY --from=builder --chown=app:app /app/public ./public
USER app
EXPOSE 3000
CMD ["node", "server.js"]
