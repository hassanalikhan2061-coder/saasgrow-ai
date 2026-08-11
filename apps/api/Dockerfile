# apps/api — Railway service.
# No build step: the API runs TypeScript directly through tsx, which is therefore a
# runtime dependency, not a devDependency.

FROM node:20-bookworm-slim

# Baked in rather than set as a Railway variable, so the image cannot accidentally boot
# in development mode against the production database.
ENV NODE_ENV=production
ENV PORT=4000

WORKDIR /app
RUN corepack enable

# Manifests first so the dependency layer survives source-only changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/adapters/package.json packages/adapters/
COPY packages/notifications/package.json packages/notifications/
COPY packages/payload-config/package.json packages/payload-config/

RUN pnpm install --frozen-lockfile --filter @saasgrow/api...

COPY packages/ packages/
COPY apps/api/ apps/api/

EXPOSE 4000
CMD ["pnpm", "--filter", "@saasgrow/api", "start"]
