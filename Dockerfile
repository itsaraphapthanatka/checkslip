# ---- build stage ----
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- runtime stage ----
FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
# install production deps only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
# bring in compiled output + static web UI
COPY --from=build /app/dist ./dist
COPY public ./public
# sqlite data dir (mount a volume here to persist)
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server.js"]
