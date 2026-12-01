FROM node:24-alpine AS builder
WORKDIR /app
# No git in the image: skip installing the husky hooks during npm ci.
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Optional cookieless analytics: when both are set, the prerender adds the Umami tag.
ARG UMAMI_SCRIPT_URL
ARG UMAMI_WEBSITE_ID
# noindex for throwaway preview stacks (SITE_NOINDEX=1).
ARG SITE_NOINDEX=
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
# The monthly access-log files (nginx.conf); production bind-mounts a host dir owned by uid 101 here.
RUN install -d -o nginx -g nginx -m 750 /var/log/nginx/site
EXPOSE 3000
