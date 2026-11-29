FROM node:24-bookworm-slim
WORKDIR /app/services/whatsapp
RUN npm install -g pnpm@11.19.0
COPY services/whatsapp/package.json services/whatsapp/pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY services/whatsapp/*.mjs ./
COPY backend/whatsapp-protocol.mjs /app/backend/whatsapp-protocol.mjs
RUN mkdir -p /app/data && chown -R node:node /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3080 WHATSAPP_DATA_DIR=/app/data
EXPOSE 3080
CMD ["node","server.mjs"]
