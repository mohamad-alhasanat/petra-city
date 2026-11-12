// Petra City's decisions on reviews in the dashboard (D3, Q129–Q132). Test values only: no real business, person,
// place, price or phone number.
import { afterEach, describe, expect, it } from 'vitest';
import type {
  AdminReviewView,
  AdminReviewsView,
  MyReviewView,
  MyReviewsView,
  ProviderDetail,
} from '@petra-city/shared';
import type { Browser } from '../testing/api.ts';
import { addEditor, stopApis } from '../testing/api.ts';
import { HOUR, send } from '../testing/bookings.ts';
import { fields, kinds, providerReviews, reply, report, reviewedListing, reviewsFile } from '../testing/reviews.ts';

afterEach(stopApis);

const reviews = async (owner: Browser, query = '') =>
  (await owner.get(`/marketplace/reviews${query}`)).body as unknown as AdminReviewsView;
const one = async (owner: Browser, id: string) =>
  (await owner.get(`/marketplace/reviews/${id}`)).body as unknown as AdminReviewView;
const reported = async (owner: Browser) =>
  ((await owner.get('/marketplace/reviews/summary')).body as { reported: number }).reported;
/** A provider's id in the dashboard, by their account's email. */
async function providerId(owner: Browser, email: string): Promise<string> {
  const items = (await owner.get('/providers?status=approved')).body?.items as { id: string; account_email: string }[];
  return items.find((i) => i.account_email === email)!.id;
}
const mailsTo = (api: { mails: { to: string; subject: string; text: string }[] }, to: string, words: string) =>
  api.mails.filter((m) => m.to === to && m.subject.includes(words));

describe('MARKETPLACE → Reviews (D3)', () => {
  it('lists every review for the owner, by stars, listing, provider and a search; the reported ones wait', async () => {
    const { api, owner, host, live, guest, review, food } = await reviewedListing();
    api.advance(HOUR);
    const written = await send(guest, 'POST', '/account/reviews', {
      listing_type: 'places',
      listing_id: food.id,
      stars: 2,
      text: 'Slow service.',
    });
    const second = written.body as unknown as MyReviewView;

    const all = await reviews(owner, '?list=all');
    expect(all.bars).toEqual([1, 0, 0, 1, 0]);
    expect(all.reported).toBe(0);
    // The newest first.
    expect(all.reviews.map((r) => r.id)).toEqual([second.id, review.id]);
    expect(all.reviews[1]).toMatchObject({
      id: review.id,
      listing_type: 'activities',
      listing_id: live.id,
      listing_name: review.listing_name,
      provider_name: 'Test Experiences',
      name: 'Sara',
      stars: 5,
      text: 'A warm evening.',
      booked: true,
      reply: null,
      standing: 'in_app',
      reported_at: null,
      report_kept_at: null,
    });
    expect(all.reviews[0]).toMatchObject({ listing_name: 'Test Restaurant', booked: false, stars: 2 });

    const ids = async (query: string) => (await reviews(owner, `?list=all&${query}`)).reviews.map((r) => r.id);
    expect(await ids('stars=2')).toEqual([second.id]);
    expect(await ids('stars=4')).toEqual([]);
    expect(await ids(`provider=${await providerId(owner, 'cook@example.test')}`)).toEqual([second.id]);
    expect(await ids(`listing_type=activities&listing_id=${live.id}`)).toEqual([review.id]);
    expect(await ids('q=slow')).toEqual([second.id]);
    expect(await ids('q=RESTAURANT')).toEqual([second.id]);
    expect(await ids('q=sara')).toEqual([second.id, review.id]);
    // The stars' counts follow the search, before the stars filter.
    expect((await reviews(owner, '?list=all&q=slow&stars=5')).bars).toEqual([0, 0, 0, 1, 0]);

    // Nothing reported yet; then the provider reports one.
    expect((await reviews(owner)).reviews).toEqual([]);
    expect((await report(host, review.id, 'The guests came after the start time.')).status).toBe(200);
    expect(await reported(owner)).toBe(1);
    const waiting = await reviews(owner);
    expect(waiting.reviews).toHaveLength(1);
    expect(waiting.reviews[0]).toMatchObject({
      id: review.id,
      standing: 'reported',
      report_reason: 'The guests came after the start time.',
    });
    expect(await one(owner, review.id)).toMatchObject({ id: review.id, standing: 'reported' });
    expect((await owner.get('/marketplace/reviews/01KTEST0000000000000000000')).status).toBe(404);

    // A provider's page: their reviews in numbers.
    const page = (await owner.get(`/providers/${await providerId(owner, 'host@example.test')}`)).body as unknown as {
      provider: ProviderDetail;
    };
    expect(page.provider.reviews).toEqual({ count: 1, average: 5, reported: 1 });

    // Editors never see reviews' decisions.
    const { editor } = await addEditor(api, owner);
    expect((await editor.get('/marketplace/reviews')).status).toBe(403);
    expect((await editor.get('/marketplace/reviews/summary')).status).toBe(403);
    expect(
      (await editor.post(`/marketplace/reviews/${review.id}/keep`, { updated_at: review.updated_at })).status,
    ).toBe(403);
  });

  it('keeps a reported review: it stays, the provider is told, and reports it again only once it changes', async () => {
    const { api, owner, host, guest, review } = await reviewedListing();
    const keep = (updatedAt: string) => owner.post(`/marketplace/reviews/${review.id}/keep`, { updated_at: updatedAt });
    // Not reported: nothing to decide.
    expect((await keep(review.updated_at)).body?.error).toBe('not_allowed_now');
    await report(host, review.id, 'The guests came after the start time.');
    api.advance(HOUR);
    // Decided on the version the dashboard showed.
    expect((await keep('2026-11-01T00:00:00.000Z')).body?.error).toBe('revision_conflict');
    const kept = await keep(review.updated_at);
    expect(kept.status).toBe(200);
    expect(kept.body).toMatchObject({ id: review.id, standing: 'kept' });
    expect((kept.body as unknown as AdminReviewView).report_kept_at).not.toBeNull();
    expect(await reported(owner)).toBe(0);
    expect((await keep(review.updated_at)).body?.error).toBe('not_allowed_now');
    // It stays in the app.
    expect(reviewsFile(api)[0]?.reviews.map((r) => r.id)).toEqual([review.id]);

    // The provider is told (Q129), and cannot report the same review again (Q130).
    expect(await kinds(host)).toContain(`review_report_kept:review:${review.id}`);
    expect(mailsTo(api, 'host@example.test', 'kept the review')).toHaveLength(1);
    expect((await providerReviews(host)).reviews[0]).toMatchObject({ can_report: false });
    expect((await providerReviews(host)).reviews[0]?.report_kept_at).not.toBeNull();
    expect((await report(host, review.id, 'Again.')).body?.error).toBe('not_allowed_now');

    // The visitor changes it: it is a different review now, and can be reported again.
    api.advance(HOUR);
    expect((await send(guest, 'POST', `/account/reviews/${review.id}`, { stars: 1, text: 'Changed.' })).status).toBe(
      200,
    );
    expect((await providerReviews(host)).reviews[0]).toMatchObject({ can_report: true });
    expect((await report(host, review.id, 'Not what happened.')).status).toBe(200);
    expect(await one(owner, review.id)).toMatchObject({
      standing: 'reported',
      report_reason: 'Not what happened.',
      report_kept_at: null,
    });
    expect(await reported(owner)).toBe(1);

    const line = await api.db('audit_log').where({ action: 'review.keep' }).first('entity_type', 'user_id', 'note');
    expect(line).toMatchObject({ entity_type: 'activities', note: null });
    expect((line as { user_id: string | null }).user_id).not.toBeNull();
  });

  it('removes a reported review with a reason: deleted, the visitor reads why, the provider is told', async () => {
    const { api, owner, host, guest, booking, review } = await reviewedListing();
    await report(host, review.id, 'The guests came after the start time.');
    const remove = (body: Record<string, unknown>) => owner.post(`/marketplace/reviews/${review.id}/remove`, body);
    expect(fields(await remove({ updated_at: review.updated_at, reason: ' ' }))).toEqual([
      { field: 'reason', message: 'text_required' },
    ]);
    expect((await remove({ updated_at: '2026-11-01T00:00:00.000Z', reason: 'Test reason.' })).body?.error).toBe(
      'revision_conflict',
    );
    const removed = await remove({ updated_at: review.updated_at, reason: 'It is not about the visit.' });
    expect(removed.status).toBe(204);

    // Gone for good (Q90): from the database, the app's file and the visitor's own list.
    expect(await api.db('reviews').where({ id: review.id }).first()).toBeUndefined();
    expect(reviewsFile(api)).toEqual([]);
    expect(await reported(owner)).toBe(0);
    expect((await owner.get(`/marketplace/reviews/${review.id}`)).status).toBe(404);
    expect((await remove({ updated_at: review.updated_at, reason: 'Again.' })).status).toBe(404);
    const mine = (await send(guest, 'GET', '/account/reviews')).body as unknown as MyReviewsView;
    expect(mine.reviews).toEqual([]);
    // Nothing is left of it, so the visitor may write a new one for that booking.
    expect(mine.waiting.map((w) => w.booking_id)).toEqual([booking.id]);

    // The visitor reads the reason, in Notifications and by email.
    const told = (await send(guest, 'GET', '/account/notifications')).body as unknown as {
      items: { kind: string; subject: string | null; note: string | null }[];
    };
    expect(told.items[0]).toMatchObject({
      kind: 'review_removed',
      subject: review.listing_name,
      note: 'It is not about the visit.',
    });
    const mail = mailsTo(api, 'guest@example.test', 'was removed');
    expect(mail).toHaveLength(1);
    expect(mail[0]?.text).toContain("Petra City's reason: It is not about the visit.");
    // The provider who reported it is told (Q129).
    expect(await kinds(host)).toContain(`review_report_removed:review:${review.id}`);
    expect(mailsTo(api, 'host@example.test', 'removed the review')).toHaveLength(1);

    // The change log: who, why, on which listing; never the review's words.
    const line = (await api
      .db('audit_log')
      .where({ action: 'review.remove' })
      .first('entity_type', 'user_id', 'note', 'before')) as Record<string, unknown>;
    expect(line).toMatchObject({ entity_type: 'activities', note: 'It is not about the visit.' });
    expect(line.user_id).not.toBeNull();
    expect(JSON.parse(String(line.before))).toEqual({ stars: 5, reported: true });
    expect(JSON.stringify(line)).not.toContain('warm evening');
  });

  it('removes a review nobody reported; its provider is not told (Q131)', async () => {
    const { api, owner, guest, cook, food } = await reviewedListing();
    const written = (
      await send(guest, 'POST', '/account/reviews', { listing_type: 'places', listing_id: food.id, stars: 1 })
    ).body as unknown as MyReviewView;
    const before = (await kinds(cook)).length;
    const removed = await owner.post(`/marketplace/reviews/${written.id}/remove`, {
      updated_at: written.updated_at,
      reason: 'Advertising.',
    });
    expect(removed.status).toBe(204);
    expect(await api.db('reviews').where({ id: written.id }).first()).toBeUndefined();
    expect(mailsTo(api, 'guest@example.test', 'was removed')).toHaveLength(1);
    expect(await kinds(cook)).toHaveLength(before);
    expect(mailsTo(api, 'cook@example.test', 'removed the review')).toHaveLength(0);
    // Once per visitor (Q122): with the first one gone, they may review the restaurant again.
    expect(
      (await send(guest, 'POST', '/account/reviews', { listing_type: 'places', listing_id: food.id, stars: 4 })).status,
    ).toBe(201);
  });

  it("removes a provider's public reply with a reason the provider reads; the review stays (Q132)", async () => {
    const { api, owner, host, review } = await reviewedListing();
    const removeReply = (repliedAt: string) =>
      owner.post(`/marketplace/reviews/${review.id}/reply/remove`, { replied_at: repliedAt, reason: 'No insults.' });
    // No reply yet.
    expect((await removeReply('2026-11-03T10:00:00.000Z')).body?.error).toBe('revision_conflict');
    await reply(host, review.id, 'Test reply.');
    const shown = await one(owner, review.id);
    expect(shown.reply).toBe('Test reply.');
    // The provider changes it before the decision: the dashboard shows the new one first.
    api.advance(HOUR);
    await reply(host, review.id, 'Test reply, changed.');
    expect((await removeReply(shown.replied_at!)).body?.error).toBe('revision_conflict');
    const fresh = await one(owner, review.id);
    const removed = await removeReply(fresh.replied_at!);
    expect(removed.status).toBe(200);
    expect(removed.body).toMatchObject({ id: review.id, reply: null, replied_at: null, standing: 'in_app' });
    // The review stays in the app, without the reply.
    expect(reviewsFile(api)[0]?.reviews[0]).toMatchObject({ id: review.id, reply: null });

    const told = (await send(host, 'GET', '/account/notifications')).body as unknown as {
      items: { kind: string; note: string | null }[];
    };
    expect(told.items[0]).toMatchObject({ kind: 'review_reply_removed', note: 'No insults.' });
    const mail = mailsTo(api, 'host@example.test', 'Your reply to a review');
    expect(mail).toHaveLength(1);
    expect(mail[0]?.text).toContain("Petra City's reason: No insults.");
    const line = await api.db('audit_log').where({ action: 'review.reply_delete' }).first('note');
    expect(line).toMatchObject({ note: 'No insults.' });
    // The provider may write a new reply.
    expect((await reply(host, review.id, 'A kinder reply.')).status).toBe(200);
  });
});
