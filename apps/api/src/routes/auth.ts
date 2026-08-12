import {
  createSessionToken,
  magicLinkEmail,
  otpEmail,
} from '@saasgrow/notifications';
import { Router } from 'express';
import { z } from 'zod';

import { markLogin, upsertAccount } from '../lib/accounts';
import { send } from '../lib/email';
import { verifyGoogleCredential } from '../lib/google';
import { badRequest, clientIp, handler, requestCountry } from '../lib/http';
import { issueOtp, verifyOtp } from '../lib/otp';
import { rateLimit } from '../lib/rateLimit';
import { verifyTurnstile } from '../lib/turnstile';

export const authRouter = Router();

const signupContext = z.object({
  signup_source: z.string().max(64).optional(),
  utm_source: z.string().max(128).optional(),
  utm_medium: z.string().max(128).optional(),
  utm_campaign: z.string().max(128).optional(),
});

const otpRequestSchema = signupContext.extend({
  email: z.string().email().max(254),
  turnstile_token: z.string().max(4096).optional(),
});

function secret(): string {
  return process.env.PAYLOAD_SECRET ?? '';
}

authRouter.post(
  '/otp/request',
  handler(async (req, res) => {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) return badRequest(res, 'A valid email address is required.');

    const { email: address, turnstile_token: turnstileToken, ...context } = parsed.data;
    const ip = clientIp(req);

    // Per-IP first: cheapest check, and it is the one that blunts enumeration.
    const perIp = rateLimit(`otp:ip:${ip}`, 10, 15 * 60);
    if (!perIp.allowed) {
      res.status(429).json({ error: 'Too many attempts. Try again shortly.' });
      return;
    }

    const perEmail = rateLimit(`otp:email:${address.toLowerCase()}`, 5, 15 * 60);
    if (!perEmail.allowed) {
      res.status(429).json({ error: 'Too many codes requested for this address.' });
      return;
    }

    if (!(await verifyTurnstile(turnstileToken, ip))) {
      return badRequest(res, 'Human verification failed. Please try again.');
    }

    await upsertAccount(address, { ...context, country: requestCountry(req) });

    const issued = await issueOtp(address);
    if (!issued.ok) {
      res.status(429).json({ error: 'A code was just sent. Check your inbox.' });
      return;
    }

    await send(address, otpEmail(issued.code));

    // Never reveal whether the address already had an account.
    res.json({ ok: true });
  }),
);

authRouter.post(
  '/otp/verify',
  handler(async (req, res) => {
    const parsed = z
      .object({ email: z.string().email().max(254), code: z.string().regex(/^\d{6}$/) })
      .safeParse(req.body);

    if (!parsed.success) return badRequest(res, 'Enter the 6-digit code from your email.');

    const ip = clientIp(req);
    const limited = rateLimit(`otpv:ip:${ip}`, 20, 15 * 60);
    if (!limited.allowed) {
      res.status(429).json({ error: 'Too many attempts. Try again shortly.' });
      return;
    }

    const result = await verifyOtp(parsed.data.email, parsed.data.code);

    if (!result.ok) {
      // One message for every failure mode: distinguishing "expired" from "wrong code"
      // tells an attacker whether an address is in use.
      res.status(400).json({ error: 'That code is not valid. Request a new one.' });
      return;
    }

    res.json({
      token: createSessionToken(parsed.data.email, secret()),
      email: parsed.data.email.toLowerCase(),
    });
  }),
);

authRouter.post(
  '/google',
  handler(async (req, res) => {
    const parsed = signupContext
      .extend({ credential: z.string().min(1).max(8192) })
      .safeParse(req.body);

    if (!parsed.success) return badRequest(res, 'Missing Google credential.');

    const ip = clientIp(req);
    const limited = rateLimit(`google:ip:${ip}`, 20, 15 * 60);
    if (!limited.allowed) {
      res.status(429).json({ error: 'Too many attempts. Try again shortly.' });
      return;
    }

    const { credential, ...context } = parsed.data;
    const identity = await verifyGoogleCredential(credential);

    if (!identity) return badRequest(res, 'Google sign-in could not be verified.');

    // Google has already proven the address, so the account is verified outright — no
    // OTP round trip.
    await upsertAccount(
      identity.email,
      { ...context, country: requestCountry(req) },
      { name: identity.name, avatar_url: identity.picture, verified: true },
    );
    await markLogin(identity.email);

    res.json({ token: createSessionToken(identity.email, secret()), email: identity.email });
  }),
);

authRouter.post(
  '/magic-link/request',
  handler(async (req, res) => {
    const parsed = z.object({ email: z.string().email().max(254) }).safeParse(req.body);
    if (!parsed.success) return badRequest(res, 'A valid email address is required.');

    const ip = clientIp(req);
    const limited = rateLimit(`magic:ip:${ip}`, 10, 15 * 60);
    if (!limited.allowed) {
      res.status(429).json({ error: 'Too many attempts. Try again shortly.' });
      return;
    }

    const address = parsed.data.email.toLowerCase();
    const token = createSessionToken(address, secret());
    const url = `${process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321'}/auth/magic#token=${token}`;

    await send(address, magicLinkEmail(url));

    res.json({ ok: true });
  }),
);
