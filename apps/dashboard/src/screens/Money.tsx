// MARKETPLACE → Money (C4.2; Mohamad 2026-11-29, Q246–Q268; canvas "Petra City · C4 Money and payouts", boards 1, 2
// and 3). Owner only. The page: what visitors paid and Petra City holds, what can still be refunded, the next payout,
// refunds that need Mohamad and Petra City's 20% this month; which refunds happen on their own and which need him; To
// do (refunds to send, chargebacks, payouts due with Mark paid); and every booking's money by state, provider, month
// and search. A booking's money: its timeline, each step with when and who, and "Provider didn't show". Mark paid: the
// payout details in full (logged), its bookings, then the reference, the fee and the day. Suggestions a (the payout
// list) and b (the month for the accountant) as Excel files.
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CheckIcon, CopyIcon, DownloadIcon, TriangleAlertIcon } from 'lucide-react';
import {
  BOOKING_REASON_MAX,
  FREE_CANCELLATION_HOURS,
  MONEY_PAGE,
  MONEY_ROW_STATES,
  addDays,
  formatJod,
  petraDate,
  petraTime,
} from '@petra-city/shared';
import type {
  BookingCancellation,
  MoneyBookingView,
  MoneyFilters,
  MoneyListView,
  MoneyReason,
  MoneyRowState,
  MoneyRowView,
  MoneySummaryView,
  MoneyTodoView,
  MonthExportView,
  PayoutDetailsShown,
  PayoutDueView,
  PayoutExportView,
  PayoutStatementView,
  PayoutToPayView,
  TimelineStepView,
} from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { moneyPath } from '../router.ts';
import { ErrorNotice, Field, Notice, TextAreaField, fieldError } from '../ui.tsx';
import { downloadXlsx } from '../xlsx.ts';
import type { Cell } from '../xlsx.ts';

const jod = (fils: number) => `${formatJod(fils)} JOD`;
const href = (filters: Partial<MoneyFilters>) => `#${moneyPath(filters)}`;

/** "Tue 22 Dec" for a day (YYYY-MM-DD). */
const shortDay = (day: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  );
/** "Fri 18 Dec, 10:12" for a moment, in Petra. */
const petraMoment = (iso: string) => `${shortDay(petraDate(new Date(iso)))}, ${petraTime(new Date(iso))}`;
/** "November 2026" for a month (YYYY-MM). */
const monthName = (month: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-15T12:00:00Z`),
  );
/** "2026-11-03 13:00" for a moment, in Petra: sorts as text in a spreadsheet. */
const petraStamp = (iso: string) => `${petraDate(new Date(iso))} ${petraTime(new Date(iso))}`;
/** A statement number that never breaks at its hyphen ("PO-000001"). */
const unbroken = (text: string) => text.replace(/-/g, '\u2011');
/** A box and whether its content is wider than it (the table then scrolls sideways): set the box with the setter. */
function useOverflowing(): [(el: HTMLElement | null) => void, boolean] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    if (!el) return;
    const check = () => setOverflowing(el.scrollWidth > el.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, overflowing];
}

/** Whole days from one day to another. */
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** A payout's day as the page says it: today, tomorrow, on the day, or late since. */
function payoutWhen(t: TFunction, day: string, today: string): string {
  if (day === today) return t('money.when.today', { date: shortDay(day) });
  if (day === addDays(today, 1)) return t('money.when.tomorrow', { date: shortDay(day) });
  if (day < today) return t('money.when.late', { date: shortDay(day) });
  return t('money.when.on', { date: shortDay(day) });
}

/** A booking's cancellation rule: "Free until 24 h before", "Free until 7 days before", "Non-refundable". */
function ruleWords(t: TFunction, cancellation: BookingCancellation): string {
  const hours = FREE_CANCELLATION_HOURS[cancellation];
  if (hours === null || hours === undefined) return t('money.rule.none');
  return t('money.rule.free', {
    span: hours < 48 ? t('money.rule.hours', { count: hours }) : t('money.rule.days', { count: hours / 24 }),
  });
}

/** When the free cancellation ends or ended. */
function freeWords(t: TFunction, row: Pick<MoneyRowView, 'free_until'>): string | null {
  if (!row.free_until) return null;
  return Date.parse(row.free_until) <= Date.now()
    ? t('money.rule.ended', { when: petraMoment(row.free_until) })
    : t('money.rule.until', { when: petraMoment(row.free_until) });
}

const reasonWords = (t: TFunction, reason: MoneyReason) => t(`money.reasons.${reason.kind}.${reason.code}`);

/** Where a booking's money stands, in words (board 1). */
const stateWords = (t: TFunction, state: MoneyRowState) => t(`money.states.${state}`);

/** The badge's look: what needs Mohamad in ember, the next payout in sand, the rest quiet. */
const STATE_LOOK: Record<MoneyRowState, string> = {
  held: 'status-draft',
  refund_due: 'status-in_review',
  refunded: 'status-out',
  due: 'status-published',
  waiting: 'status-draft',
  paid: 'status-out',
  chargeback: 'status-in_review',
};

function SandboxBanner() {
  const { t } = useTranslation();
  return (
    <div className="notice sandbox" role="note">
      <TriangleAlertIcon aria-hidden="true" size={20} />
      <p>
        <strong>{t('money.sandboxTitle')}</strong> {t('money.sandboxText')}
      </p>
    </div>
  );
}

/** A copy button beside a payout detail (board 3). */
function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button
      type="button"
      className="ghost copy-button"
      aria-label={t('money.pay.copyLabel', { label })}
      onClick={() => void copy()}
    >
      {copied ? <CheckIcon size={16} aria-hidden="true" /> : <CopyIcon size={16} aria-hidden="true" />}
      {copied ? t('money.pay.copied') : t('money.pay.copy')}
    </button>
  );
}

// ── Excel files (suggestions a and b) ───────────────────────────────────────────────────────────

/** Suggestion a: the payout list for the bank, with the full details (the API logs it). */
async function downloadPayoutList(t: TFunction): Promise<void> {
  const view = await api<PayoutExportView>('/marketplace/money/export/payout');
  const rows: Cell[][] = [
    [
      t('money.excel.provider'),
      t('money.excel.holder'),
      t('money.excel.how'),
      t('money.excel.bank'),
      t('money.excel.where'),
      t('money.excel.amount'),
      t('money.excel.bookings'),
    ],
    ...view.rows.map((r): Cell[] => [
      r.provider_name,
      r.holder_name,
      r.method ? t(`money.methods.${r.method}`) : t('money.todo.noDetails'),
      r.bank_name,
      r.where,
      { fils: r.amount_fils },
      r.bookings,
    ]),
  ];
  if (view.sandbox) rows.push([], [t('money.excel.sandbox')]);
  downloadXlsx(`petra-city-payout-${view.payout.payout_day}.xlsx`, [
    { name: `Payout ${view.payout.payout_day}`, rows, widths: [28, 28, 16, 20, 34, 14, 10] },
  ]);
}

/** Suggestion b: the month for the accountant: payments, refunds, payouts, and the totals. */
async function downloadMonthReport(t: TFunction, month: string): Promise<void> {
  const view = await api<MonthExportView>(`/marketplace/money/export/month?month=${month}`);
  const sum = (lines: readonly { amount_fils: number }[]) => lines.reduce((n, l) => n + l.amount_fils, 0);
  const yesNo = (value: boolean) => (value ? t('money.excel.yes') : '');
  downloadXlsx(`petra-city-money-${view.month}.xlsx`, [
    {
      name: t('money.excel.summary'),
      rows: [
        [t('money.excel.what'), t('money.excel.amount')],
        [t('money.excel.month'), monthName(view.month)],
        [t('money.excel.paymentsTotal'), { fils: sum(view.payments) }],
        [t('money.excel.refundsTotal'), { fils: sum(view.refunds) }],
        [t('money.excel.commission'), { fils: view.commission.amount_fils }],
        [t('money.excel.payoutsTotal'), { fils: sum(view.payouts) }],
        [t('money.excel.fees'), { fils: view.fees_fils }],
      ],
      widths: [44, 18],
    },
    {
      name: t('money.excel.payments'),
      rows: [
        [
          t('money.excel.receipt'),
          t('money.excel.booking'),
          t('money.excel.date'),
          t('money.excel.amount'),
          t('money.excel.test'),
        ],
        ...view.payments.map((p): Cell[] => [
          p.receipt,
          p.code,
          petraStamp(p.at),
          { fils: p.amount_fils },
          yesNo(p.sandbox),
        ]),
      ],
      widths: [14, 12, 22, 14, 10],
    },
    {
      name: t('money.excel.refunds'),
      rows: [
        [
          t('money.excel.receipt'),
          t('money.excel.booking'),
          t('money.excel.date'),
          t('money.excel.amount'),
          t('money.excel.byHand'),
          t('money.excel.test'),
        ],
        ...view.refunds.map((r): Cell[] => [
          r.receipt,
          r.code,
          petraStamp(r.at),
          { fils: r.amount_fils },
          yesNo(r.by_hand),
          yesNo(r.sandbox),
        ]),
      ],
      widths: [14, 12, 22, 14, 10, 10],
    },
    {
      name: t('money.excel.payouts'),
      rows: [
        [
          t('money.excel.statement'),
          t('money.excel.provider'),
          t('money.excel.payoutDay'),
          t('money.excel.paidOn'),
          t('money.excel.amount'),
          t('money.excel.bookings'),
          t('money.excel.fee'),
          t('money.excel.reference'),
          t('money.excel.test'),
        ],
        ...view.payouts.map((p): Cell[] => [
          p.number,
          p.provider_name,
          p.payout_day,
          p.paid_on,
          { fils: p.amount_fils },
          p.bookings,
          p.fee_fils === null ? null : { fils: p.fee_fils },
          p.reference,
          yesNo(p.sandbox),
        ]),
      ],
      widths: [12, 28, 12, 12, 14, 10, 12, 20, 10],
    },
  ]);
}

// ── The page (board 1) ──────────────────────────────────────────────────────────────────────────

function Tiles({ summary }: { summary: MoneySummaryView }) {
  const { t } = useTranslation();
  const next = summary.next_payout;
  const tiles: { key: string; label: string; value: string; sub: string; accent?: boolean }[] = [
    {
      key: 'held',
      label: t('money.tiles.held'),
      value: jod(summary.held.amount_fils),
      sub: t('money.tiles.heldSub', { count: summary.held.bookings }),
    },
    {
      key: 'refundable',
      label: t('money.tiles.refundable'),
      value: jod(summary.refundable.amount_fils),
      sub: t('money.tiles.refundableSub', { count: summary.refundable.bookings }),
    },
    {
      key: 'next',
      label: t('money.tiles.next', { when: payoutWhen(t, next.payout_day, summary.today) }),
      value: jod(next.amount_fils),
      sub:
        next.providers > 0
          ? t('money.tiles.nextSub', { count: next.providers, last: shortDay(next.last_service_day) })
          : t('money.tiles.nextSubNone', { last: shortDay(next.last_service_day) }),
    },
    {
      key: 'refunds',
      label: t('money.tiles.refunds'),
      value: String(summary.refunds_due.bookings),
      sub:
        summary.refunds_due.bookings > 0
          ? t('money.tiles.refundsSub', {
              count: summary.refunds_due.bookings,
              amount: jod(summary.refunds_due.amount_fils),
            })
          : t('money.tiles.refundsNone'),
    },
    {
      key: 'ours',
      label: t('money.tiles.ours', { month: monthName(summary.commission_month.month) }),
      value: jod(summary.commission_month.amount_fils),
      sub: t('money.tiles.oursSub'),
      accent: true,
    },
  ];
  return (
    <section aria-label={t('money.tiles.title')} className="money-tiles figures">
      {tiles.map((tile) => (
        <div key={tile.key} className={`figure${tile.accent ? ' ours' : ''}`}>
          <span className="figure-label">{tile.label}</span>
          <span className="figure-value">{tile.value}</span>
          <span className="muted small">{tile.sub}</span>
        </div>
      ))}
    </section>
  );
}

/** Which refunds happen on their own and which need Mohamad (board 1). */
function RefundsExplained() {
  const { t } = useTranslation();
  const own = ['visitor', 'provider', 'petraCity', 'leaves', 'noShow'];
  return (
    <section className="card money-explain" aria-labelledby="refunds-explained">
      <h2 id="refunds-explained">{t('money.explain.title')}</h2>
      <div className="money-explain-grid">
        <div>
          <h3>{t('money.explain.ownTitle')}</h3>
          <ul>
            {own.map((key) => (
              <li key={key}>{t(`money.explain.own.${key}`)}</li>
            ))}
          </ul>
          <p className="muted small">{t('money.explain.ownNote')}</p>
        </div>
        <div>
          <h3>{t('money.explain.youTitle')}</h3>
          <ul>
            <li>{t('money.explain.you.failed')}</li>
            <li>{t('money.explain.you.chargeback')}</li>
          </ul>
          <p className="muted small">{t('money.explain.youNote')}</p>
        </div>
      </div>
    </section>
  );
}

/** A refund the payment company could not make: Try again, or Refunded by hand with the reference. */
function RefundActions({ bookingId, onDone }: { bookingId: string; onDone: (message: string) => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [byHand, setByHand] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState<unknown>(null);
  async function run(path: string, body: unknown, message: string) {
    setBusy(true);
    setError(null);
    try {
      await post(path, body);
      marketplaceChanged();
      onDone(message);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="money-actions">
      {error !== null && <ErrorNotice error={error} />}
      {!byHand ? (
        <div className="actions">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void run(`/marketplace/money/bookings/${bookingId}/refund`, {}, t('money.done.refunded'))}
          >
            {busy ? t('app.loading') : t('money.todo.tryAgain')}
          </button>
          <button type="button" className="ghost" disabled={busy} onClick={() => setByHand(true)}>
            {t('money.todo.byHand')}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void run(
              `/marketplace/money/bookings/${bookingId}/refunded-by-hand`,
              { reference },
              t('money.done.byHand'),
            );
          }}
        >
          <Field
            id={`reference-${bookingId}`}
            label={t('money.todo.reference')}
            hint={t('money.todo.referenceHint')}
            value={reference}
            maxLength={100}
            onChange={(e) => setReference(e.target.value)}
            error={fieldError(error, 'reference')}
          />
          <div className="actions">
            <button type="submit" className="primary" disabled={busy || reference.trim() === ''}>
              {busy ? t('app.loading') : t('money.todo.byHandConfirm')}
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => setByHand(false)}>
              {t('money.todo.cancel')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** A provider due in the payout being made: how they are paid, and Mark paid (board 1). */
function PayoutDueRow({
  due,
  today,
  onDone,
}: {
  due: PayoutDueView;
  today: string;
  onDone: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const changedDays = due.details ? daysBetween(petraDate(new Date(due.details.updated_at)), today) : null;
  async function remind() {
    setBusy(true);
    setError(null);
    try {
      await post(`/marketplace/money/providers/${due.provider_id}/remind`, {});
      onDone(t('money.done.reminded', { provider: due.provider_name }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="payout-due">
      <div className="payout-due-who">
        <span className="records-title">{due.provider_name}</span>
        <span className="records-sub">
          {t('money.todo.bookings', { count: due.bookings })}
          {due.leaving ? ` · ${t('money.todo.leaving')}` : ''}
        </span>
      </div>
      <span className="payout-due-amount">{jod(due.amount_fils)}</span>
      <div className="payout-due-where">
        {due.details ? (
          <>
            <span>
              {t('money.todo.where', { method: t(`money.methods.${due.details.method}`), ending: due.details.ending })}
            </span>
            {changedDays !== null && changedDays <= 7 && (
              <span className="badge status-in_review chip-line">
                {changedDays <= 0 ? t('money.todo.changedToday') : t('money.todo.changed', { count: changedDays })}
              </span>
            )}
          </>
        ) : (
          <>
            <span>{t('money.todo.noDetails')}</span>
            <span className="records-sub">
              {due.asked_at ? t('money.todo.asked', { when: petraMoment(due.asked_at) }) : t('money.todo.notAsked')}
            </span>
          </>
        )}
        {error !== null && <ErrorNotice error={error} />}
      </div>
      <div className="payout-due-act">
        {due.details ? (
          <a className="primary button-link" href={`#/payout/${due.provider_id}`}>
            {t('money.todo.markPaid')}
          </a>
        ) : (
          <button type="button" className="ghost" disabled={busy} onClick={() => void remind()}>
            {busy ? t('app.loading') : t('money.todo.remind')}
          </button>
        )}
      </div>
    </li>
  );
}

function TodoSection({
  todo,
  done,
  onDone,
}: {
  todo: MoneyTodoView;
  done: string | null;
  onDone: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const count = todo.refunds.length + todo.chargebacks.length + todo.payouts.length;
  const total = todo.payouts.reduce((n, p) => n + p.amount_fils, 0);
  async function payoutList() {
    setDownloading(true);
    setError(null);
    try {
      await downloadPayoutList(t);
    } catch (e) {
      setError(e);
    } finally {
      setDownloading(false);
    }
  }
  return (
    <section className="money-todo" aria-labelledby="todo-title">
      <div className="section-head">
        <h2 id="todo-title" className="section-title">
          {t('money.todo.title')}
        </h2>
        <span className="muted">{count > 0 ? t('money.todo.lede', { count }) : t('money.todo.ledeNone')}</span>
      </div>
      <div id="money-done" aria-live="polite">
        {done && <Notice kind="success">{done}</Notice>}
      </div>
      {count === 0 && (
        <section className="card empty">
          <p>{t('money.todo.none')}</p>
        </section>
      )}
      {todo.refunds.map((r) => (
        <article key={r.booking_id} className="card todo-card attention">
          <p className="eyebrow">{t('money.todo.refundTitle', { when: petraMoment(r.since) })}</p>
          <p>
            <a className="booking-code" href={`#/money/${r.booking_id}`}>
              {r.code}
            </a>{' '}
            · {r.visitor ?? t('money.visitorGone')} · <strong>{jod(r.amount_fils)}</strong> ·{' '}
            {t('money.todo.listingBy', { listing: r.listing_name, provider: r.provider_name ?? '—' })}
          </p>
          <p className="muted">
            {r.reason ? `${reasonWords(t, r.reason)}. ` : ''}
            {t('money.todo.refundFailed')}
          </p>
          <RefundActions bookingId={r.booking_id} onDone={onDone} />
        </article>
      ))}
      {todo.chargebacks.map((c) => (
        <article key={c.booking_id} className="card todo-card attention">
          <p className="eyebrow">{t('money.todo.chargebackTitle', { when: petraMoment(c.since) })}</p>
          <p>
            <span className="booking-code">{c.code}</span> · {c.visitor ?? t('money.visitorGone')} ·{' '}
            <strong>{jod(c.amount_fils)}</strong> ·{' '}
            {t('money.todo.listingBy', { listing: c.listing_name, provider: c.provider_name ?? '—' })}
          </p>
          <p className="muted">
            {t('money.todo.chargebackText')} {c.paid_out ? t('money.todo.chargebackPaidOut') : ''}
          </p>
          <a className="ghost button-link" href={`#/money/${c.booking_id}`}>
            {t('money.todo.openBooking')}
          </a>
        </article>
      ))}
      {todo.payouts.length > 0 && (
        <article className="card todo-card">
          <div className="section-head">
            <div>
              <p className="eyebrow">
                {t('money.todo.payoutsTitle', { when: payoutWhen(t, todo.payout.payout_day, todo.today) })}
              </p>
              <p className="muted">
                {t('money.todo.payoutsLede', {
                  last: shortDay(todo.payout.last_service_day),
                  amount: jod(total),
                  count: todo.payouts.length,
                })}
              </p>
            </div>
            <button type="button" className="ghost with-icon" disabled={downloading} onClick={() => void payoutList()}>
              <DownloadIcon size={16} aria-hidden="true" />
              {downloading ? t('app.loading') : t('money.todo.download')}
            </button>
          </div>
          {error !== null && <ErrorNotice error={error} />}
          <ul className="payout-due-list">
            {todo.payouts.map((p) => (
              <PayoutDueRow key={p.provider_id} due={p} today={todo.today} onDone={onDone} />
            ))}
          </ul>
        </article>
      )}
    </section>
  );
}

/** Every booking's money (board 1): the filters, the search, the table and "Show more". */
function MoneyTable({ filters, list, onMore }: { filters: MoneyFilters; list: MoneyListView; onMore: () => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(filters.q);
  const [scrollBox, overflowing] = useOverflowing();
  function find(event: FormEvent) {
    event.preventDefault();
    window.location.hash = moneyPath({ ...filters, q: search.trim() });
  }
  const pick = (key: 'provider' | 'month', value: string) => {
    window.location.hash = moneyPath({ ...filters, [key]: value || null });
  };
  return (
    <section className="money-list" aria-labelledby="every-title">
      <h2 id="every-title" className="section-title">
        {t('money.list.title')}
      </h2>
      <nav className="filters booking-filters" aria-label={t('money.list.statesLabel')}>
        <a
          className="filter"
          href={href({ ...filters, state: null })}
          aria-current={!filters.state ? 'true' : undefined}
        >
          {t('money.filter.all')} <span className="filter-count">{list.counts.all}</span>
        </a>
        {MONEY_ROW_STATES.map((state) => (
          <a
            key={state}
            className="filter"
            href={href({ ...filters, state })}
            aria-current={filters.state === state ? 'true' : undefined}
          >
            {t(`money.filter.${state}`)} <span className="filter-count">{list.counts[state]}</span>
          </a>
        ))}
      </nav>
      <div className="list-tools money-tools">
        <label className="inline-field">
          <span>{t('money.list.provider')}</span>
          <select value={filters.provider ?? ''} onChange={(e) => pick('provider', e.target.value)}>
            <option value="">{t('money.list.allProviders')}</option>
            {list.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-field">
          <span>{t('money.list.month')}</span>
          <select value={filters.month ?? ''} onChange={(e) => pick('month', e.target.value)}>
            <option value="">{t('money.list.allMonths')}</option>
            {list.months.map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
        <form role="search" onSubmit={find} className="booking-search">
          <label htmlFor="money-search" className="visually-hidden">
            {t('money.list.search')}
          </label>
          <input
            id="money-search"
            className="search"
            type="search"
            value={search}
            placeholder={t('money.list.search')}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="ghost">
            {t('money.list.find')}
          </button>
        </form>
      </div>
      {list.rows.length === 0 ? (
        <section className="card empty">
          <p>
            {filters.state || filters.provider || filters.month || filters.q
              ? t('money.list.noMatch')
              : t('money.list.empty')}
          </p>
        </section>
      ) : (
        <>
          {overflowing && <p className="muted small table-hint">{t('money.list.scrollHint')}</p>}
          <div ref={scrollBox} className="table-scroll card money-table-card">
            <table className="data-table money-table">
              <thead>
                <tr>
                  <th scope="col">{t('money.col.booking')}</th>
                  <th scope="col">{t('money.col.provider')}</th>
                  <th scope="col">{t('money.col.paid')}</th>
                  <th scope="col">{t('money.col.cancellation')}</th>
                  <th scope="col">{t('money.col.service')}</th>
                  <th scope="col">{t('money.col.status')}</th>
                  <th scope="col">{t('money.col.theirs')}</th>
                  <th scope="col">{t('money.col.ours')}</th>
                  <th scope="col">{t('money.col.payout')}</th>
                  <th scope="col">{t('money.col.refund')}</th>
                  <th scope="col">{t('money.col.actBy')}</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((row) => (
                  <MoneyRow key={row.id} row={row} today={list.today} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="muted small">
        {list.rows.length >= list.total
          ? t('money.list.all', { count: list.total })
          : t('money.list.shown', { shown: list.rows.length, count: list.total })}{' '}
        {t('money.list.actByNote')}
      </p>
      {list.rows.length < list.total && (
        <div className="actions">
          <button type="button" className="ghost" onClick={onMore}>
            {t('money.list.more', { count: Math.min(MONEY_PAGE, list.total - list.rows.length) })}
          </button>
        </div>
      )}
    </section>
  );
}

function MoneyRow({ row, today }: { row: MoneyRowView; today: string }) {
  const { t } = useTranslation();
  const free = freeWords(t, row);
  const refundCell =
    row.state === 'chargeback' && row.chargeback ? (
      <>
        {t('money.list.reversed', { amount: jod(row.chargeback.amount_fils) })}
        <span className="records-sub">{petraMoment(row.chargeback.at)}</span>
      </>
    ) : row.reason?.kind === 'refund' ? (
      <>
        {jod(row.state === 'refund_due' ? row.paid_fils - row.refunded_fils : row.refunded_fils)}
        <span className="records-sub">{reasonWords(t, row.reason)}</span>
      </>
    ) : row.reason?.kind === 'kept' ? (
      <>
        {t('money.list.noRefund')}
        <span className="records-sub">{reasonWords(t, row.reason)}</span>
      </>
    ) : (
      '—'
    );
  return (
    <tr>
      <td>
        <a className="booking-code nowrap" href={`#/money/${row.id}`}>
          {row.code}
        </a>
        <span className="records-sub">{row.visitor ?? t('money.visitorGone')}</span>
      </td>
      <td>
        {row.provider_name ?? t('money.providerGone')}
        <span className="records-sub">{row.listing_name}</span>
      </td>
      <td className="nowrap">{jod(row.paid_fils)}</td>
      <td>
        {ruleWords(t, row.cancellation)}
        {free && <span className="records-sub">{free}</span>}
      </td>
      <td className="nowrap">{shortDay(row.day)}</td>
      <td>
        <span className={`badge ${STATE_LOOK[row.state]}`}>{t(`money.badge.${row.state}`)}</span>
        <span className="records-sub">
          {[t(`money.stateNotes.${row.state}`), row.sandbox ? t('money.sandboxShort') : ''].filter(Boolean).join(' · ')}
        </span>
      </td>
      <td className="nowrap">{row.provider_fils > 0 ? jod(row.provider_fils) : '—'}</td>
      <td className="nowrap">{row.commission_fils > 0 ? jod(row.commission_fils) : '—'}</td>
      <td>
        {row.payout ? (
          <>
            <span className="payout-when">{t('money.list.paidOn', { date: shortDay(row.payout.paid_on) })}</span>
            <span className="records-sub">
              {unbroken(row.payout.number)}
              {row.payout.reference ? ` · ${t('money.list.ref', { ref: unbroken(row.payout.reference) })}` : ''}
            </span>
          </>
        ) : row.payout_day ? (
          <>
            <span className="payout-when">{shortDay(row.payout_day)}</span>
            {row.state === 'waiting' && <span className="records-sub">{t('money.list.onceTwenty')}</span>}
            {row.state === 'due' && row.payout_day < today && (
              <span className="badge status-in_review chip-line">{t('money.list.late')}</span>
            )}
          </>
        ) : (
          '—'
        )}
      </td>
      <td>{refundCell}</td>
      <td className="nowrap">
        {row.state === 'refund_due' ? (
          <span className="badge status-in_review">{t('money.list.sendNow')}</span>
        ) : row.act_by ? (
          row.act_by < today ? (
            <span className="muted">{t('money.list.untilPaid')}</span>
          ) : (
            shortDay(row.act_by)
          )
        ) : (
          '—'
        )}
      </td>
    </tr>
  );
}

export function MoneyPage({ filters }: { filters: MoneyFilters }) {
  const { t } = useTranslation();
  const [summary, setSummary] = useState<MoneySummaryView | null>(null);
  const [todo, setTodo] = useState<MoneyTodoView | null>(null);
  const [list, setList] = useState<MoneyListView | null>(null);
  const [limit, setLimit] = useState(MONEY_PAGE);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const [reportMonth, setReportMonth] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportError, setReportError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<MoneySummaryView>('/marketplace/money/summary'),
      api<MoneyTodoView>('/marketplace/money/todo'),
    ]).then(
      ([s, d]) => {
        if (!active) return;
        setSummary(s);
        setTodo(d);
      },
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [reload]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (filters.state) params.set('state', filters.state);
    if (filters.provider) params.set('provider', filters.provider);
    if (filters.month) params.set('month', filters.month);
    if (filters.q) params.set('q', filters.q);
    params.set('limit', String(limit));
    api<MoneyListView>(`/marketplace/money/bookings?${params.toString()}`).then(
      (res) => active && setList(res),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [filters, limit, reload]);

  // The report's month: last month by default (the one an accountant asks for), or one with services.
  const thisMonth = summary?.today.slice(0, 7) ?? null;
  const months = [...new Set([...(thisMonth ? [thisMonth] : []), ...(list?.months ?? [])])].sort().reverse();
  const chosenMonth = reportMonth ?? months[1] ?? months[0] ?? null;
  async function report() {
    if (!chosenMonth) return;
    setReporting(true);
    setReportError(null);
    try {
      await downloadMonthReport(t, chosenMonth);
    } catch (e) {
      setReportError(e);
    } finally {
      setReporting(false);
    }
  }

  return (
    <>
      <div className="page-head money-head">
        <div>
          <p className="eyebrow">{t('nav.groups.market')}</p>
          <h1>{t('money.title')}</h1>
          <p className="lede">{t('money.lede')}</p>
        </div>
        {months.length > 0 && (
          <div className="money-report">
            <label className="inline-field">
              <span>{t('money.report.month')}</span>
              <select value={chosenMonth ?? ''} onChange={(e) => setReportMonth(e.target.value)}>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthName(m)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="ghost with-icon" disabled={reporting} onClick={() => void report()}>
              <DownloadIcon size={16} aria-hidden="true" />
              {reporting ? t('app.loading') : t('money.report.download')}
            </button>
          </div>
        )}
      </div>
      {reportError !== null && <ErrorNotice error={reportError} />}
      {error !== null && <ErrorNotice error={error} />}
      {!summary && error === null && (
        <div className="money-tiles figures" aria-busy="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="figure skeleton" />
          ))}
        </div>
      )}
      {summary && (
        <>
          {summary.sandbox && <SandboxBanner />}
          <Tiles summary={summary} />
          <RefundsExplained />
        </>
      )}
      {todo && (
        <TodoSection
          todo={todo}
          done={done}
          onDone={(message) => {
            setDone(message);
            setReload((n) => n + 1);
            // The message shows where the action was: bring it into view.
            requestAnimationFrame(() => document.getElementById('money-done')?.scrollIntoView({ block: 'nearest' }));
          }}
        />
      )}
      {list && <MoneyTable filters={filters} list={list} onMore={() => setLimit((n) => n + MONEY_PAGE)} />}
    </>
  );
}

// ── A booking's money (board 2) ─────────────────────────────────────────────────────────────────

/** A step of the timeline in words: its title, and when, who and the rest. */
function stepWords(t: TFunction, s: TimelineStepView, view: MoneyBookingView): { title: string; line: string } {
  const when = s.at ? petraMoment(s.at) : null;
  const by = s.by ? t('money.step.by', { name: s.by }) : null;
  const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ');
  const amount = s.amount_fils !== null ? jod(s.amount_fils) : '';
  const sandbox = s.sandbox ? t('money.sandboxShort') : null;
  switch (s.kind) {
    case 'paid':
      return {
        title: t('money.step.paid', { amount }),
        line: join(when, by, s.number && t('money.step.receipt', { number: s.number }), sandbox),
      };
    case 'confirmed':
      return { title: t('money.step.confirmed'), line: join(when, by, s.tag === 'instant' && t('money.step.instant')) };
    case 'free_cancel_ended':
      return {
        title: t(s.ahead ? 'money.step.freeEnds' : 'money.step.freeEnded'),
        line: join(when, t('money.step.before', { rule: ruleWords(t, view.cancellation) })),
      };
    case 'service':
      return {
        title: t('money.step.service'),
        line: join(when, s.tag === 'not_checked_in' && t('money.step.notCheckedIn')),
      };
    case 'in_payout':
      return {
        title: t('money.step.inPayout', { date: s.payout_day ? shortDay(s.payout_day) : '' }),
        line: join(
          s.at && t('money.step.endOfDay', { date: shortDay(petraDate(new Date(s.at))) }),
          t('money.step.automatic'),
        ),
      };
    case 'paid_out':
      return s.ahead
        ? {
            title: t('money.step.paidTo', { name: view.provider_name ?? '' }),
            line: t('money.step.paidOutAhead'),
          }
        : {
            title: t('money.step.paidToAmount', { name: view.provider_name ?? '', amount }),
            line: join(
              s.at && shortDay(petraDate(new Date(s.at))),
              by,
              s.number,
              s.note && t('money.step.ref', { ref: s.note }),
              sandbox,
            ),
          };
    case 'refund_failed':
      return { title: t('money.step.refundFailed', { amount }), line: join(when, sandbox) };
    case 'refunded':
      return {
        title: t('money.step.refunded', { amount }),
        line: join(
          when,
          s.tag === 'by_hand' && t('money.step.byHand'),
          s.note && t('money.step.ref', { ref: s.note }),
          s.number && t('money.step.receipt', { number: s.number }),
          sandbox,
        ),
      };
    case 'no_show':
      return {
        title: t('money.step.noShow'),
        line: join(when, by, s.note && t('money.step.reason', { reason: s.note })),
      };
    case 'chargeback':
      return { title: t('money.step.chargeback', { amount }), line: join(when) };
    default:
      return {
        title: t(`money.step.${s.kind}`),
        line: join(when, by, s.note && t('money.step.reason', { reason: s.note })),
      };
  }
}

/** "Provider didn't show" (Q255, Q258): asked once more, with the reason both read. */
function NoShowCard({ view, onDone }: { view: MoneyBookingView; onDone: (v: MoneyBookingView) => void }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const refund = jod(view.paid_fils - view.refunded_fils);
  const visitor = view.visitor ?? t('money.theVisitor');
  async function mark(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await post<MoneyBookingView>(`/marketplace/money/bookings/${view.id}/no-show`, { reason }));
      marketplaceChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card" aria-labelledby="no-show-title">
      <h2 id="no-show-title">{t('money.noShow.title')}</h2>
      <p>{t('money.noShow.text', { amount: refund, provider: view.provider_name ?? '' })}</p>
      {error !== null && (
        <ErrorNotice error={error}>
          {error instanceof ApiError && error.code === 'not_allowed_now' && <span>{t('money.changed')}</span>}
        </ErrorNotice>
      )}
      {!asking ? (
        <>
          <div className="actions">
            <button type="button" className="danger" onClick={() => setAsking(true)}>
              {t('money.noShow.button')}
            </button>
          </div>
          <p className="muted small">{t('money.noShow.rule')}</p>
        </>
      ) : (
        <form onSubmit={(e) => void mark(e)} className="reject-form">
          <p>
            <strong>{t('money.noShow.ask', { code: view.code })}</strong>
          </p>
          <p>
            {t('money.noShow.askText', {
              visitor,
              amount: refund,
              date: view.payout_day ? shortDay(view.payout_day) : '—',
              provider: view.provider_name ?? '',
            })}
          </p>
          <TextAreaField
            id="no-show-reason"
            label={t('money.noShow.reason', { visitor })}
            rows={3}
            maxLength={BOOKING_REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={fieldError(error, 'reason')}
          />
          <div className="actions">
            <button type="submit" className="danger" disabled={busy || reason.trim() === ''}>
              {busy ? t('app.loading') : t('money.noShow.confirm', { amount: refund })}
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(false)}>
              {t('money.noShow.keep')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function MoneyBookingPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const [view, setView] = useState<MoneyBookingView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<MoneyBookingView>(`/marketplace/money/bookings/${id}`).then(
      (v) => active && setView(v),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [id, reload]);

  const back = (
    <a className="back" href="#/money">
      ← {t('money.title')}
    </a>
  );
  if (error !== null) {
    return (
      <>
        {back}
        <ErrorNotice error={error} />
      </>
    );
  }
  if (!view) return <p className="muted">{t('app.loading')}</p>;
  const v = view;
  const free = freeWords(t, v);
  const facts: { key: string; label: string; value: ReactNode }[] = [
    { key: 'paid', label: t('money.booking.paid'), value: jod(v.paid_fils) },
    ...(v.refunded_fils > 0
      ? [{ key: 'refunded', label: t('money.booking.refunded'), value: jod(v.refunded_fils) }]
      : []),
    { key: 'theirs', label: t('money.booking.theirs'), value: v.provider_fils > 0 ? jod(v.provider_fils) : '—' },
    { key: 'ours', label: t('money.booking.ours'), value: v.commission_fils > 0 ? jod(v.commission_fils) : '—' },
    {
      key: 'rule',
      label: t('money.booking.cancellation'),
      value: (
        <>
          {ruleWords(t, v.cancellation)}
          {free && <span className="records-sub">{free}</span>}
        </>
      ),
    },
    {
      key: 'payout',
      label: t('money.booking.payout'),
      value: v.payout
        ? t('money.booking.paidIn', {
            date: shortDay(v.payout.paid_on),
            number: v.payout.number,
          })
        : v.payout_day
          ? v.payout_total_fils !== null
            ? t('money.booking.inPayoutWith', {
                date: shortDay(v.payout_day),
                provider: v.provider_name ?? '',
                amount: jod(v.payout_total_fils),
              })
            : v.state === 'waiting'
              ? t('money.booking.waiting', { date: shortDay(v.payout_day) })
              : shortDay(v.payout_day)
          : '—',
    },
    {
      key: 'actBy',
      label: t('money.booking.actBy'),
      value: v.act_by
        ? v.act_by < petraDate(new Date())
          ? t('money.booking.actByLate')
          : t('money.booking.actByText', { date: shortDay(v.act_by) })
        : '—',
    },
  ];
  return (
    <>
      {back}
      {v.sandbox && <SandboxBanner />}
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('money.title')}</p>
          <h1 className="booking-title">
            {v.code} · {v.listing_name}
          </h1>
          <p>
            <span className={`badge ${STATE_LOOK[v.state]}`}>{stateWords(t, v.state)}</span>
            {v.reason && <span className="badge">{reasonWords(t, v.reason)}</span>}
          </p>
          <p className="muted">
            {[
              v.provider_name ?? t('money.providerGone'),
              v.visitor ?? t('money.visitorGone'),
              petraMoment(v.starts_at),
              t('money.booking.guests', { count: v.guests }),
            ].join(' · ')}
          </p>
        </div>
      </div>
      {done && <Notice kind="success">{done}</Notice>}
      <div className="money-booking">
        <section className="card" aria-labelledby="timeline-title">
          <h2 id="timeline-title">{t('money.booking.timeline')}</h2>
          <ol className="timeline">
            {v.timeline.map((s, i) => {
              const words = stepWords(t, s, v);
              return (
                <li key={`${s.kind}-${i}`} className={s.ahead ? 'ahead' : undefined}>
                  <span className="timeline-dot" aria-hidden="true" />
                  <div>
                    <p className="timeline-title">{words.title}</p>
                    {words.line && <p className="muted small">{words.line}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="muted small">{t('money.booking.otherSteps')}</p>
        </section>
        <div className="money-side">
          <section className="card" aria-labelledby="money-title">
            <h2 id="money-title">{t('money.booking.money')}</h2>
            <dl className="facts">
              {facts.map((f) => (
                <div key={f.key} className="fact-pair">
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
            <p>
              <a className="card-link" href={`#/bookings/${v.id}`}>
                {t('money.booking.openBooking')}
              </a>
            </p>
          </section>
          {v.can_refund && (
            <section className="card attention" aria-labelledby="refund-title">
              <h2 id="refund-title">{t('money.booking.refundTitle')}</h2>
              <p className="muted">{t('money.todo.refundFailed')}</p>
              <RefundActions
                bookingId={v.id}
                onDone={(message) => {
                  setDone(message);
                  setReload((n) => n + 1);
                }}
              />
            </section>
          )}
          {v.can_no_show && (
            <NoShowCard
              view={v}
              onDone={(next) => {
                setView(next);
                setDone(t('money.noShow.done'));
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}

// ── Mark paid (board 3) ─────────────────────────────────────────────────────────────────────────

/** A fee typed in JOD ("0.5", "1.250"), in fils; null when empty; undefined when it isn't an amount. */
function feeFils(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return /^\d{1,5}(\.\d{1,3})?$/.test(trimmed) ? Math.round(Number(trimmed) * 1000) : undefined;
}

/** The payout details in full, one copyable line each. */
function DetailsLines({ details, amount }: { details: PayoutDetailsShown; amount: number }) {
  const { t } = useTranslation();
  const lines: { key: string; label: string; value: string; copy: boolean }[] = [
    { key: 'how', label: t('money.pay.how'), value: t(`money.methods.${details.method}`), copy: false },
    { key: 'holder', label: t('money.pay.holder'), value: details.holder_name, copy: true },
    ...(details.method === 'iban'
      ? [
          ...(details.bank_name
            ? [{ key: 'bank', label: t('money.pay.bank'), value: details.bank_name, copy: true }]
            : []),
          { key: 'iban', label: t('money.pay.iban'), value: details.iban.replace(/(.{4})/g, '$1 ').trim(), copy: true },
        ]
      : details.method === 'cliq_alias'
        ? [{ key: 'alias', label: t('money.pay.alias'), value: details.alias, copy: true }]
        : [{ key: 'mobile', label: t('money.pay.mobile'), value: details.mobile, copy: true }]),
    { key: 'amount', label: t('money.pay.amount'), value: jod(amount), copy: true },
  ];
  return (
    <dl className="facts pay-details">
      {lines.map((l) => (
        <div key={l.key} className="fact-pair">
          <dt>{l.label}</dt>
          <dd>
            <span className="pay-value">{l.value}</span>
            {l.copy && (
              <CopyButton
                value={l.key === 'amount' ? formatJod(amount) : l.value.replace(/\s/g, l.key === 'iban' ? '' : ' ')}
                label={l.label}
              />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MarkPaidPage({ providerId }: { providerId: string }) {
  const { t } = useTranslation();
  const [view, setView] = useState<PayoutToPayView | null>(null);
  const [details, setDetails] = useState<PayoutDetailsShown | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [detailsError, setDetailsError] = useState<unknown>(null);
  const [reference, setReference] = useState('');
  const [fee, setFee] = useState('');
  const [paidOn, setPaidOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [paid, setPaid] = useState<PayoutStatementView | null>(null);

  useEffect(() => {
    let active = true;
    api<PayoutToPayView>(`/marketplace/money/payouts/${providerId}`).then(
      (v) => {
        if (!active) return;
        setView(v);
        setPaidOn(v.today);
        // The full details, for the transfer: the API records each look in the change log.
        if (v.details && v.amount_fils > 0) {
          post<PayoutDetailsShown>(`/marketplace/money/payouts/${providerId}/details`, {}).then(
            (d) => active && setDetails(d),
            (e: unknown) => active && setDetailsError(e),
          );
        }
      },
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, [providerId]);

  const back = (
    <a className="back" href="#/money">
      ← {t('money.title')}
    </a>
  );
  if (loadError !== null) {
    return (
      <>
        {back}
        <ErrorNotice error={loadError} />
      </>
    );
  }
  if (!view) return <p className="muted">{t('app.loading')}</p>;
  const v = view;
  const feeValue = feeFils(fee);
  const changedDays = v.details ? daysBetween(petraDate(new Date(v.details.updated_at)), v.today) : null;

  async function markPaid(event: FormEvent) {
    event.preventDefault();
    if (feeValue === undefined) return;
    setBusy(true);
    setError(null);
    try {
      const statement = await post<PayoutStatementView>(`/marketplace/money/payouts/${providerId}`, {
        amount_fils: v.amount_fils,
        reference,
        fee_fils: feeValue,
        paid_on: paidOn,
      });
      setPaid(statement);
      marketplaceChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (paid) {
    return (
      <>
        {back}
        <Notice kind="success">
          {t('money.pay.done', {
            number: unbroken(paid.number),
            provider: v.provider_name,
            amount: jod(paid.amount_fils),
          })}
        </Notice>
        <p>
          <a className="primary button-link" href="#/money">
            {t('money.pay.backToMoney')}
          </a>
        </p>
      </>
    );
  }

  return (
    <>
      {back}
      {v.sandbox && <SandboxBanner />}
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('money.pay.eyebrow')}</p>
          <h1>
            {v.amount_fils > 0
              ? t('money.pay.title', { provider: v.provider_name, amount: jod(v.amount_fils) })
              : t('money.pay.titleNothing', { provider: v.provider_name })}
          </h1>
          {v.amount_fils > 0 && (
            <p className="muted">
              {t('money.pay.lede', {
                date: shortDay(v.payout.payout_day),
                last: shortDay(v.payout.last_service_day),
                count: v.bookings,
              })}
            </p>
          )}
        </div>
      </div>
      {v.amount_fils === 0 ? (
        <section className="card empty">
          <p>{t('money.pay.nothing', { provider: v.provider_name })}</p>
          {v.last_payout && (
            <p className="muted">
              {t('money.pay.lastPayout', {
                number: unbroken(v.last_payout.number),
                amount: jod(v.last_payout.amount_fils),
                date: shortDay(v.last_payout.paid_on),
              })}
            </p>
          )}
          <a className="ghost button-link" href="#/money">
            {t('money.pay.backToMoney')}
          </a>
        </section>
      ) : !v.details ? (
        <section className="card">
          <p>{t('money.pay.noDetails', { provider: v.provider_name })}</p>
          <p className="muted small">
            {v.asked_at ? t('money.todo.asked', { when: petraMoment(v.asked_at) }) : t('money.todo.notAsked')}
          </p>
        </section>
      ) : (
        <>
          {changedDays !== null && changedDays <= 7 && (
            <div className="notice warning" role="note">
              <p>
                <strong>
                  {changedDays <= 0
                    ? t('money.pay.changedTitleToday', { time: petraTime(new Date(v.details.updated_at)) })
                    : t('money.pay.changedTitle', { count: changedDays, when: petraMoment(v.details.updated_at) })}
                </strong>
              </p>
              <p>{t('money.pay.changedText', { provider: v.provider_name })}</p>
            </div>
          )}
          <div className="money-booking">
            <section className="card" aria-labelledby="send-title">
              <h2 id="send-title">{t('money.pay.step1')}</h2>
              {detailsError !== null && <ErrorNotice error={detailsError} />}
              {!details && detailsError === null && <p className="muted">{t('app.loading')}</p>}
              {details && <DetailsLines details={details} amount={v.amount_fils} />}
              <p className="muted small">{t('money.pay.onlyYou')}</p>
              <h3>{t('money.pay.inThis')}</h3>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('money.col.booking')}</th>
                      <th scope="col">{t('money.col.service')}</th>
                      <th scope="col">{t('money.pay.listing')}</th>
                      <th scope="col">{t('money.col.paid')}</th>
                      <th scope="col">{t('money.pay.eighty')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.lines.map((l) => (
                      <tr key={l.booking_id}>
                        <td>
                          <a className="booking-code" href={`#/money/${l.booking_id}`}>
                            {l.code}
                          </a>
                        </td>
                        <td>{shortDay(l.day)}</td>
                        <td>{l.listing_name}</td>
                        <td>{jod(l.total_fils)}</td>
                        <td>{jod(l.provider_fils)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="card" aria-labelledby="mark-title">
              <h2 id="mark-title">{t('money.pay.step2')}</h2>
              {error !== null && (
                <ErrorNotice error={error}>
                  {error instanceof ApiError && error.code === 'payout_changed' && <span>{t('money.changed')}</span>}
                </ErrorNotice>
              )}
              <form onSubmit={(e) => void markPaid(e)}>
                <Field
                  id="pay-reference"
                  label={t('money.pay.reference')}
                  hint={t('money.pay.referenceHint')}
                  value={reference}
                  maxLength={100}
                  onChange={(e) => setReference(e.target.value)}
                  error={fieldError(error, 'reference')}
                />
                <Field
                  id="pay-fee"
                  label={t('money.pay.fee')}
                  hint={t('money.pay.feeHint', { provider: v.provider_name, amount: jod(v.amount_fils) })}
                  inputMode="decimal"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  error={feeValue === undefined ? t('money.pay.feeInvalid') : fieldError(error, 'fee_fils')}
                />
                <Field
                  id="pay-on"
                  label={t('money.pay.paidOn')}
                  type="date"
                  value={paidOn}
                  max={v.today}
                  onChange={(e) => setPaidOn(e.target.value)}
                  error={fieldError(error, 'paid_on')}
                />
                <div className="actions">
                  <button type="submit" className="primary" disabled={busy || feeValue === undefined || paidOn === ''}>
                    {busy ? t('app.loading') : t('money.pay.submit', { amount: jod(v.amount_fils) })}
                  </button>
                </div>
                <p className="muted small">
                  {t('money.pay.after', { provider: v.provider_name, number: unbroken(v.number) })}
                </p>
              </form>
            </section>
          </div>
        </>
      )}
    </>
  );
}
