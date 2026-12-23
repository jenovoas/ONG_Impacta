FROM node:22.24-alpine3.25 AS builder
WORKDIR /app
RUN apk upgrade --no-cache && apk add --no-cache openssl
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npx prisma generate
RUN npm run build

FROM node:22.24-alpine3.25 AS runtime
WORKDIR /app
RUN apk upgrade --no-cache && apk add --no-cache openssl tini \
  && addgroup -S -g 10001 impacta \
  && adduser -S -D -H -u 10001 -G impacta impacta \
  && mkdir -p /data/uploads \
  && chown 10001:10001 /data/uploads \
  && chmod 0750 /data/uploads
ENV NODE_ENV=production
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate && npm cache clean --force \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
       /usr/local/lib/node_modules/corepack /usr/local/bin/corepack \
       /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-v1.22.22 /root/.npm
COPY --from=builder /app/dist ./dist
EXPOSE 3001
USER 10001:10001
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/src/main"]
