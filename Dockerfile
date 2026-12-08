# Samurai Source API — Node.js + Express, no build step.
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3333

WORKDIR /app

# Dependencies first, so this layer is cached until they change.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY index.js ./
COPY src ./src

# Run as the unprivileged user that ships with the Node image.
USER node

EXPOSE 3333

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD wget -qO- http://127.0.0.1:3333/types > /dev/null || exit 1

CMD ["node", "index.js"]
