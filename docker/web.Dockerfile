# Web app only (React + nginx gateway), used by docker compose and deploy/k8s.
# Build from the repo root:  docker build -f docker/web.Dockerfile -t sarvaikam-frontend .
FROM node:24-alpine3.24 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json postcss.config.js tailwind.config.js tokens.preset.js design-tokens.json .env.development ./
COPY scripts ./scripts
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginx:1.27-alpine
# The nginx image fills ${PROGRESS_UPSTREAM} in templates when the container starts; nginx's own $variables stay.
COPY docker/web-nginx.conf /etc/nginx/templates/default.conf.template
ENV PROGRESS_UPSTREAM=http://core:8084
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
