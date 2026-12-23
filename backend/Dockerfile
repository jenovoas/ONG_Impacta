FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npx prisma generate
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
RUN apk add --no-cache openssl tini \
  && addgroup -S -g 10001 impacta \
  && adduser -S -D -H -u 10001 -G impacta impacta
ENV NODE_ENV=production
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate && npm cache clean --force
COPY --from=builder /app/dist ./dist
EXPOSE 3001
USER 10001:10001
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/src/main"]
