import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createEmailProvider, type EmailProvider, type OutboundEmail } from '@saasgrow/adapters';
import type { RenderedEmail } from '@saasgrow/notifications';

/** Outbox lives beside the API source so `apps/api/.outbox` is easy to find and gitignored. */
const OUTBOX_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.outbox');

let provider: EmailProvider | null = null;

export function email(): EmailProvider {
  provider ??= createEmailProvider(process.env, OUTBOX_DIR);
  return provider;
}

/**
 * Sends a rendered template. Note the signature: it takes a recipient and an already
 * rendered email, so there is no seam through which a caller could inject a score into
 * a subject or body.
 */
export async function send(to: string, rendered: RenderedEmail): Promise<void> {
  const message: OutboundEmail = { to, ...rendered };
  await email().send(message);
}
