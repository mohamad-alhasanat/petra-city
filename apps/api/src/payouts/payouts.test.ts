import { afterEach, describe, expect, it } from 'vitest';
import type { BookingView, EarningsView, ProviderBookingView, ProviderListing } from '@petra-city/shared';
import { setUpOwner, startApi, stopApis, testWebp, verifiedVisitor } from '../testing/api.ts';
import type { Person } from '../testing/bookings.ts';
import {
  HOUR,
  LISTING,
  TEST_PROVIDER_PHONE,
  TEST_VISITOR_PHONE,
  approvedProvider,
  book,
  liveListing,
  send,
  visitor,
} from '../testing/bookings.ts';
import { openPayoutDetails } from './seal.ts';

afterEach(stopApis);

// Test values only: no real business, person, place, price, phone number or bank account (the IBAN is the format's
// published example). The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra: the next payout
// is Sunday 22 November, for services that started by 20 November.
const TEST_KEY = Buffer.alloc(32, 7);
const EXAMPLE_IBAN = 'JO94 CBJO 0010 0000 0000 0131 0003 02';

async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const listing = await liveListing(host, owner);
  const guest = await visitor(api);
  return { api, owner, host, listing, guest };
}

const earnings = async (p: Person) =>
  (await send(p, 'GET', '/account/provider/earnings')).body as unknown as EarningsView;
const mine = async (v: Person, id: string) =>
  (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;
const theirs = async (p: Person, id: string) =>
  (await send(p, 'GET', `/account/provider/bookings/${id}`)).body as unknown as ProviderBookingView;
const confirm = (p: Person, id: string) => send(p, 'POST', `/account/provider/bookings/${id}/confirm`, {});

describe("the visitor's phone (C4, Q266)", () => {
  it('is needed to book, and is kept for the next booking', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const { auth } = await verifiedVisitor(api, {
      name: 'Lea Test',
      email: 'lea@example.test',
      password: 'visitor-pass-1',
    });
    const lea: Person = { app: api.browser(), auth, email: 'lea@example.test' };
    const request = { listing_id: listing.id, day: '2026-11-05', start_time: '18:30', guests: 1 };

    const refused = await send(lea, 'POST', '/account/bookings', request);
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ fields: [{ field: 'phone', message: 'phone_needed' }] });
    expect((await send(lea, 'POST', '/account/bookings', { ...request, phone: 'call me' })).status).toBe(400);

    expect((await send(lea, 'POST', '/account/bookings', { ...request, phone: '+44 7700 900123' })).status).toBe(201);
    expect((await send(lea, 'GET', '/account/me')).body).toMatchObject({ account: { phone: '+447700900123' } });
    // The next one takes the kept phone.
    expect((await send(lea, 'POST', '/account/bookings', { ...request, guests: 2 })).status).toBe(201);
    const row = (await api.db('bookings').orderBy('created_at', 'desc').first('visitor_phone')) as {
      visitor_phone: string;
    };
    expect(row.visitor_phone).toBe('+447700900123');
  });

  it('can be changed in Account', async () => {
    const { guest } = await setUp();
    expect((await send(guest, 'POST', '/account/phone', { phone: '123' })).status).toBe(400);
    const changed = await send(guest, 'POST', '/account/phone', { phone: '0044 7700 900999' });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ account: { phone: '+447700900999' } });
  });
});

describe("the provider's phone for visitors (C4, Q263)", () => {
  it('is needed before a bookable listing is sent', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    await api.db('providers').update({ visitor_phone: null });
    let made = (await send(host, 'POST', '/account/listings', { data: LISTING })).body as unknown as ProviderListing;
    for (const seed of [1, 2, 3]) {
      const res = await fetch(
        `${host.app.base}/api/account/listings/${made.type}/${made.id}/photos?width=800&height=600`,
        {
          method: 'POST',
          headers: { 'content-type': 'image/webp', ...host.auth },
          body: testWebp(seed),
        },
      );
      made = (await res.json()) as ProviderListing;
    }
    const sendIt = () =>
      send(host, 'POST', `/account/listings/${made.type}/${made.id}`, {
        revision: made.revision,
        data: LISTING,
        send: true,
      });
    const refused = await sendIt();
    expect(refused.status).toBe(400);
    expect(refused.body?.fields).toContainEqual({ field: 'visitor_phone', message: 'visitor_phone_needed' });

    expect((await send(host, 'POST', '/account/provider/visitor-phone', { phone: 'none' })).status).toBe(400);
    const set = await send(host, 'POST', '/account/provider/visitor-phone', { phone: '+44 7700 900456' });
    expect(set.body).toEqual({ visitor_phone: '+447700900456' });
    expect((await send(host, 'GET', '/account/me')).body).toMatchObject({
      provider: { visitor_phone: '+447700900456' },
    });
    expect((await sendIt()).status).toBe(200);
  });
});

describe('contact details (C4, Q262–Q264)', () => {
  it('open once the provider confirmed and the free cancellation ended, and close 3 days after the service', async () => {
    const { api, host, listing, guest } = await setUp();
    const id = String((await book(guest, listing, '2026-11-05', '18:30', 2)).body?.id);
    // Waiting: nothing yet, not even when they will open.
    expect((await mine(guest, id)).contacts).toEqual({
      contact: null,
      opens_at: null,
      closes_at: '2026-11-08T17:00:00.000Z',
    });
    expect((await theirs(host, id)).visitor).toBe('Sara T.');

    // Confirmed on 3 Nov: they open when the free cancellation ends, 24 hours before 18:30 on 5 Nov in Petra.
    expect((await confirm(host, id)).status).toBe(200);
    expect((await mine(guest, id)).contacts).toEqual({
      contact: null,
      opens_at: '2026-11-04T15:30:00.000Z',
      closes_at: '2026-11-08T17:00:00.000Z',
    });
    expect((await theirs(host, id)).contacts.contact).toBeNull();

    api.advance(30 * HOUR); // 4 Nov, 16:00 UTC
    expect((await mine(guest, id)).contacts.contact).toEqual({ name: 'Test Experiences', phone: TEST_PROVIDER_PHONE });
    expect((await theirs(host, id)).contacts.contact).toEqual({ name: 'Sara Test', phone: TEST_VISITOR_PHONE });

    // 3 days after the 90 minutes end (17:00 UTC on 5 Nov): gone, and the visitor's phone leaves the booking.
    api.advance(4 * 24 * HOUR + 2 * HOUR);
    expect((await mine(guest, id)).contacts.contact).toBeNull();
    expect((await theirs(host, id)).contacts.contact).toBeNull();
    expect(
      ((await api.db('bookings').where({ id }).first('visitor_phone')) as { visitor_phone: null }).visitor_phone,
    ).toBeNull();
  });

  it('open at confirmation for a booking made after its free cancellation ended, and close at once when cancelled', async () => {
    const { api, host, listing, guest } = await setUp();
    // Booked at 13:00 on 3 Nov in Petra for 18:30 the same day: its free cancellation ended before it was made.
    const id = String((await book(guest, listing, '2026-11-03', '18:30', 2)).body?.id);
    expect((await confirm(host, id)).status).toBe(200);
    expect((await mine(guest, id)).contacts.contact).toEqual({ name: 'Test Experiences', phone: TEST_PROVIDER_PHONE });

    const cancelled = await send(host, 'POST', `/account/provider/bookings/${id}/cancel`, { reason: 'Test reason.' });
    expect(cancelled.status).toBe(200);
    expect((await mine(guest, id)).contacts.contact).toBeNull();
    expect((await theirs(host, id)).contacts.contact).toBeNull();
    expect(
      ((await api.db('bookings').where({ id }).first('visitor_phone')) as { visitor_phone: null }).visitor_phone,
    ).toBeNull();
  });

  it("take the visitor's new phone from Account on their coming bookings", async () => {
    const { host, listing, guest } = await setUp();
    const id = String((await book(guest, listing, '2026-11-03', '18:30', 2)).body?.id);
    expect((await confirm(host, id)).status).toBe(200);
    expect((await theirs(host, id)).contacts.contact).toEqual({ name: 'Sara Test', phone: TEST_VISITOR_PHONE });
    expect((await send(guest, 'POST', '/account/phone', { phone: '+44 7700 900999' })).status).toBe(200);
    expect((await theirs(host, id)).contacts.contact).toEqual({ name: 'Sara Test', phone: '+447700900999' });
  });
});

describe('earnings (C4, Q246–Q268)', () => {
  it('hold the money until the service starts, then put it in the next payout', async () => {
    const { api, host, listing, guest } = await setUp();
    const id = String((await book(guest, listing, '2026-11-05', '18:30', 2)).body?.id);
    expect((await confirm(host, id)).status).toBe(200);
    expect(await earnings(host)).toMatchObject({
      next_payout: { payout_day: '2026-11-22', last_service_day: '2026-11-20', amount_fils: 0, bookings: 0 },
      held: { amount_fils: 20_000, bookings: 1 },
      paid: { amount_fils: 0, bookings: 0 },
      below_minimum: false,
      details: null,
      visitor_phone: TEST_PROVIDER_PHONE,
      sandbox: true,
      lines: [{ booking_id: id, state: 'held', provider_fils: 20_000, payout_day: '2026-11-22', late_cancel: false }],
    });

    api.advance(54 * HOUR); // 5 Nov, 16:00 UTC: it started at 15:30
    expect(await earnings(host)).toMatchObject({
      next_payout: { payout_day: '2026-11-22', amount_fils: 20_000, bookings: 1 },
      held: { amount_fils: 0, bookings: 0 },
      months: [
        { month: '2026-11', amount_fils: 20_000 },
        { month: '2026-10', amount_fils: 0 },
      ],
      lines: [{ booking_id: id, state: 'due', payout_day: '2026-11-22' }],
    });
    expect((await theirs(host, id)).money).toEqual({
      state: 'due',
      payout_day: '2026-11-22',
      late_cancel: false,
      no_show: false,
      payout_number: null,
    });
  });

  it('wait under 20 JOD, pay nothing for a refund, and still pay a late cancellation (Q79, Q267)', async () => {
    const { api, host, listing, guest } = await setUp();
    const small = String((await book(guest, listing, '2026-11-05', '18:30', 1)).body?.id); // 10 JOD for them
    const declined = String((await book(guest, listing, '2026-11-05', '18:30', 1)).body?.id);
    expect((await confirm(host, small)).status).toBe(200);
    expect(
      (await send(host, 'POST', `/account/provider/bookings/${declined}/decline`, { reason: 'Test reason.' })).status,
    ).toBe(200);

    api.advance(54 * HOUR);
    const now = await earnings(host);
    expect(now.below_minimum).toBe(true);
    expect(now.lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ booking_id: small, state: 'waiting', payout_day: null, provider_fils: 10_000 }),
        expect.objectContaining({ booking_id: declined, state: 'refunded', provider_fils: 0 }),
      ]),
    );

    const late = String((await book(guest, listing, '2026-11-12', '18:30', 2)).body?.id);
    expect((await confirm(host, late)).status).toBe(200);
    api.advance(6 * 24 * HOUR + 2 * HOUR); // 11 Nov, 18:00 UTC: past its free cancellation (15:30), before it starts
    expect((await send(guest, 'POST', `/account/bookings/${late}/cancel`, {})).status).toBe(200);
    expect((await earnings(host)).lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ booking_id: late, state: 'held', late_cancel: true, provider_fils: 20_000 }),
      ]),
    );
  });
});

describe('payout details (C4, Q247)', () => {
  it('are sealed, shown by their last 4 characters, and changed only with the password', async () => {
    const { api, host } = await setUp();
    expect((await send(host, 'GET', '/account/provider/payout-details')).body).toEqual({ details: null });
    const body = {
      method: 'iban',
      holder_name: 'Test Holder',
      bank_name: '',
      iban: EXAMPLE_IBAN,
      password: 'provider-pass-1',
    };

    expect(
      (await send(host, 'POST', '/account/provider/payout-details', { ...body, password: 'wrong' })).body,
    ).toMatchObject({
      error: 'password_incorrect',
    });
    expect(
      (await send(host, 'POST', '/account/provider/payout-details', { ...body, iban: 'JO00 0000' })).body,
    ).toMatchObject({
      fields: [{ field: 'iban', message: 'iban_invalid' }],
    });

    const saved = await send(host, 'POST', '/account/provider/payout-details', body);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ details: { method: 'iban', ending: '0302' } });
    expect((await send(host, 'GET', '/account/provider/payout-details')).body).toMatchObject({
      details: { method: 'iban', ending: '0302' },
    });

    const row = (await api.db('payout_details').first('sealed')) as { sealed: string };
    expect(row.sealed).not.toContain('JO94');
    expect(row.sealed).not.toContain('Test Holder');
    expect(openPayoutDetails(TEST_KEY, row.sealed)).toEqual({
      method: 'iban',
      holder_name: 'Test Holder',
      bank_name: null,
      iban: 'JO94CBJO0010000000000131000302',
    });
    expect(openPayoutDetails(Buffer.alloc(32, 8), row.sealed)).toBeNull();

    const mail = api.mails.filter((m) => m.to === host.email).at(-1);
    expect(mail?.subject).toBe('Your Petra City payout details were changed');
    expect(mail?.text).toContain('IBAN ending 0302');
    expect(mail?.text).not.toContain('JO94');

    // Changed to CliQ: the last 4 of the mobile number linked to it.
    const cliq = await send(host, 'POST', '/account/provider/payout-details', {
      method: 'cliq_mobile',
      holder_name: 'Test Holder',
      mobile: '079 000 0000',
      password: 'provider-pass-1',
    });
    expect(cliq.body).toMatchObject({ details: { method: 'cliq_mobile', ending: '0000' } });
    expect(await api.db('payout_details').count({ n: '*' })).toEqual([{ n: 1 }]);
  });

  it('cannot be saved without the server key', async () => {
    const api = await startApi({ payoutKey: null });
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const res = await send(host, 'POST', '/account/provider/payout-details', {
      method: 'cliq_alias',
      holder_name: 'Test Holder',
      alias: 'TESTALIAS',
      password: 'provider-pass-1',
    });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ error: 'payouts_unavailable' });
  });
});

describe('deleting a provider account (C4, Q249)', () => {
  it('waits for the last payout while they are owed money, which is then paid whatever the amount', async () => {
    const { api, host, listing, guest } = await setUp();
    const id = String((await book(guest, listing, '2026-11-05', '18:30', 1)).body?.id);
    expect((await confirm(host, id)).status).toBe(200);
    api.advance(54 * HOUR);
    expect((await earnings(host)).below_minimum).toBe(true);

    const res = await send(host, 'POST', '/account/delete', { password: 'provider-pass-1' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'payout_pending', owed_fils: 10_000, payout_day: '2026-11-22' });
    // Leaving: the next payout pays them under 20 JOD too.
    expect(await earnings(host)).toMatchObject({ below_minimum: false, next_payout: { amount_fils: 10_000 } });
    expect((await send(host, 'GET', '/account/me')).status).toBe(200);
  });
});
