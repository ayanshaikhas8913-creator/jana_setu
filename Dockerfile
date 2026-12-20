FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY . .
ENV INTERNAL_API=http://api:4310
RUN npm run check && npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build --chown=node:node /app /app
ENV NODE_ENV=production CONTAINER=1 NEXT_TELEMETRY_DISABLED=1 INTERNAL_API=http://api:4310
USER node
CMD ["npm","run","api"]
