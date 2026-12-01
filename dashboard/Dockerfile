# Painel Next.js. Contexto: raiz do repositório (o mesmo do backend).
FROM node:22-alpine AS deps
WORKDIR /app
COPY dashboard/package.json dashboard/package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY dashboard/ ./
# As duas URLs entram no build:
#  - BACKEND_URL: para onde o Next repassa /api/* (servidor → servidor, pela rede do compose)
#  - NEXT_PUBLIC_BRIDGE_URL: WebSocket do Arduino, aberto pelo navegador (porta publicada no host)
ARG BACKEND_URL=http://backend:8787
ARG NEXT_PUBLIC_BRIDGE_URL=ws://127.0.0.1:8787
ENV BACKEND_URL=$BACKEND_URL \
    NEXT_PUBLIC_BRIDGE_URL=$NEXT_PUBLIC_BRIDGE_URL \
    NEXT_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
