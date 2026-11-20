import { afterEach, describe, expect, it } from 'vitest';
import { LEGAL_VERSION } from '@petra-city/shared';
import { addEditor, checkDocumentFor, setUpOwner, startApi, stopApis, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, person or phone number.
const APPLICATION = {
  category: 'transport',
  business_name: 'Test Transfers',
  phone: '+000 00 000 0000',
  whatsapp: '',
  description: 'Test description of the service.',
  location: 'Test village, Petra District',
  accept_agreement: true,
};

describe('service-provider applications (step M1.2)', () => {
  it('are sent by a signed-in visitor, text only, and checked', async () => {
    const api = await startApi();
    const app = api.browser();
    const { auth } = await verifiedVisitor(api);
    expect((await app.post('/account/provider', APPLICATION)).status).toBe(401);

    const bad = await app.send(
      'POST',
      '/account/provider',
      { ...APPLICATION, category: 'pilot', phone: 'call me', description: ' ' },
      auth,
    );
    expect(bad.status).toBe(400);
    expect(bad.body?.fields).toEqual(
      expect.arrayContaining([
        { field: 'category', message: 'choice_required' },
        { field: 'phone', message: 'phone_invalid' },
        { field: 'description', message: 'text_required' },
      ]),
    );

    const sent = await app.send('POST', '/account/provider', APPLICATION, auth);
    expect(sent.status).toBe(201);
    expect(sent.body?.provider).toMatchObject({ status: 'pending', category: 'transport', whatsapp: null });
    const me = await app.send('GET', '/account/me', undefined, auth);
    expect(me.body?.provider).toMatchObject({ business_name: 'Test Transfers', status: 'pending' });
  });

  it('are approved or rejected by the owner only, and the applicant is told', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const app = api.browser();
    const { auth } = await verifiedVisitor(api);
    await app.send('POST', '/account/provider', APPLICATION, auth);

    expect((await editor.get('/providers')).status).toBe(403);
    const list = await owner.get('/providers');
    expect(list.body?.counts).toEqual({ pending: 1, approved: 0, rejected: 0 });
    const item = (list.body?.items as { id: string; submitted_at: string; account_email: string }[])[0];
    expect(item).toMatchObject({ business_name: 'Test Transfers', account_email: 'visitor@example.test' });
    const shown = await owner.get(`/providers/${item!.id}`);
    expect(shown.body?.provider).toMatchObject({
      phone: '+000 00 000 0000',
      description: 'Test description of the service.',
    });

    // Rejecting needs a reason, and the version the owner saw.
    const noReason = await owner.post(`/providers/${item!.id}/reject`, { submitted_at: item!.submitted_at, note: '' });
    expect(noReason.status).toBe(400);
    const stale = await owner.post(`/providers/${item!.id}/reject`, {
      submitted_at: '2020-01-01T00:00:00.000Z',
      note: 'Test reason.',
    });
    expect(stale).toMatchObject({ status: 409, body: { error: 'revision_conflict' } });
    const rejected = await owner.post(`/providers/${item!.id}/reject`, {
      submitted_at: item!.submitted_at,
      note: 'Test reason.',
    });
    expect(rejected.body?.provider).toMatchObject({
      status: 'rejected',
      review_note: 'Test reason.',
      reviewed_by_name: 'Owner Test',
    });
    expect(api.mails.at(-1)).toMatchObject({
      to: 'visitor@example.test',
      text: expect.stringContaining('Test reason.'),
    });
    const told = await app.send('GET', '/account/me', undefined, auth);
    expect(told.body?.provider).toMatchObject({ status: 'rejected', review_note: 'Test reason.' });

    // The applicant changes the details and applies again; the owner approves the new version.
    api.advance(60 * 1000);
    const again = await app.send(
      'POST',
      '/account/provider',
      { ...APPLICATION, business_name: 'Test Transfers 2' },
      auth,
    );
    expect(again.body?.provider).toMatchObject({ status: 'pending', review_note: null });
    const fresh = (await owner.get('/providers')).body?.items as { id: string; submitted_at: string }[];
    // Transportation: Approve waits for a checked licence document (Stage F6, Q206).
    const early = await owner.post(`/providers/${fresh[0]!.id}/approve`, { submitted_at: fresh[0]!.submitted_at });
    expect(early).toMatchObject({ status: 409, body: { error: 'documents_needed' } });
    await checkDocumentFor(api.db, fresh[0]!.id);
    const approved = await owner.post(`/providers/${fresh[0]!.id}/approve`, { submitted_at: fresh[0]!.submitted_at });
    expect(approved.body?.provider).toMatchObject({ status: 'approved', business_name: 'Test Transfers 2' });
    expect(api.mails.at(-1)?.subject).toBe('Your Petra City provider application was approved');
    expect((await app.send('GET', '/account/me', undefined, auth)).body?.provider).toMatchObject({
      status: 'approved',
    });

    // Approved details change only through Mohamad for now.
    expect((await app.send('POST', '/account/provider', APPLICATION, auth)).status).toBe(409);
    const log = (await api.db('audit_log').where({ entity_type: 'providers' }).select('action')) as {
      action: string;
    }[];
    expect(log.map((l) => l.action)).toEqual(['provider.reject', 'provider.approve']);
  });

  it('are deleted with the account', async () => {
    const api = await startApi();
    const app = api.browser();
    const { auth } = await verifiedVisitor(api);
    await app.send('POST', '/account/provider', APPLICATION, auth);
    expect((await app.send('POST', '/account/delete', { password: 'visitor-pass-1' }, auth)).status).toBe(204);
    expect(await api.db('providers').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });
});

describe('legal consent and keeping data (Q79)', () => {
  it('records the Terms at sign-up and the Provider Agreement with the application', async () => {
    const api = await startApi();
    const app = api.browser();
    const refused = await app.post('/account/signup', {
      name: 'Visitor Test',
      email: 'other@example.test',
      password: 'visitor-pass-1',
    });
    expect(refused.body?.fields).toContainEqual({ field: 'accept_terms', message: 'terms_required' });
    const { auth } = await verifiedVisitor(api);
    expect(await api.db('accounts').first('terms_version', 'terms_accepted_at')).toMatchObject({
      terms_version: LEGAL_VERSION,
      terms_accepted_at: expect.any(String),
    });
    const { accept_agreement: _accepted, ...unticked } = APPLICATION;
    const noAgreement = await app.send('POST', '/account/provider', unticked, auth);
    expect(noAgreement.body?.fields).toContainEqual({ field: 'accept_agreement', message: 'agreement_required' });
    await app.send('POST', '/account/provider', APPLICATION, auth);
    expect(await api.db('providers').first('agreement_version')).toMatchObject({ agreement_version: LEGAL_VERSION });
  });

  it('deletes a rejected application 14 days after the rejection, and nothing else', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const app = api.browser();
    const { auth } = await verifiedVisitor(api);
    await app.send('POST', '/account/provider', APPLICATION, auth);
    const item = ((await owner.get('/providers')).body?.items as { id: string; submitted_at: string }[])[0]!;
    await owner.post(`/providers/${item.id}/reject`, { submitted_at: item.submitted_at, note: 'Test reason.' });

    // Any request that uses the database runs the hourly check (the visitor's session outlasts the owner's).
    api.advance(13 * 24 * 60 * 60 * 1000);
    await app.send('GET', '/account/me', undefined, auth);
    expect(await api.db('providers').count({ n: '*' }).first()).toMatchObject({ n: 1 });

    api.advance(2 * 24 * 60 * 60 * 1000);
    await app.send('GET', '/account/me', undefined, auth);
    expect(await api.db('providers').count({ n: '*' }).first()).toMatchObject({ n: 0 });
    expect(await api.db('audit_log').where({ action: 'provider.purge' }).count({ n: '*' }).first()).toMatchObject({
      n: 1,
    });
    // The account stays; the applicant can apply again.
    expect((await app.send('GET', '/account/me', undefined, auth)).body).toMatchObject({ provider: null });
  });
});
