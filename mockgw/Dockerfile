FROM node:24-slim
WORKDIR /app
COPY package.json server.js pdf.js processer.js operaton.js ./
USER node
EXPOSE 8080
CMD ["node", "server.js"]
