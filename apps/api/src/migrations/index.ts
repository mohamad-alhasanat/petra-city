// Every migration, in order. They are imported (not read from a folder) so they are bundled into server.cjs.
// Add new migrations at the end; never edit or reorder one that has run on the server.
import type { Migration } from './helpers.ts';
import { migration as m001 } from './001_users_and_access.ts';
import { migration as m002 } from './002_content.ts';
import { migration as m003 } from './003_operations.ts';
import { migration as m004 } from './004_published_copy.ts';
import { migration as m005 } from './005_exit_points.ts';
import { migration as m006 } from './006_recommended.ts';
import { migration as m007 } from './007_offers.ts';
import { migration as m008 } from './008_accounts.ts';
import { migration as m009 } from './009_providers.ts';
import { migration as m010 } from './010_legal_consent.ts';
import { migration as m011 } from './011_guided_tours.ts';
import { migration as m012 } from './012_provider_listings.ts';
import { migration as m013 } from './013_no_archive.ts';
import { migration as m014 } from './014_options.ts';
import { migration as m015 } from './015_photos_and_visuals.ts';
import { migration as m016 } from './016_listing_drafts_and_details.ts';
import { migration as m017 } from './017_listing_availability.ts';
import { migration as m018 } from './018_business_profile.ts';
import { migration as m019 } from './019_notifications_and_updates.ts';
import { migration as m020 } from './020_booking_rules.ts';
import { migration as m021 } from './021_bookings.ts';
import { migration as m022 } from './022_petra_city_cancels.ts';
import { migration as m023 } from './023_reviews.ts';
import { migration as m024 } from './024_review_notifications.ts';
import { migration as m025 } from './025_review_decisions.ts';
import { migration as m026 } from './026_tour_guides_apart.ts';
import { migration as m027 } from './027_safe_points.ts';
import { migration as m028 } from './028_option_suggestions.ts';
import { migration as m029 } from './029_several_types.ts';
import { migration as m030 } from './030_payments.ts';
import { migration as m031 } from './031_first_published.ts';
import { migration as m032 } from './032_listing_details.ts';
import { migration as m033 } from './033_activity_options.ts';
import { migration as m034 } from './034_booking_versions.ts';
import { migration as m035 } from './035_licence_documents.ts';
import { migration as m036 } from './036_transport_booking.ts';
import { migration as m037 } from './037_stay_details.ts';
import { migration as m038 } from './038_stay_booking.ts';
import { migration as m039 } from './039_restaurant_details.ts';
import { migration as m040 } from './040_payouts.ts';
import { migration as m041 } from './041_payout_notifications.ts';
import { migration as m042 } from './042_account_google.ts';
import { migration as m043 } from './043_trip_planner.ts';
import { migration as m044 } from './044_vehicle_features.ts';
import { migration as m045 } from './045_shared_departures.ts';

export type { Migration } from './helpers.ts';
export const MIGRATIONS: readonly Migration[] = [
  m001,
  m002,
  m003,
  m004,
  m005,
  m006,
  m007,
  m008,
  m009,
  m010,
  m011,
  m012,
  m013,
  m014,
  m015,
  m016,
  m017,
  m018,
  m019,
  m020,
  m021,
  m022,
  m023,
  m024,
  m025,
  m026,
  m027,
  m028,
  m029,
  m030,
  m031,
  m032,
  m033,
  m034,
  m035,
  m036,
  m037,
  m038,
  m039,
  m040,
  m041,
  m042,
  m043,
  m044,
  m045,
];
