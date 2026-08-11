/**
 * Email transport contract.
 *
 * Implementations land in phase 2 (resend.ts + log.ts). The log provider writes each
 * rendered message as HTML into an outbox directory — that is the local OTP path.
 *
 * Note what is absent: there is no score field anywhere in this type, and there must
 * never be one. No email may carry a per-tool score in its subject, body, or
 * pre-filled share text.
 */

export type OutboundEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type EmailProvider = {
  readonly name: 'resend' | 'log';
  send(message: OutboundEmail): Promise<{ id: string }>;
};
