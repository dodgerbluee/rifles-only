FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ARG VERSION=dev
LABEL org.opencontainers.image.title="Rifles Only" \
  org.opencontainers.image.source="https://github.com/dodgerbluee/rifles-only" \
  org.opencontainers.image.version="$VERSION" \
  org.opencontainers.image.licenses="PolyForm-Noncommercial-1.0.0"
ENV APP_VERSION=$VERSION
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV GAME_STATIC=dist
ENV ROLE=lobby
COPY package.json package-lock.json ./
# npm is only needed here, and its own packages carry known flaws.
RUN apk upgrade --no-cache && apk add --no-cache su-exec tzdata && npm ci --omit=dev \
  && rm -rf /root/.npm /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-game ./dist-game
COPY --from=build /app/server.json ./server.json
COPY server ./server
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN addgroup -g 10001 app && adduser -D -H -u 10001 -G app app && mkdir -p /data && chown app:app /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.PORT||'8080'; fetch('http://127.0.0.1:'+p+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Starts as root only to hand over older data, then runs as `app`.
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server/start.mjs"]
