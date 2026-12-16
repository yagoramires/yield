# Relay do acesso pelo celular + a página do celular (build do frontend).
#   docker build -f relay/Dockerfile -t yield-relay .   (da raiz do projeto)
#   docker run -p 8787:8787 yield-relay
FROM node:22-slim AS web
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec vite build

FROM oven/bun:1-slim
WORKDIR /relay
COPY relay/server.ts .
COPY --from=web /app/dist ./dist
ENV YIELD_DIST=/relay/dist PORT=8787
EXPOSE 8787
CMD ["bun", "server.ts"]
