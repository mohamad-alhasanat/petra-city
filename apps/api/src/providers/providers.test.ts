import { afterEach, describe, expect, it } from 'vitest';
import { addEditor, setUpOwner, startApi, stopApis, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, person or phone number.
const APPLICATION = {
  category: 'transport',
  business_name: 'Test Transfers',
  phone: '+000 00 000 0000',
  whatsapp: '',
  description: 'Test description of the service.',
  location: 'Test village, Petra District',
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
