# ---- Étape 1 : installation des dépendances et compilation ----
FROM node:24-alpine AS build
WORKDIR /app

# Outils de compilation, au cas où un module natif (argon2, sharp) n'a pas de binaire précompilé
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build \
 && npm prune --omit=dev

# ---- Étape 2 : image finale, sans outils de compilation ni dépendances de dev ----
FROM node:24-alpine
WORKDIR /app

RUN apk add --no-cache ffmpeg

ENV NODE_ENV=production

COPY --from=build --chown=node:node /app ./

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
