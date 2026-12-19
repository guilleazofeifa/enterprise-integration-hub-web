# Build the Angular app, then serve the static files with nginx (unprivileged, port 8080 inside the container).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY angular.json tsconfig*.json ./
COPY public ./public
COPY src ./src
RUN npx ng build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY headers.inc /etc/nginx/headers.inc
COPY --from=build /app/dist/enterprise-integration-hub-web/browser /usr/share/nginx/html
EXPOSE 8080
