FROM nginx:1.30-alpine
RUN apk add --no-cache apache2-utils
COPY default.conf.template /etc/nginx/templates/default.conf.template
COPY proxy-common.conf /etc/nginx/proxy-common.conf
COPY 18-access.sh /docker-entrypoint.d/18-access.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/18-access.sh && chmod +x /docker-entrypoint.d/18-access.sh
# envsubst får bara byta ut våra egna variabler, inte nginx egna ($host med flera)
ENV NGINX_ENVSUBST_FILTER="^(PROTO)_"
