import { s3Storage } from '@payloadcms/storage-s3';

/**
 * Cloudflare R2 media storage.
 *
 * The plugin is ALWAYS registered — its `enabled` flag is what turns it off, never a
 * conditional in the plugins array. Payload's generated importMap is built from the
 * registered plugin set; dropping a plugin drops its client components from the map,
 * and a missing client component blanks the ENTIRE admin panel, login screen included.
 * Placeholder credentials keep the shape valid while disabled.
 */
export function buildStoragePlugin() {
  const bucket = process.env.R2_BUCKET;
  const accountId = process.env.R2_ACCOUNT_ID;

  return s3Storage({
    enabled: Boolean(bucket && accountId),
    collections: {
      media: true,
    },
    bucket: bucket || 'saasgrow-placeholder',
    config: {
      region: 'auto',
      endpoint: accountId
        ? `https://${accountId}.r2.cloudflarestorage.com`
        : 'https://placeholder.r2.cloudflarestorage.com',
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || 'placeholder',
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || 'placeholder',
      },
    },
  });
}
