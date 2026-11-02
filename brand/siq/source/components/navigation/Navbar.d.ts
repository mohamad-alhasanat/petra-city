/**
 * Fixed blurred top bar with logo, links and red CTA.
 * @startingPoint section="Navigation" subtitle="SIQ site header" viewport="1280x112"
 */
export interface NavbarProps {
  links?: string[];
  active?: string;
  onNavigate?: (link: string) => void;
  /** White-wordmark logo for dark grounds. */
  logoSrc?: string;
  ctaLabel?: string;
  onCta?: () => void;
  /** "fixed" in product; "relative" for previews. */
  position?: 'fixed' | 'relative' | 'sticky' | 'absolute';
}
export declare function Navbar(props: NavbarProps): JSX.Element;
