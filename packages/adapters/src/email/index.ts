import { resolveEmailProvider } from '../env';
import { createLogEmailProvider } from './log';
import { createResendEmailProvider } from './resend';
import type { EmailProvider } from './types';

export * from './types';
export { createLogEmailProvider } from './log';
export { createResendEmailProvider } from './resend';

export const DEFAULT_OUTBOX_DIR = '.outbox';

export function createEmailProvider(
  env: NodeJS.ProcessEnv = process.env,
  outboxDir: string = DEFAULT_OUTBOX_DIR,
): EmailProvider {
  if (resolveEmailProvider(env) === 'resend') {
    return createResendEmailProvider(
      env.EMAIL_API_KEY as string,
      env.EMAIL_FROM || 'saasgrow.ai <hello@saasgrow.ai>',
    );
  }
  return createLogEmailProvider(outboxDir);
}
