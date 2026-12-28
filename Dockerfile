# The production image. `app` runs WellTalk; `tools` migrates and creates the first Director. See docs/HOSTING.md.
FROM node:22-bookworm-slim AS source
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

FROM source AS build
# No setting is needed to build, and none is in the image.
RUN STANDALONE=1 npm run build

FROM source AS tools
ENV NODE_ENV=production
USER node
CMD ["node", "-e", "console.log('Use: npm run db:migrate, or npm run director:create -- --name ... --email ... --institute ...')"]

FROM node:22-bookworm-slim AS app
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# The only place it may write. A volume put here takes over this owner.
RUN mkdir -m 700 /files && chown node:node /files
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=4 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
