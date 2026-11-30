// Phones for contact details and payouts (C4; Mohamad 2026-11-29, Q247, Q263, Q266): what people type, checked and
// written in international form, so Call and WhatsApp work from any country.
import { z } from 'zod';

/** A Jordanian mobile number as typed (07X XXX XXXX, 9627…, +9627…, 009627…), in international form; else null. */
export function jordanMobile(text: string): string | null {
  const digits = text.replace(/[\s().-]/g, '');
  const m = /^(?:\+962|00962|962|0)(7[789]\d{7})$/.exec(digits);
  return m ? `+962${m[1]}` : null;
}

/**
 * A phone number in international form (+ and 8–15 digits), from what a person types: spaces, dashes, dots and
 * brackets dropped, "00" read as "+", and a Jordanian mobile written the local way (07…) taken as +962. Null when it
 * isn't a phone number.
 */
export function internationalPhone(text: string): string | null {
  const jordan = jordanMobile(text);
  if (jordan) return jordan;
  const digits = text
    .trim()
    .replace(/[\s().-]/g, '')
    .replace(/^00/, '+');
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** A phone for contact details (the visitor's, Q266; the provider's phone for visitors, Q263), checked and normalised. */
export const ContactPhoneSchema = z
  .string()
  .trim()
  .max(32, 'phone_invalid')
  .transform((text, ctx) => {
    const phone = internationalPhone(text);
    if (phone === null) {
      ctx.addIssue({ code: 'custom', message: 'phone_invalid' });
      return z.NEVER;
    }
    return phone;
  });

/** PUT /account/phone and PUT /account/provider/visitor-phone. */
export const ContactPhoneRequestSchema = z.strictObject({ phone: ContactPhoneSchema });
export type ContactPhoneRequest = z.infer<typeof ContactPhoneRequestSchema>;
