# Startsidan för Räddningstjänsten Medelpad: statiska sidor från public/ (byggs med bygg.py).
# Lösningsbilden ritas här, ur koden, så att den stämmer efter varje bygge. Byggs därför från repots rot:
#   docker build -f infosida/Dockerfile .
# Docker ritar bara om den när någon av filerna i Dockerfile.dockerignore har ändrats.
FROM python:3.14-alpine AS bild
WORKDIR /repo
COPY . .
RUN python3 infosida/losningsbild.py

FROM nginx:1.30-alpine
# Vid start byts bara PUBLIC_URL ut, inte nginx egna variabler ($uri med flera)
ENV NGINX_ENVSUBST_FILTER="^PUBLIC_URL$"
COPY infosida/nginx.conf /etc/nginx/templates/default.conf.template
COPY infosida/public /usr/share/nginx/html
COPY --from=bild /repo/infosida/public/losningsbild.html /usr/share/nginx/html/losningsbild.html
