# Startsidan för Räddningstjänsten Medelpad: statiska sidor från public/ (byggs med bygg.py).
FROM nginx:1.30-alpine
# Vid start byts bara PUBLIC_URL ut, inte nginx egna variabler ($uri med flera)
ENV NGINX_ENVSUBST_FILTER="^PUBLIC_URL$"
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY public /usr/share/nginx/html
