# ---- Stage 1: install dependencies and compile ----
FROM node:24-alpine AS build
WORKDIR /app

# Build tools, in case a native module (argon2, sharp) has no prebuilt binary
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build \
 && npm prune --omit=dev

# ---- Stage 2: final image, without build tools or dev dependencies ----
FROM node:24-alpine
WORKDIR /app

RUN apk add --no-cache ffmpeg

ENV NODE_ENV=production

COPY --from=build --chown=node:node /app ./

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
