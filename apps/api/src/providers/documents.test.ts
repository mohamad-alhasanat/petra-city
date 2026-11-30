import { afterEach, describe, expect, it } from 'vitest';
import type {
  AccountView,
  AdminDocumentView,
  ContentDetail,
  ContentListItem,
  ListingsToReviewView,
  NotificationsView,
  PackManifest,
  ProviderCategory,
  ProviderDetail,
  ProviderDocumentsView,
  ProviderListing,
  ProviderListItem,
} from '@petra-city/shared';
import { LEGAL_VERSION, documentsDueFrom } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import {
  OWNER,
  addEditor,
  checkDocumentFor,
  setUpOwner,
  startApi,
  stopApis,
  testWebp,
  verifiedVisitor,
} from '../testing/api.ts';
import { toDbTime } from '../time.ts';

afterEach(stopApis);

// Licence documents (Stage F6; Mohamad, 2026-11-20, Q162, Q173, Q202–Q211).
// Test values only: no real business, person, licence or phone number. The test clock starts on Tuesday 3 November 2026
// at 10:00 UTC.
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const START = new Date('2026-11-03T10:00:00.000Z');

const APPLICATION = {
  business_name: 'Test Transfers',
  phone: '+000 00 000 0000',
  whatsapp: '',
  description: 'Test description of the service.',
  location: 'Test village, Petra District',
  accept_agreement: true,
};

const LISTING = {
  name: 'Test Transfer',
  description: 'Test description.',
  phone: '+000 00 000 0000',
  price_fils: 12500,
  price_unit: 'trip',
};

/** A Things To Do draft (an experience). */
const DRAFT = { name: 'Test Listing', kind: 'cooking' };

/** A tiny made-up JPEG (its first bytes say JPEG). `seed` makes it unique. */
function testJpeg(seed = 0, size = 32): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0], 0);
  bytes[20] = seed;
  return bytes;
}
const testPdf = () => new TextEncoder().encode('%PDF-1.7 test document');
const notADocument = () => new TextEncoder().encode('<html><script>alert(1)</script></html>');

interface Person {
  app: Browser;
  auth: Record<string, string>;
  email: string;
}

const send = (p: Person, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

async function applicant(api: TestApi, category: ProviderCategory = 'transport', email = 'driver@example.test') {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Driver Test', email, password: 'driver-pass-1' });
  expect((await app.send('POST', '/account/provider', { ...APPLICATION, category }, auth)).status).toBe(201);
  return { app, auth, email } satisfies Person;
}

/** A photo from the phone, as the app sends it: raw bytes, signed in with its token, no origin. */
async function upload(p: Person, bytes: Uint8Array, type = 'image/jpeg', path = '/account/provider/documents') {
  const res = await fetch(`${p.app.base}/api${path}`, {
    method: 'POST',
    headers: { 'content-type': type, ...p.auth },
    body: bytes,
  });
  const text = await res.text();
  return { status: res.status, body: text ? (JSON.parse(text) as Record<string, unknown>) : null };
}

const mine = async (p: Person) =>
  (await send(p, 'GET', '/account/provider/documents')).body as unknown as ProviderDocumentsView;

async function providerOf(owner: Browser, email: string): Promise<ProviderListItem> {
  for (const status of ['pending', 'approved', 'rejected']) {
    const items = (await owner.get(`/providers?status=${status}`)).body?.items as ProviderListItem[];
    const found = items.find((i) => i.account_email === email);
    if (found) return found;
  }
  throw new Error(`No provider for ${email}`);
}

const detailOf = async (owner: Browser, id: string) =>
  (await owner.get(`/providers/${id}`)).body?.provider as unknown as ProviderDetail;

/** Opens a file as the dashboard does (its cookie) or as the app does (its token). */
const openFile = (base: string, path: string, headers: Record<string, string>) =>
  fetch(`${base}/api${path}`, { headers });

const inbox = async (p: Person) =>
  ((await send(p, 'GET', '/account/notifications')).body as unknown as NotificationsView).items;

/** A listing written, given its 3 photos and sent for review (B1). */
async function sentListing(p: Person): Promise<ProviderListing> {
  let made = (await send(p, 'POST', '/account/listings', { data: LISTING })).body as unknown as ProviderListing;
  for (const seed of [1, 2, 3]) {
    const res = await fetch(`${p.app.base}/api/account/listings/${made.type}/${made.id}/photos?width=800&height=600`, {
      method: 'POST',
      headers: { 'content-type': 'image/webp', ...p.auth },
      body: testWebp(seed),
    });
    made = (await res.json()) as ProviderListing;
  }
  const sent = await send(p, 'POST', `/account/listings/${made.type}/${made.id}`, {
    revision: made.revision,
    data: LISTING,
    send: true,
  });
  expect(sent.status).toBe(200);
  return sent.body as unknown as ProviderListing;
}

const publish = (owner: Browser, l: ProviderListing, revision = l.revision) =>
  owner.post(`/content/${l.type}/${l.id}/publish`, { revision });

/** The ids in one file of the content pack, as phones read it. */
function packIds(api: TestApi, name: string): string[] {
  const json = (bytes: Uint8Array | undefined) =>
    bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === name)!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/[a-z_]+\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: { id: string }[] }).records.map((r) => r.id);
}

/**
 * Lets time pass (an hour by default) and makes a request, so the hourly documents check runs. The dashboard's sign-in
 * ends after 7 idle days: the owner signs in again.
 */
async function anHourLater(api: TestApi, owner: Browser, ms = HOUR) {
  api.advance(ms);
  if ((await owner.get('/providers')).status === 401) {
    expect((await owner.post('/auth/login', { email: OWNER.email, password: OWNER.password })).status).toBe(200);
  }
}

describe('licence documents (Stage F6)', () => {
  it('are sent from the phone as photos, and only the provider and the owner can open them (Q207, Q210)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);

    // Someone who has not applied cannot send one.
    const other = api.browser();
    const { auth: otherAuth } = await verifiedVisitor(api, {
      name: 'Visitor Test',
      email: 'visitor@example.test',
      password: 'visitor-pass-1',
    });
    const stranger = { app: other, auth: otherAuth, email: 'visitor@example.test' };
    expect(await upload(stranger, testJpeg())).toMatchObject({ status: 403, body: { error: 'not_a_provider' } });

    // A photo only: known by its first bytes, not by the type it claims; no PDF from the phone; 2 MB at most.
    const fake = await upload(driver, notADocument());
    expect(fake).toMatchObject({ status: 400, body: { fields: [{ field: 'file', message: 'file_invalid' }] } });
    expect((await upload(driver, testPdf())).body?.fields).toEqual([{ field: 'file', message: 'file_invalid' }]);
    expect((await upload(driver, testPdf(), 'application/pdf')).status).toBe(415);
    const big = await upload(driver, testJpeg(0, 2_100_000));
    expect(big).toMatchObject({ status: 413, body: { fields: [{ field: 'file', message: 'file_too_large' }] } });

    const sent = await upload(driver, testJpeg(1));
    expect(sent.status).toBe(201);
    const view = sent.body as unknown as ProviderDocumentsView;
    expect(view.documents).toEqual([
      expect.objectContaining({
        type: null,
        type_label: null,
        listing_type: null,
        status: 'waiting',
        added_by: 'provider',
        content_type: 'image/jpeg',
        note: null,
      }),
    ]);
    expect(view.summary).toEqual({ required: true, checked: 0, waiting: 1, refused: 0, due_at: null, paused: false });
    const doc = view.documents[0]!;
    const provider = await providerOf(owner, driver.email);
    expect(api.uploads.files.has(`documents/${provider.id}/${doc.id}.jpg`)).toBe(true);
    expect(
      ((await send(driver, 'GET', '/account/me')).body as unknown as AccountView).provider?.documents,
    ).toMatchObject({ waiting: 1 });

    // The owner sees it in the list (its column, Home's count) and on the application's page.
    const pending = await owner.get('/providers?status=pending');
    expect(pending.body?.documents_waiting).toMatchObject({ count: 1, business_name: 'Test Transfers' });
    expect((pending.body?.items as ProviderListItem[])[0]?.documents).toMatchObject({ required: true, waiting: 1 });
    const shown = (await detailOf(owner, provider.id)).licence_documents;
    expect(shown).toEqual([expect.objectContaining({ id: doc.id, bytes: 32, file_name: null, checked_by_name: null })]);

    // Opened only by the owner (never cached, never guessed as another type) and by its provider.
    const path = `/providers/${provider.id}/documents/${doc.id}/file`;
    const opened = await openFile(owner.base, path, { cookie: owner.cookie! });
    expect(opened.status).toBe(200);
    expect(opened.headers.get('content-type')).toContain('image/jpeg');
    expect(opened.headers.get('cache-control')).toBe('private, no-store');
    expect(opened.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await opened.arrayBuffer())).toEqual(testJpeg(1));
    const { editor } = await addEditor(api, owner);
    expect((await openFile(editor.base, path, { cookie: editor.cookie! })).status).toBe(403);
    expect((await editor.get(`/providers/${provider.id}`)).status).toBe(403);
    const own = `/account/provider/documents/${doc.id}/file`;
    expect((await openFile(driver.app.base, own, driver.auth)).status).toBe(200);
    const rival = await applicant(api, 'transport', 'rival@example.test');
    expect((await openFile(rival.app.base, own, rival.auth)).status).toBe(404);

    // At most 10.
    for (let i = 2; i <= 10; i++) expect((await upload(driver, testJpeg(i))).status).toBe(201);
    expect((await upload(driver, testJpeg(11))).body?.fields).toEqual([
      { field: 'file', message: 'too_many_documents' },
    ]);
  });

  it('let Approve wait for one checked document; one not accepted says what to fix (Q206)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);
    const doc = ((await upload(driver, testJpeg(1))).body as unknown as ProviderDocumentsView).documents[0]!;
    const provider = await providerOf(owner, driver.email);
    const approve = () => owner.post(`/providers/${provider.id}/approve`, { submitted_at: provider.submitted_at });
    expect(await approve()).toMatchObject({ status: 409, body: { error: 'documents_needed' } });

    // Not accepted, with words the provider reads: never a phone number or a link (Q89).
    const base = `/providers/${provider.id}/documents/${doc.id}`;
    expect((await owner.post(`${base}/refuse`, { note: 'Call 0790000000.' })).body?.fields).toEqual([
      { field: 'note', message: 'contact_in_text' },
    ]);
    expect((await owner.post(`${base}/refuse`, { note: 'The photo is blurred.' })).status).toBe(200);
    expect((await mine(driver)).documents[0]).toMatchObject({ status: 'refused', note: 'The photo is blurred.' });
    expect((await inbox(driver))[0]).toMatchObject({
      kind: 'document_refused',
      note: 'The photo is blurred.',
      target_type: 'documents',
    });
    expect(api.mails.at(-1)).toMatchObject({
      to: driver.email,
      subject: 'Your Petra City licence document needs a change',
      text: expect.stringContaining('The photo is blurred.'),
    });

    // A new photo: waiting again, and the old file is gone.
    const oldKey = `documents/${provider.id}/${doc.id}.jpg`;
    const replaced = await upload(driver, testJpeg(2), 'image/jpeg', `/account/provider/documents/${doc.id}/replace`);
    expect(replaced.status).toBe(200);
    expect((replaced.body as unknown as ProviderDocumentsView).documents[0]).toMatchObject({
      id: doc.id,
      status: 'waiting',
      note: null,
    });
    expect(api.uploads.files.has(oldKey)).toBe(false);
    expect([...api.uploads.files.keys()].filter((k) => k.startsWith(`documents/${provider.id}/`))).toHaveLength(1);

    // Checked: the provider is told, and Approve goes ahead.
    const checked = await owner.post(`${base}/check`);
    expect((checked.body?.documents as AdminDocumentView[])[0]).toMatchObject({
      status: 'checked',
      checked_by_name: 'Owner Test',
    });
    expect((await inbox(driver))[0]).toMatchObject({ kind: 'document_checked', target_type: 'documents' });
    expect(api.mails.at(-1)?.subject).toBe('Petra City checked your licence document');
    expect((await approve()).status).toBe(200);

    // Un-checked later: nothing changes for the approved business (Q211). Deleted by the provider: its file goes too.
    expect(((await owner.post(`${base}/uncheck`)).body?.summary as { checked: number }).checked).toBe(0);
    expect((await detailOf(owner, provider.id)).status).toBe('approved');
    expect((await send(driver, 'POST', `/account/provider/documents/${doc.id}/delete`, {})).status).toBe(200);
    expect((await mine(driver)).documents).toEqual([]);
    expect([...api.uploads.files.keys()].some((k) => k.startsWith('documents/'))).toBe(false);
    const log = (await api.db('audit_log').where({ entity_type: 'provider_documents' }).pluck('action')) as string[];
    expect(log).toEqual([
      'document.add',
      'document.refuse',
      'document.replace',
      'document.check',
      'document.uncheck',
      'document.delete',
    ]);
  });

  it('are added by Petra City in the dashboard: a PDF a provider emailed, checked at once if chosen (Q210)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);
    const provider = await providerOf(owner, driver.email);
    const path = `/providers/${provider.id}/documents?checked=1&name=Test%20licence.pdf`;

    expect((await owner.upload(path, testPdf(), 'application/pdf', 'https://other.example')).status).toBe(403);
    expect((await owner.upload(path, notADocument(), 'application/pdf')).body?.fields).toEqual([
      { field: 'file', message: 'file_invalid' },
    ]);
    const added = await owner.upload(path, testPdf(), 'application/pdf');
    expect(added.status).toBe(201);
    expect((added.body?.documents as AdminDocumentView[])[0]).toMatchObject({
      status: 'checked',
      added_by: 'petra_city',
      content_type: 'application/pdf',
      file_name: 'Test licence.pdf',
      checked_by_name: 'Owner Test',
    });
    expect((await mine(driver)).documents[0]).toMatchObject({ added_by: 'petra_city', status: 'checked' });
    expect(
      (await owner.post(`/providers/${provider.id}/approve`, { submitted_at: provider.submitted_at })).status,
    ).toBe(200);
    // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
    await api.db('providers').where({ id: provider.id }).update({ visitor_phone: '+447700900456' });
  });

  it("take their type from the Document types list once it has one, and may name one of the business's listings (Q202, Q203)", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);
    // Empty list: no type, shown as "Licence document".
    expect((await upload(driver, testJpeg(1))).status).toBe(201);

    expect((await owner.post('/options', { list: 'document_type', label: 'Test permit' })).status).toBe(201);
    const lists = (await send(driver, 'GET', '/account/options')).body?.lists as Record<string, { value: string }[]>;
    expect(lists.document_type?.map((o) => o.value)).toEqual(['test_permit']);
    // Providers cannot add their own types.
    expect((await send(driver, 'POST', '/account/options', { list: 'document_type', label: 'Mine' })).status).not.toBe(
      201,
    );

    const typed = (q: string) => upload(driver, testJpeg(2), 'image/jpeg', `/account/provider/documents?${q}`);
    expect((await typed('')).body?.fields).toEqual([{ field: 'type', message: 'choice_required' }]);
    expect((await typed('type=test_other')).body?.fields).toEqual([{ field: 'type', message: 'choice_required' }]);
    expect((await typed('type=test_permit&listing=amenities:01ARZ3NDEKTSV4RRFFQ69G5FAV')).body?.fields).toEqual([
      { field: 'listing', message: 'choice_required' },
    ]);
    const added = await typed('type=test_permit');
    expect((added.body as unknown as ProviderDocumentsView).documents[0]).toMatchObject({
      type: 'test_permit',
      type_label: 'Test permit',
    });

    // In use: it cannot be deleted; renamed, the documents show the new words.
    const option = ((await owner.get('/options')).body?.lists as Record<string, { id: string; updated_at: string }[]>)
      .document_type![0]!;
    expect(await owner.post(`/options/${option.id}/delete`, {})).toMatchObject({
      status: 409,
      body: { error: 'option_in_use' },
    });
    const renamed = await owner.post(`/options/${option.id}`, { label: 'Test licence', updated_at: option.updated_at });
    expect(renamed.status).toBe(200);
    expect((await mine(driver)).documents[0]).toMatchObject({ type: 'test_permit', type_label: 'Test licence' });
  });

  it('make a new listing wait for a checked document; a change to a live one publishes as usual (Q204, Q211)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);
    const doc = ((await upload(driver, testJpeg(1))).body as unknown as ProviderDocumentsView).documents[0]!;
    const provider = await providerOf(owner, driver.email);
    const base = `/providers/${provider.id}/documents/${doc.id}`;
    await owner.post(`${base}/check`);
    expect(
      (await owner.post(`/providers/${provider.id}/approve`, { submitted_at: provider.submitted_at })).status,
    ).toBe(200);
    // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
    await api.db('providers').where({ id: provider.id }).update({ visitor_phone: '+447700900456' });
    await owner.post(`${base}/uncheck`);

    const listing = await sentListing(driver);
    const queue = (await owner.get('/marketplace/listings')).body?.items as { id: string; documents_needed: boolean }[];
    expect(queue).toEqual([expect.objectContaining({ id: listing.id, documents_needed: true })]);
    expect(await publish(owner, listing)).toMatchObject({
      status: 422,
      body: { error: 'publish_blocked', problems: [{ field: 'provider_id', message: 'documents_not_checked' }] },
    });

    await owner.post(`${base}/check`);
    expect((await publish(owner, listing)).status).toBe(200);
    // Losing the last checked document later changes nothing for a live listing (Q211).
    await owner.post(`${base}/uncheck`);
    const changed = await send(driver, 'POST', `/account/listings/${listing.type}/${listing.id}`, {
      revision: listing.revision + 1,
      data: { ...LISTING, description: 'Test description, changed.' },
      send: true,
    });
    expect(changed.status).toBe(200);
    expect((await publish(owner, changed.body as unknown as ProviderListing)).status).toBe(200);
  });

  it('give a business with listings live 30 days and three reminders, then take its listings out until one is checked (Q173, Q208)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);
    const provider = await providerOf(owner, driver.email);
    await checkDocumentFor(api.db, provider.id);
    expect(
      (await owner.post(`/providers/${provider.id}/approve`, { submitted_at: provider.submitted_at })).status,
    ).toBe(200);
    // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
    await api.db('providers').where({ id: provider.id }).update({ visitor_phone: '+447700900456' });
    const listing = await sentListing(driver);
    expect((await publish(owner, listing)).status).toBe(200);
    expect(packIds(api, 'amenities')).toContain(listing.id);

    // As migration 035 does for the businesses live when F6 starts: no checked document, 30 days from now.
    await api.db('provider_documents').where({ provider_id: provider.id }).delete();
    const due = documentsDueFrom(START);
    await api
      .db('providers')
      .where({ id: provider.id })
      .update({ documents_due_at: toDbTime(due) });

    // The first notice, once.
    await anHourLater(api, owner);
    expect((await inbox(driver))[0]).toMatchObject({
      kind: 'documents_needed',
      note: due.toISOString(),
      target_type: 'documents',
    });
    expect(api.mails.at(-1)).toMatchObject({
      to: driver.email,
      subject: 'Petra City: add your licence documents',
      text: expect.stringContaining('leave the app on Thursday 3 December'),
    });
    await anHourLater(api, owner);
    expect((await inbox(driver)).filter((n) => n.kind === 'documents_needed')).toHaveLength(1);
    expect((await mine(driver)).summary).toMatchObject({ due_at: due.toISOString(), paused: false });

    // 7 days left.
    await anHourLater(api, owner, due.getTime() - 7 * DAY - (START.getTime() + 2 * HOUR));
    expect((await inbox(driver))[0]?.kind).toBe('documents_reminder');
    expect(api.mails.at(-1)?.subject).toBe('Petra City: 7 days left to add your licence documents');

    // The day: its listings leave the app, nothing deleted.
    await anHourLater(api, owner, 7 * DAY);
    expect((await inbox(driver))[0]?.kind).toBe('listings_paused');
    expect(api.mails.at(-1)?.subject).toBe('Your Petra City listings left the app');
    expect(packIds(api, 'amenities')).not.toContain(listing.id);
    const out = (await send(driver, 'GET', `/account/listings`)).body as unknown as { listings: ProviderListing[] };
    expect(out.listings.find((l) => l.id === listing.id)).toMatchObject({ live: true, paused: true });
    expect((await detailOf(owner, provider.id)).documents).toMatchObject({ paused: true, checked: 0 });
    // The dashboard says so in the list and on the listing, and Home no longer counts it as live.
    const listed = (await owner.get('/content/amenities')).body as unknown as { items: ContentListItem[] };
    expect(listed.items.find((i) => i.id === listing.id)).toMatchObject({ live: true, out_of_app: true });
    const outDetail = (await owner.get(`/content/amenities/${listing.id}`)).body as unknown as ContentDetail;
    expect(outDetail).toMatchObject({ live: true, out_of_app: true });
    expect(((await owner.get('/marketplace/listings')).body as unknown as ListingsToReviewView).live).toBe(0);
    await anHourLater(api, owner);
    expect(
      (await inbox(driver)).filter((n) => n.kind.startsWith('documents') || n.kind === 'listings_paused'),
    ).toHaveLength(3);

    // A document checked: they come back, and the 30 days are over for good.
    const doc = ((await upload(driver, testJpeg(1))).body as unknown as ProviderDocumentsView).documents[0]!;
    await owner.post(`/providers/${provider.id}/documents/${doc.id}/check`);
    expect((await inbox(driver))[0]?.kind).toBe('listings_back');
    expect(api.mails.at(-1)?.subject).toBe('Your Petra City listings are back');
    expect(packIds(api, 'amenities')).toContain(listing.id);
    expect((await mine(driver)).summary).toMatchObject({ due_at: null, paused: false, checked: 1 });
    const backDetail = (await owner.get(`/content/amenities/${listing.id}`)).body as unknown as ContentDetail;
    expect(backDetail.out_of_app).toBe(false);
    expect(((await owner.get('/marketplace/listings')).body as unknown as ListingsToReviewView).live).toBe(1);
  });

  it('are deleted with the account, a withdrawn approval, and an application rejected 14 days ago (Privacy Policy)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const files = () => [...api.uploads.files.keys()].filter((k) => k.startsWith('documents/'));

    const leaving = await applicant(api, 'transport', 'leaving@example.test');
    await upload(leaving, testJpeg(1));
    expect(await send(leaving, 'POST', '/account/delete', { password: 'driver-pass-1' })).toMatchObject({
      status: 204,
    });
    expect(files()).toEqual([]);

    const withdrawn = await applicant(api, 'transport', 'withdrawn@example.test');
    const doc = ((await upload(withdrawn, testJpeg(2))).body as unknown as ProviderDocumentsView).documents[0]!;
    let provider = await providerOf(owner, withdrawn.email);
    await owner.post(`/providers/${provider.id}/documents/${doc.id}/check`);
    await owner.post(`/providers/${provider.id}/approve`, { submitted_at: provider.submitted_at });
    provider = await providerOf(owner, withdrawn.email);
    await owner.post(`/providers/${provider.id}/reject`, { submitted_at: provider.submitted_at, note: 'Test reason.' });
    expect(files()).toEqual([]);
    expect(await api.db('provider_documents').count({ n: '*' }).first()).toMatchObject({ n: 0 });

    const rejected = await applicant(api, 'transport', 'rejected@example.test');
    await upload(rejected, testJpeg(3));
    provider = await providerOf(owner, rejected.email);
    await owner.post(`/providers/${provider.id}/reject`, { submitted_at: provider.submitted_at, note: 'Test reason.' });
    expect(files()).toHaveLength(1);
    await anHourLater(api, owner, 15 * DAY);
    expect(files()).toEqual([]);
    expect(await api.db('provider_documents').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });

  it('tell an applicant on these pages who sent none, once, an hour after applying', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await applicant(api);
    const cook = await applicant(api, 'restaurant', 'cook@example.test');
    await anHourLater(api, owner);
    expect((await inbox(driver))[0]).toMatchObject({ kind: 'documents_needed', target_type: 'application' });
    expect(api.mails.at(-1)).toMatchObject({
      to: driver.email,
      text: expect.stringContaining('Petra City needs to check one of your licence documents'),
    });
    await anHourLater(api, owner);
    expect((await inbox(driver)).filter((n) => n.kind === 'documents_needed')).toHaveLength(1);
    expect(await inbox(cook)).toEqual([]);
  });
});

describe('the new Provider Agreement (Q209)', () => {
  it('is accepted once before the next listing or offer is sent; drafts are kept meanwhile', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await applicant(api, 'experience', 'host@example.test');
    const provider = await providerOf(owner, host.email);
    await owner.post(`/providers/${provider.id}/approve`, { submitted_at: provider.submitted_at });
    const me = async () => (await send(host, 'GET', '/account/me')).body as unknown as AccountView;
    expect((await me()).account.terms_version).toBe(LEGAL_VERSION);
    expect((await me()).provider?.agreement_version).toBe(LEGAL_VERSION);

    // As for a provider who accepted the earlier version.
    await api.db('providers').where({ id: provider.id }).update({ agreement_version: '2026-11-07.2' });
    const made = (await send(host, 'POST', '/account/listings', { data: DRAFT })).body as unknown as ProviderListing;
    expect(made.id).toBeTruthy();
    const sent = await send(host, 'POST', `/account/listings/${made.type}/${made.id}`, {
      revision: made.revision,
      data: DRAFT,
      send: true,
    });
    expect(sent).toMatchObject({ status: 409, body: { error: 'agreement_outdated' } });
    expect((await send(host, 'POST', '/account/offers', { data: {} })).body?.error).toBe('agreement_outdated');

    // An older app shows an older text: refused.
    const old = await send(host, 'POST', '/account/provider/agreement', { version: '2026-11-07.2' });
    expect(old).toMatchObject({ status: 409, body: { error: 'agreement_outdated' } });
    const accepted = await send(host, 'POST', '/account/provider/agreement', { version: LEGAL_VERSION });
    expect((accepted.body as unknown as AccountView).provider?.agreement_version).toBe(LEGAL_VERSION);
    const log = (await api.db('audit_log').where({ action: 'provider.agreement' }).first('entity_id')) as {
      entity_id: string;
    };
    expect(log.entity_id).toBe(provider.id);
    const again = await send(host, 'POST', `/account/listings/${made.type}/${made.id}`, {
      revision: made.revision,
      data: DRAFT,
      send: true,
    });
    expect(again.body?.error).not.toBe('agreement_outdated');
  });
});
