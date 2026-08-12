import { Resend } from 'resend';

import type { EmailProvider, OutboundEmail } from './types';

export function createResendEmailProvider(apiKey: string, from: string): EmailProvider {
  const resend = new Resend(apiKey);

  return {
    name: 'resend',

    async send(message: OutboundEmail): Promise<{ id: string }> {
      const result = await resend.emails.send({
        from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });

      if (result.error) {
        throw new Error(`resend: ${result.error.message}`);
      }

      return { id: result.data?.id ?? 'unknown' };
    },
  };
}
