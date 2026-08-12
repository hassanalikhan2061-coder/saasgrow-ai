import config from '@saasgrow/payload-config';
import { getPayload, type BasePayload } from 'payload';

/**
 * Local Payload instance.
 *
 * The API talks to the database through Payload rather than raw SQL so that collection
 * hooks fire — in particular the link-policy hook, which is what keeps a dofollow link
 * something a maker has to earn. Bypassing Payload with a direct UPDATE would silently
 * skip it.
 */

let instance: Promise<BasePayload> | null = null;

export function db(): Promise<BasePayload> {
  instance ??= getPayload({ config });
  return instance;
}
