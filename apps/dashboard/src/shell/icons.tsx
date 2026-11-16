// The dashboard's icons (E1, Q138): Lucide, outline, 2 px, the set the app uses. The names are in shell/menu.ts.
import type { LucideIcon } from 'lucide-react';
import {
  BadgePercentIcon,
  BedDoubleIcon,
  BinocularsIcon,
  BookOpenIcon,
  BusIcon,
  CalendarCheckIcon,
  ClipboardCheckIcon,
  CompassIcon,
  FlagIcon,
  FootprintsIcon,
  HardDriveIcon,
  HouseIcon,
  ImageIcon,
  LandmarkIcon,
  LifeBuoyIcon,
  ListChecksIcon,
  MapIcon,
  MapPinIcon,
  MegaphoneIcon,
  MountainIcon,
  RouteIcon,
  ScrollTextIcon,
  SettingsIcon,
  StarIcon,
  StoreIcon,
  TicketIcon,
  TriangleAlertIcon,
  UserCogIcon,
  UsersIcon,
  UtensilsIcon,
} from 'lucide-react';
import type { IconName } from './menu.ts';

const ICONS: Readonly<Record<IconName, LucideIcon>> = {
  house: HouseIcon,
  store: StoreIcon,
  'clipboard-check': ClipboardCheckIcon,
  users: UsersIcon,
  'calendar-check': CalendarCheckIcon,
  star: StarIcon,
  megaphone: MegaphoneIcon,
  compass: CompassIcon,
  landmark: LandmarkIcon,
  ticket: TicketIcon,
  flag: FlagIcon,
  utensils: UtensilsIcon,
  'bed-double': BedDoubleIcon,
  binoculars: BinocularsIcon,
  bus: BusIcon,
  'badge-percent': BadgePercentIcon,
  'life-buoy': LifeBuoyIcon,
  map: MapIcon,
  footprints: FootprintsIcon,
  'map-pin': MapPinIcon,
  'triangle-alert': TriangleAlertIcon,
  route: RouteIcon,
  mountain: MountainIcon,
  'scroll-text': ScrollTextIcon,
  settings: SettingsIcon,
  'hard-drive': HardDriveIcon,
  'list-checks': ListChecksIcon,
  image: ImageIcon,
  'user-cog': UserCogIcon,
  'book-open': BookOpenIcon,
};

/** An icon beside its words: decoration, so screen readers skip it. */
export function Glyph({ name, size = 20 }: { name: IconName; size?: number }) {
  const Icon = ICONS[name];
  return <Icon className="glyph" size={size} strokeWidth={2} aria-hidden="true" focusable="false" />;
}
