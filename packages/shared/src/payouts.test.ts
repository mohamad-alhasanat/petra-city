import { describe, expect, it } from 'vitest';
import {
  PayoutDetailsRequestSchema,
  contactsCloseAt,
  contactsOpenAt,
  contactsShown,
  duePayoutOf,
  ibanValid,
  moneyStateOf,
  nextMonth,
  nextPayout,
  normalIban,
  payoutDayOf,
  payoutDetailsOf,
  payoutEnding,
  payoutOfService,
  serviceEndOf,
} from './payouts.ts';
import type { MoneyFacts } from './payouts.ts';
import { ContactPhoneRequestSchema, internationalPhone, jordanMobile } from './phones.ts';

describe('the payout calendar (Q246, Q250, Q251)', () => {
  it('pays on the 22nd, or on the next Sunday when the 22nd is a Friday or Saturday', () => {
    expect(payoutDayOf('2026-12')).toBe('2026-12-22'); // a Tuesday
    expect(payoutDayOf('2027-01')).toBe('2027-01-24'); // the 22nd is a Friday
    expect(payoutDayOf('2027-05')).toBe('2027-05-23'); // the 22nd is a Saturday
    expect(payoutDayOf('2026-11')).toBe('2026-11-22'); // a Sunday stays
  });

  it('turns the year', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(nextMonth('2027-01')).toBe('2027-02');
  });

  it('pays a service that started by the 20th that month, a later one the next month', () => {
    expect(payoutOfService('2026-12-20')).toEqual({ payout_day: '2026-12-22', last_service_day: '2026-12-20' });
    expect(payoutOfService('2026-12-21')).toEqual({ payout_day: '2027-01-24', last_service_day: '2027-01-20' });
    expect(payoutOfService('2027-01-05')).toEqual({ payout_day: '2027-01-24', last_service_day: '2027-01-20' });
    // Mohamad's example: a service on 6 Apr is paid on 22 Apr.
    expect(payoutOfService('2027-04-06').payout_day).toBe('2027-04-22');
  });

  it('gives the next payout on or after today', () => {
    expect(nextPayout('2026-12-22').payout_day).toBe('2026-12-22');
    expect(nextPayout('2026-12-23').payout_day).toBe('2027-01-24');
    expect(nextPayout('2027-01-23').payout_day).toBe('2027-01-24');
    expect(nextPayout('2027-01-25').payout_day).toBe('2027-02-22');
  });

  it('moves a service its payout missed (under 20 JOD, no details yet) to the next one', () => {
    expect(duePayoutOf('2026-12-10', '2026-12-15').payout_day).toBe('2026-12-22');
    expect(duePayoutOf('2026-12-10', '2026-12-23').payout_day).toBe('2027-01-24');
  });
});

describe("a booking's money", () => {
  const at = new Date('2026-12-22T09:00:00+03:00');
  const base: MoneyFacts = {
    status: 'confirmed',
    refund: null,
    starts_at: '2026-12-10T12:00:00+03:00',
    payout_id: null,
    paid_fils: 120_000,
    refunded_fils: 0,
  };

  it('is held until the service starts, then due', () => {
    expect(moneyStateOf({ ...base, starts_at: '2027-01-18T18:30:00+03:00' }, at)).toBe('held');
    expect(moneyStateOf(base, at)).toBe('due');
    expect(moneyStateOf({ ...base, status: 'checked_in' }, at)).toBe('due');
  });

  it('keeps a late cancellation for the provider (Q267, Q268)', () => {
    expect(moneyStateOf({ ...base, status: 'cancelled', refund: 'none' }, at)).toBe('due');
  });

  it('pays nothing for a refunded booking, and marks one whose refund has not gone through', () => {
    expect(moneyStateOf({ ...base, status: 'cancelled', refund: 'full', refunded_fils: 120_000 }, at)).toBe('refunded');
    expect(moneyStateOf({ ...base, status: 'declined', refunded_fils: 120_000 }, at)).toBe('refunded');
    expect(moneyStateOf({ ...base, status: 'expired', refunded_fils: 0 }, at)).toBe('refund_due');
  });

  it('is paid once in a payout, and has no money when nothing was paid', () => {
    expect(moneyStateOf({ ...base, payout_id: 'p1' }, at)).toBe('paid');
    expect(moneyStateOf({ ...base, status: 'unpaid', paid_fils: 0 }, at)).toBeNull();
    expect(moneyStateOf({ ...base, status: 'paying', paid_fils: 0 }, at)).toBeNull();
  });
});

describe('contact details (Q262–Q266)', () => {
  const start = new Date('2027-01-18T18:30:00+03:00');

  it('open when the free cancellation ends', () => {
    const open = contactsOpenAt('free_24h', start, new Date('2027-01-01T10:00:00+03:00'));
    expect(open.toISOString()).toBe(new Date('2027-01-17T18:30:00+03:00').toISOString());
    expect(contactsOpenAt('free_7d', start, new Date('2027-01-01T10:00:00+03:00')).toISOString()).toBe(
      new Date('2027-01-11T18:30:00+03:00').toISOString(),
    );
  });

  it('open at confirmation when non-refundable, or confirmed after the free cancellation ended', () => {
    const confirmed = new Date('2027-01-18T08:00:00+03:00');
    expect(contactsOpenAt('non_refundable', start, new Date('2027-01-01T10:00:00+03:00')).toISOString()).toBe(
      new Date('2027-01-01T10:00:00+03:00').toISOString(),
    );
    expect(contactsOpenAt('free_24h', start, confirmed).toISOString()).toBe(confirmed.toISOString());
  });

  it('close 3 days after the service ends', () => {
    expect(contactsCloseAt(new Date('2027-01-18T21:30:00+03:00')).toISOString()).toBe(
      new Date('2027-01-21T21:30:00+03:00').toISOString(),
    );
    expect(serviceEndOf(start, null, 180).toISOString()).toBe(new Date('2027-01-18T21:30:00+03:00').toISOString());
    expect(serviceEndOf(start, null, null).toISOString()).toBe(start.toISOString());
    const checkOut = new Date('2027-01-21T11:00:00+03:00');
    expect(serviceEndOf(start, checkOut, 180).toISOString()).toBe(checkOut.toISOString());
  });

  it('show only on a confirmed booking, between open and close; never on a cancelled one (Q264)', () => {
    const b = {
      status: 'confirmed' as const,
      contacts_open_at: '2027-01-17T15:30:00.000Z',
      contacts_close_at: '2027-01-21T18:30:00.000Z',
    };
    expect(contactsShown(b, new Date('2027-01-17T15:00:00Z'))).toBe(false);
    expect(contactsShown(b, new Date('2027-01-17T16:00:00Z'))).toBe(true);
    expect(contactsShown({ ...b, status: 'checked_in' }, new Date('2027-01-18T16:00:00Z'))).toBe(true);
    expect(contactsShown(b, new Date('2027-01-21T18:30:00Z'))).toBe(false);
    expect(contactsShown({ ...b, status: 'cancelled' }, new Date('2027-01-18T10:00:00Z'))).toBe(false);
    expect(contactsShown({ ...b, status: 'waiting' }, new Date('2027-01-18T10:00:00Z'))).toBe(false);
    expect(contactsShown({ ...b, contacts_open_at: null }, new Date('2027-01-18T10:00:00Z'))).toBe(false);
  });
});

describe('phones', () => {
  it('reads Jordanian mobiles written every usual way', () => {
    expect(jordanMobile('079 000 0000')).toBe('+962790000000');
    expect(jordanMobile('+962 79 000 0000')).toBe('+962790000000');
    expect(jordanMobile('00962-77-123-4567')).toBe('+962771234567');
    expect(jordanMobile('962781234567')).toBe('+962781234567');
    expect(jordanMobile('06 123 4567')).toBeNull(); // a landline
    expect(jordanMobile('0761234567')).toBeNull();
  });

  it('reads international numbers, and refuses what is not one', () => {
    expect(internationalPhone('+44 7700 900123')).toBe('+447700900123');
    expect(internationalPhone('0044 (7700) 900-123')).toBe('+447700900123');
    expect(internationalPhone('0790000000')).toBe('+962790000000');
    expect(internationalPhone('12345')).toBeNull();
    expect(internationalPhone('+0 123 456 789')).toBeNull();
    expect(internationalPhone('call me')).toBeNull();
  });

  it('checks a contact phone and gives it back in international form', () => {
    expect(ContactPhoneRequestSchema.parse({ phone: ' +44 7700 900123 ' })).toEqual({ phone: '+447700900123' });
    expect(ContactPhoneRequestSchema.safeParse({ phone: '123' }).error?.issues[0]?.message).toBe('phone_invalid');
  });
});

describe('payout details (Q247)', () => {
  it("checks a Jordanian IBAN's check digits", () => {
    expect(ibanValid(normalIban('JO94 CBJO 0010 0000 0000 0131 0003 02'))).toBe(true);
    expect(ibanValid(normalIban('JO94 CBJO 0010 0000 0000 0131 0003 20'))).toBe(false); // two digits swapped
    expect(ibanValid('JO94CBJO001000000000013100030')).toBe(false); // too short
    expect(ibanValid('GB29NWBK60161331926819')).toBe(false); // a valid IBAN, not a Jordanian one
  });

  it('takes one of the three ways, normalised, and keeps the password out of what is sealed', () => {
    const iban = PayoutDetailsRequestSchema.parse({
      method: 'iban',
      holder_name: ' Sample Guesthouse Co. ',
      bank_name: '',
      iban: 'jo94 cbjo 0010 0000 0000 0131 0003 02',
      password: 'secret',
    });
    expect(payoutDetailsOf(iban)).toEqual({
      method: 'iban',
      holder_name: 'Sample Guesthouse Co.',
      bank_name: null,
      iban: 'JO94CBJO0010000000000131000302',
    });
    const mobile = PayoutDetailsRequestSchema.parse({
      method: 'cliq_mobile',
      holder_name: 'Sample Driver',
      mobile: '079 000 0000',
      password: 'secret',
    });
    expect(payoutDetailsOf(mobile)).toEqual({
      method: 'cliq_mobile',
      holder_name: 'Sample Driver',
      mobile: '+962790000000',
    });
    expect(payoutEnding(payoutDetailsOf(iban))).toBe('0302');
    expect(payoutEnding(payoutDetailsOf(mobile))).toBe('0000');
  });

  it('refuses what does not check out', () => {
    const issue = (body: unknown) => PayoutDetailsRequestSchema.safeParse(body).error?.issues[0]?.message;
    expect(issue({ method: 'iban', holder_name: 'A B', bank_name: null, iban: 'JO00', password: 'x' })).toBe(
      'iban_invalid',
    );
    expect(issue({ method: 'cliq_alias', holder_name: 'A B', alias: 'two words', password: 'x' })).toBe(
      'alias_invalid',
    );
    expect(issue({ method: 'cliq_mobile', holder_name: 'A B', mobile: '06 123 4567', password: 'x' })).toBe(
      'mobile_invalid',
    );
    expect(issue({ method: 'cliq_alias', holder_name: 'A', alias: 'SAMPLEEXP', password: 'x' })).toBe('text_required');
    expect(
      PayoutDetailsRequestSchema.safeParse({ method: 'cliq_alias', holder_name: 'Ab', alias: 'SAMPLEEXP' }).success,
    ).toBe(false);
  });
});
