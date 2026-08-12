import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { EmailProvider, OutboundEmail } from './types';

/**
 * Local outbox provider — the zero-credential default.
 *
 * Writes each rendered message to disk as an HTML file instead of sending it. This is
 * how a local OTP code is read during development: open the newest file in the outbox
 * directory. The plain-text part is embedded in a comment so both renderings can be
 * checked from the one file.
 *
 * Filenames sort chronologically and carry the recipient, so `ls` alone answers "did
 * the email I expected actually get sent, and to whom?".
 */
export function createLogEmailProvider(outboxDir: string): EmailProvider {
  return {
    name: 'log',

    async send(message: OutboundEmail): Promise<{ id: string }> {
      await mkdir(outboxDir, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const safeRecipient = message.to.replace(/[^a-z0-9@._-]/gi, '_');
      const id = `${timestamp}__${safeRecipient}`;
      const file = path.join(outboxDir, `${id}.html`);

      const document = [
        '<!doctype html>',
        '<meta charset="utf-8">',
        `<title>${message.subject}</title>`,
        '<!--',
        `  to: ${message.to}`,
        `  subject: ${message.subject}`,
        '',
        '  text/plain version:',
        message.text.replace(/--/g, '- -'),
        '-->',
        `<p style="font:12px monospace;color:#8a8a80">to: ${message.to} — ${message.subject}</p>`,
        '<hr>',
        message.html,
      ].join('\n');

      await writeFile(file, document, 'utf8');
      console.log(`[email:log] wrote ${file}`);

      return { id };
    },
  };
}
