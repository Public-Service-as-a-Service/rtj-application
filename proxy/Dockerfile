# Ingången i utveckling, med lösningsbilden på /losningsbild. Bilden ritas ur koden, så bygget görs från repots rot:
#   docker build -f proxy/Dockerfile .
# Docker ritar bara om den när någon av filerna i Dockerfile.dockerignore har ändrats.
FROM python:3.14-alpine AS bild
WORKDIR /repo
COPY . .
RUN python3 losningsbild/losningsbild.py

FROM nginx:1.30-alpine
RUN apk add --no-cache apache2-utils
COPY proxy/default.conf.template /etc/nginx/templates/default.conf.template
COPY proxy/proxy-common.conf /etc/nginx/proxy-common.conf
COPY proxy/18-access.sh /docker-entrypoint.d/18-access.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/18-access.sh && chmod +x /docker-entrypoint.d/18-access.sh
# envsubst får bara byta ut våra egna variabler, inte nginx egna ($host med flera)
ENV NGINX_ENVSUBST_FILTER="^(PROTO)_"
COPY --from=bild /repo/losningsbild/losningsbild.html /usr/share/nginx/html/losningsbild.html
