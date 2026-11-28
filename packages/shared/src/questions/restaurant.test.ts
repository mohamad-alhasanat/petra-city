import { describe, expect, it } from 'vitest';
import { PlaceInputSchema, publishProblems } from '../content.ts';
import { listingColumns, listingFromRecord, sendProblems } from '../listings.ts';
import type { ListingInput } from '../listings.ts';
import { MAX_MENU_DISHES, MAX_MENU_SECTIONS } from '../model.ts';
import type { RestaurantAnswers } from '../model.ts';
import { listingQuality } from '../quality.ts';
import { qualityFacts } from '../ranking.ts';
import {
  NO_RESTAURANT_INPUT,
  RestaurantInputSchema,
  dishesFor,
  menuPreview,
  menuPriced,
  priceLevelRank,
  readyMenu,
  restaurantAnswered,
  restaurantColumns,
  restaurantDietary,
  restaurantInputOf,
  restaurantOf,
  restaurantProblems,
} from './restaurant.ts';
import type { DishInput, MenuSectionInput, RestaurantInput } from './restaurant.ts';

const dish = (name: string, extra: Partial<DishInput> = {}): DishInput => ({
  name,
  description: '',
  price_fils: null,
  dietary: [],
  ...extra,
});
const section = (name: string, dishes: DishInput[]): MenuSectionInput => ({ name, dishes });

const full: RestaurantInput = {
  meals: ['lunch', 'dinner'],
  price_level: 'mid_range',
  features: ['outdoor_terrace', 'wifi'],
  dietary: ['halal'],
  alcohol: 'none',
  reservations: 'recommended',
  menu_tax: 'included',
  menu: [
    section('Test starters', [
      dish('Test soup', { description: 'Test lentils', price_fils: 2500, dietary: ['vegan'] }),
      dish('Test hummus', { price_fils: 3000, dietary: ['vegetarian', 'gluten_free'] }),
      dish('Test salad', { price_fils: 3500, dietary: ['vegan'] }),
    ]),
    section('Test mains', [
      dish('Test lamb', { price_fils: 9500, dietary: ['halal'] }),
      dish('Test chicken', { price_fils: 8000 }),
      dish('Test fish of the day'),
    ]),
    section('Test drinks', [dish('Test tea', { price_fils: 1000, dietary: ['vegan'] })]),
  ],
};

const answersOf = (input: RestaurantInput): RestaurantAnswers => {
  const answers = restaurantColumns(input);
  if (!answers) throw new Error('no answers');
  return answers;
};

const listing = (input: RestaurantInput | null, extra: Partial<ListingInput> = {}): ListingInput => ({
  name: 'Test restaurant',
  description: 'A test restaurant for the tests.',
  kind: 'jordanian',
  kinds: ['jordanian'],
  lng: 35.44,
  lat: 30.32,
  phone: '+000 00 000 0000',
  whatsapp: null,
  website: null,
  hours: null,
  price_fils: null,
  price_unit: null,
  price_info: null,
  duration_min: null,
  included: [],
  not_included: [],
  languages: [],
  wheelchair: null,
  stroller: null,
  booking_timing: null,
  start_times: [],
  book_until_hours: null,
  max_guests: null,
  instant_confirm: false,
  meeting_point: null,
  places: null,
  tour: null,
  experience: null,
  transport: null,
  stay: null,
  restaurant: input,
  ...extra,
});

describe('a restaurant’s answers (Q238–Q245)', () => {
  it('keeps nothing when nothing is said, and every answer as the app keeps it', () => {
    expect(restaurantColumns(NO_RESTAURANT_INPUT)).toBeNull();
    const answers = answersOf({ ...full, meals: ['lunch', 'lunch', 'dinner'] });
    expect(answers.meals).toEqual(['lunch', 'dinner']);
    expect(answers.price_level).toBe('mid_range');
    expect(answers.menu?.[0]?.name).toEqual({ en: 'Test starters' });
    expect(answers.menu?.[0]?.dishes[0]).toEqual({
      name: { en: 'Test soup' },
      description: { en: 'Test lentils' },
      price_fils: 2500,
      dietary: ['vegan'],
    });
    // A dish without words, price or tags keeps nulls.
    expect(answers.menu?.[1]?.dishes[2]).toEqual({
      name: { en: 'Test fish of the day' },
      description: null,
      price_fils: null,
      dietary: null,
    });
    // Only a price level said is still an answer.
    expect(answersOf({ ...NO_RESTAURANT_INPUT, price_level: 'budget' }).menu).toBeNull();
  });

  it('gives the form back what it kept', () => {
    expect(restaurantInputOf(answersOf(full))).toEqual(full);
    expect(restaurantInputOf(null)).toEqual(NO_RESTAURANT_INPUT);
  });

  it('reads a damaged copy as none', () => {
    expect(restaurantOf({ details: { restaurant: { price_level: 'cheap' } } })).toBeNull();
    expect(restaurantOf({ details: null })).toBeNull();
    expect(restaurantOf({ details: { restaurant: answersOf(full) } })?.price_level).toBe('mid_range');
  });

  it('keeps the menu within its limits (canvas READ ME)', () => {
    const problem = (input: unknown) => {
      const parsed = RestaurantInputSchema.safeParse(input);
      return parsed.success ? null : parsed.error.issues[0]?.message;
    };
    const sections = Array.from({ length: MAX_MENU_SECTIONS + 1 }, (_, i) => section(`S${i}`, [dish('D')]));
    expect(problem({ menu: sections })).toBe('too_many_sections');
    const many = Array.from({ length: 13 }, () => dish('D'));
    expect(problem({ menu: Array.from({ length: 12 }, () => section('S', many)) })).toBe('too_many_dishes');
    expect(
      problem({
        menu: [
          section(
            'S',
            Array.from({ length: MAX_MENU_DISHES }, () => dish('D')),
          ),
        ],
      }),
    ).toBeNull();
    expect(problem({ menu: [section('x'.repeat(41), [])] })).toBe('text_too_long');
    expect(problem({ menu: [section('S', [dish('x'.repeat(61))])] })).toBe('text_too_long');
    expect(problem({ menu: [section('S', [dish('D', { description: 'x'.repeat(161) })])] })).toBe('text_too_long');
    expect(problem({ menu: [section('S', [dish('D', { price_fils: -1 })])] })).toBe('number_invalid');
    expect(problem({ price_level: 'cheap' })).toBe('choice_required');
    expect(problem({ alcohol: 'sometimes' })).toBe('choice_required');
  });

  it('needs each section named and with a dish, each dish named, and no contact details (Q89)', () => {
    const answers = answersOf({
      ...NO_RESTAURANT_INPUT,
      menu: [
        section('', [dish('Test dish')]),
        section('Test empty', []),
        section('Test mains', [dish(''), dish('Call 0791234567'), dish('Test', { description: 'www.example.com' })]),
      ],
    });
    expect(restaurantProblems(answers, 'restaurant')).toEqual([
      { field: 'restaurant.menu.0.name', message: 'text_required' },
      { field: 'restaurant.menu.1.dishes', message: 'dish_needed' },
      { field: 'restaurant.menu.2.dishes.0.name', message: 'text_required' },
      { field: 'restaurant.menu.2.dishes.1.name', message: 'contact_in_text' },
      { field: 'restaurant.menu.2.dishes.2.description', message: 'contact_in_text' },
    ]);
    // Petra City's own words are its own.
    expect(restaurantProblems(answers, 'details.restaurant', { contact: false }).map((p) => p.message)).toEqual([
      'text_required',
      'dish_needed',
      'text_required',
    ]);
    expect(restaurantProblems(answersOf(full), 'restaurant')).toEqual([]);
    expect(restaurantProblems(null, 'restaurant')).toEqual([]);
  });
});

describe('what visitors see', () => {
  it('shows only named sections with named dishes', () => {
    const answers = answersOf({
      ...NO_RESTAURANT_INPUT,
      menu: [section('Test', [dish(''), dish('Test dish')]), section('', [dish('Lost')]), section('Empty', [])],
    });
    expect(readyMenu(answers).map((s) => s.dishes.map((d) => d.name?.en))).toEqual([['Test dish']]);
  });

  it('previews a long menu and shows a short one in full (canvas board 2)', () => {
    const preview = menuPreview(answersOf(full));
    expect(preview.total).toBe(7);
    expect(preview.more).toBe(true);
    expect(preview.sections.map((s) => s.dishes.map((d) => d.name?.en))).toEqual([
      ['Test soup', 'Test hummus'],
      ['Test lamb', 'Test chicken'],
    ]);
    const short = answersOf({ ...full, menu: full.menu.slice(0, 2) });
    expect(menuPreview(short)).toMatchObject({ total: 6, more: false });
    expect(menuPreview(short).sections[1]?.dishes).toHaveLength(3);
    expect(menuPreview(null)).toEqual({ sections: [], total: 0, more: false });
  });

  it('shows the tax line only for a priced menu (Q239)', () => {
    expect(menuPriced(readyMenu(answersOf(full)))).toBe(true);
    const unpriced = answersOf({ ...NO_RESTAURANT_INPUT, menu: [section('Test', [dish('Test dish')])] });
    expect(menuPriced(readyMenu(unpriced))).toBe(false);
  });

  it('meets a dietary need by its own answer or a dish’s tag, and the full menu filters dishes', () => {
    expect(restaurantDietary(answersOf(full)).sort()).toEqual(['gluten_free', 'halal', 'vegan', 'vegetarian']);
    expect(restaurantDietary(null)).toEqual([]);
    const menu = readyMenu(answersOf(full));
    expect(dishesFor(menu, ['vegan']).map((s) => s.dishes.map((d) => d.name?.en))).toEqual([
      ['Test soup', 'Test salad'],
      ['Test tea'],
    ]);
    expect(dishesFor(menu, ['vegetarian', 'gluten_free']).map((s) => s.name?.en)).toEqual(['Test starters']);
    expect(dishesFor(menu, [])).toEqual(menu);
  });

  it('sorts Budget first and a restaurant without a level last', () => {
    expect(['upscale', null, 'budget', 'mid_range'].map((l) => priceLevelRank(l as never))).toEqual([2, 3, 0, 1]);
  });
});

describe('a restaurant listing', () => {
  it('writes its answers in details, and keeps the ones it has when an older app sends none', () => {
    const columns = listingColumns('restaurant', listing(full));
    expect(columns.details).toEqual({ restaurant: answersOf(full) });
    expect(listingColumns('restaurant', listing(NO_RESTAURANT_INPUT)).details).toBeNull();
    expect('details' in listingColumns('restaurant', listing(null))).toBe(false);
    const record = { ...columns, category: 'food', name: { en: 'Test restaurant' } };
    expect(listingFromRecord('places', record).restaurant).toEqual(full);
  });

  it('cannot be sent with a menu that needs something', () => {
    const bad = { ...full, menu: [section('Test', [])] };
    expect(sendProblems('restaurant', listing(bad), 3)).toEqual([
      { field: 'restaurant.menu.0.dishes', message: 'dish_needed' },
    ]);
    expect(sendProblems('restaurant', listing(full), 3)).toEqual([]);
    expect(sendProblems('restaurant', listing(null), 3)).toEqual([]);
  });

  it('counts its price level as its price', () => {
    const level = listing({ ...NO_RESTAURANT_INPUT, price_level: 'budget' }, { description: 'x'.repeat(130) });
    expect(listingQuality('restaurant', level, 3).level).toBe('good');
    expect(listingQuality('restaurant', listing(null, { description: 'x'.repeat(130) }), 3).tips).toEqual([
      { kind: 'price_range' },
    ]);
  });

  it('counts its own answers in the listing quality, in place of what is included', () => {
    const facts = qualityFacts('places', 'restaurants', {
      gallery: [],
      description: { en: 'Test' },
      details: { restaurant: answersOf({ ...NO_RESTAURANT_INPUT, price_level: 'upscale', meals: ['dinner'] }) },
    });
    expect(facts.priced).toBe(true);
    expect(facts.details).toEqual([
      { key: 'languages', answered: false },
      { key: 'wheelchair', answered: false },
      { key: 'stroller', answered: false },
      { key: 'restaurant_meals', answered: true },
      { key: 'restaurant_features', answered: false },
      { key: 'restaurant_dietary', answered: false },
      { key: 'restaurant_menu', answered: false },
    ]);
    const answers = answersOf(full);
    for (const key of ['restaurant_meals', 'restaurant_features', 'restaurant_dietary', 'restaurant_menu'] as const) {
      expect(restaurantAnswered(answers, key)).toBe(true);
      expect(restaurantAnswered(null, key)).toBe(false);
    }
    // Dish tags alone answer the dietary options.
    const tagged = answersOf({ ...NO_RESTAURANT_INPUT, menu: [section('T', [dish('D', { dietary: ['vegan'] })])] });
    expect(restaurantAnswered(tagged, 'restaurant_dietary')).toBe(true);
  });
});

describe('the dashboard', () => {
  const place = (restaurant: unknown) => ({
    name: { en: 'Test restaurant' },
    category: 'food',
    details: { restaurant },
  });

  it('keeps a restaurant’s answers as the app keeps them', () => {
    const answers = answersOf(full);
    const parsed = PlaceInputSchema.safeParse(place(answers));
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.details?.restaurant).toEqual(answers);
    const empty = PlaceInputSchema.safeParse(place({ menu: [], meals: [] }));
    expect(empty.success && empty.data.details?.restaurant).toBeNull();
  });

  it('names the box with a problem', () => {
    const sections = Array.from({ length: 13 }, () => ({ name: { en: 'S' }, dishes: [] }));
    const parsed = PlaceInputSchema.safeParse(place({ menu: sections }));
    expect(parsed.success ? null : parsed.error.issues[0]).toMatchObject({
      path: ['details', 'restaurant', 'menu'],
      message: 'too_many_sections',
    });
  });

  it('cannot publish a menu that needs something', () => {
    const record = {
      name: { en: 'Test restaurant' },
      category: 'food',
      lng: 35.44,
      lat: 30.32,
      provider_id: '01HX0000000000000000000009',
      details: { restaurant: answersOf({ ...full, menu: [section('Test', [dish('See test.com')])] }) },
    };
    expect(publishProblems('places', record, { sourceType: null })).toEqual([
      { field: 'details.restaurant.menu.0.dishes.0.name', message: 'contact_in_text' },
    ]);
  });
});
