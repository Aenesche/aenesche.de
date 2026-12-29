# Kontext ist der Ordner, in dem server/ und shared/ liegen:
#   docker build -t bruchbude -f server/Dockerfile .
FROM node:22-alpine
ENV NODE_ENV=production DATA_DIR=/data PORT=8090
WORKDIR /app
COPY server/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund --no-package-lock && mkdir -p /data && chown node:node /data
COPY shared ./shared
COPY server ./server
USER node
VOLUME /data
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:8090/status').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/server.js"]
