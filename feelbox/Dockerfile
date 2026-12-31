FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ARG VERSION=dev
ENV APP_VERSION=$VERSION
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV GAME_STATIC=dist
ENV ROLE=lobby
COPY package.json package-lock.json ./
# npm is only needed here, and its own packages carry known flaws.
RUN apk upgrade --no-cache && npm ci --omit=dev \
  && rm -rf /root/.npm /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-game ./dist-game
COPY --from=build /app/server.json ./server.json
COPY server ./server
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.PORT||'8080'; fetch('http://127.0.0.1:'+p+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/start.mjs"]
