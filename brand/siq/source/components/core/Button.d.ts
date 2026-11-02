/**
 * Pill CTA button.
 * @startingPoint section="Core" subtitle="Red primary, sand secondary, sand glow CTA" viewport="700x260"
 */
export interface ButtonProps {
  /** primary = siq-red "Book Now"; secondary = sand "Learn More"; glow = sand + glow, bold ("Explore More Games"); link = sand text. */
  variant?: 'primary' | 'secondary' | 'glow' | 'link';
  size?: 'sm' | 'md' | 'lg';
  /** Lucide icon name rendered after the label (e.g. "ArrowRight", "Send"). */
  icon?: string;
  iconLeft?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  href?: string;
  type?: 'button' | 'submit';
  onClick?: (e: any) => void;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}
export declare function Button(props: ButtonProps): JSX.Element;
