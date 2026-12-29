# Builds the static site with Bun and serves it with unprivileged nginx on port 8080.
#   podman build -t crops . && podman run --rm -p 8080:8080 crops

# The output is plain static files, so build once on the native platform for every target.
FROM --platform=$BUILDPLATFORM docker.io/oven/bun:1.4.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM docker.io/nginxinc/nginx-unprivileged:1.30-alpine
COPY container/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
# Docker honours this; Podman only does with `podman build --format docker`.
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
