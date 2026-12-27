FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/core/package.json ./packages/core/package.json
COPY apps/api/package.json ./apps/api/package.json

RUN npm ci --omit=dev --workspace=@bksc/core --workspace=@bksc/api

COPY packages/core ./packages/core
COPY apps/api ./apps/api

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["node", "apps/api/src/server.js"]
