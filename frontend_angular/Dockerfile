# ---- Étape 1 : build Angular (toutes les langues) ----
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# production = API publique, local = API sur http://localhost:3000
ARG NG_CONFIGURATION=production
RUN npx ng build --localize --configuration ${NG_CONFIGURATION}

# ---- Étape 2 : servir les fichiers avec nginx ----
FROM nginx:alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
