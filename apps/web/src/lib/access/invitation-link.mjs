/**
 * Public preview version only; the private activation token stays in the hash.
 * Bump this version when the public share card changes so newly copied invites
 * don't reuse the original unbranded /activate preview URL.
 * @param {string} origin
 * @param {string} token
 */
export const INVITATION_PREVIEW_VERSION='20261125-1';

/** @param {string} origin @param {string} token */
export function buildActivationLink(origin,token){
  if(!/^[0-9a-f]{64}$/.test(token))throw new Error('Invalid activation token');
  const url=new URL('/activate',origin);
  url.searchParams.set('preview',INVITATION_PREVIEW_VERSION);
  url.hash=token;
  return url.toString();
}
