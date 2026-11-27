/**
 * Redaction token shape, mirrored from shared/redaction/rules.json "tokenRegex" (a test keeps
 * them in step). Used only to highlight tokens in previews; never to restore values.
 */
export const TOKEN_SOURCE =
  '\\[(PERSON|PRIVATE|EMAIL|PHONE|ID|URL|DOB|CARD|IBAN|ADDRESS)_([0-9]+)\\]';

const SPLIT = /(\[(?:PERSON|PRIVATE|EMAIL|PHONE|ID|URL|DOB|CARD|IBAN|ADDRESS)_[0-9]+\])/;
const IS_TOKEN = /^\[(?:PERSON|PRIVATE|EMAIL|PHONE|ID|URL|DOB|CARD|IBAN|ADDRESS)_[0-9]+\]$/;

export interface TextPart {
  text: string;
  token: boolean;
}

export function splitRedactionTokens(text: string): TextPart[] {
  return text
    .split(SPLIT)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, token: IS_TOKEN.test(part) }));
}
