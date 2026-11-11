// A review's limits (stage D, Mohamad 2026-11-11; Q122–Q125). The rules, requests and views are in reviews.ts; these
// constants stand alone so the table's schema (model.ts) can use them.

/** The most characters a review's words have (they are optional). */
export const REVIEW_TEXT_MAX = 1000;
/** Stars: 1 to 5. */
export const MAX_STARS = 5;
/** A listing's average shows on its page, its card and the map's preview from its third review (Q124). */
export const RATING_FROM_REVIEWS = 3;
/** The newest reviews of a listing the app carries; the average and the count cover them all. */
export const PACK_REVIEWS_SHOWN = 50;
/** The longest reason a provider gives when reporting a review (D2), and Petra City when removing one (D3). */
export const REVIEW_REASON_MAX = 500;
