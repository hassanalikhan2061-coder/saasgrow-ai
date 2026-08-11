/**
 * The real config lives in @saasgrow/payload-config so the API can import the same
 * collection definitions. This file exists only because Payload's Next integration
 * resolves the config through the `@payload-config` path alias.
 */
export { default } from '@saasgrow/payload-config';
