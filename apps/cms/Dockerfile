# apps/cms — Railway service.
# Migrations apply on boot, so a deploy and a schema change are one atomic event.

FROM node:20-bookworm-slim

WORKDIR /app
RUN corepack enable

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/cms/package.json apps/cms/
COPY packages/payload-config/package.json packages/payload-config/
COPY packages/adapters/package.json packages/adapters/
COPY packages/notifications/package.json packages/notifications/

# Build needs devDependencies, so NODE_ENV stays unset until after the build.
RUN pnpm install --frozen-lockfile --filter @saasgrow/cms...

COPY packages/ packages/
COPY apps/cms/ apps/cms/

# `payload generate:importmap` MUST precede `next build`. Without it the generated
# import map misses client components and the whole admin renders blank.
RUN pnpm --filter @saasgrow/cms build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# ⚠️ A failed build here leaves Railway serving the previous image while the deploy
# still reports SUCCESS. Verify every cms deploy against the DATABASE — check for the
# expected payload_migrations row — not against deploy status.
CMD ["sh", "-c", "pnpm --filter @saasgrow/cms migrate && pnpm --filter @saasgrow/cms start"]
