/**
 * Email transport contract.
 *
 * Note what is absent: there is no score field anywhere in this type, and there must
 * never be one. No email may carry a per-tool score — not in the subject, not in the
 * body, not in pre-filled share text. Making the transport incapable of accepting a
 * score is the cheapest place to enforce that.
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
