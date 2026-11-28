FROM nginxinc/nginx-unprivileged:alpine

USER root
RUN apk add --no-cache wget
USER nginx

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public/ /usr/share/nginx/html/
COPY shared/ /opt/studyrescue/shared/
