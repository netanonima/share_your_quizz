# ---- Stage 1: Angular build (all languages) ----
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# production = public API, local = API on http://localhost:3000
ARG NG_CONFIGURATION=production
RUN npx ng build --localize --configuration ${NG_CONFIGURATION}

# ---- Stage 2: serve the files with nginx ----
FROM nginx:alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
