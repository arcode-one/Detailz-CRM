FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/build ./build
COPY --from=build /app/dist ./dist
COPY server/schema.sql ./server/schema.sql
USER node
EXPOSE 4173
HEALTHCHECK --interval=10s --timeout=4s --retries=5 CMD node -e "fetch('http://127.0.0.1:4173/api/health').then(res=>process.exit(res.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "build/server/main.js"]
