import { createHmac } from 'node:crypto';

/** Signatures use their own key, so a signature record can never be replayed as a session. */
export function signatureKey(jwtSecret: string): string {
  return createHmac('sha256', jwtSecret).update('approval-signature').digest('hex');
}
