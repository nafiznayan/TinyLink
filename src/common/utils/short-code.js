import crypto from 'crypto';

const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CODE_LENGTH = 7;

export function generateShortCode(length = CODE_LENGTH) {
  const bytes = crypto.randomBytes(length);
  let shortCode = '';
  for (let i = 0; i < length; i++) {
    shortCode += CHARSET[bytes[i] % 62];
  }
  return shortCode;
}
