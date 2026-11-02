export interface IconButtonProps {
  /** Lucide icon name. */
  icon: string;
  /** social = 40px footer circle, red on hover; close = 32px modal close; overlay = 48px lightbox close. */
  variant?: 'social' | 'close' | 'overlay';
  size?: number;
  label?: string;
  href?: string;
  onClick?: (e: any) => void;
  style?: React.CSSProperties;
}
export declare function IconButton(props: IconButtonProps): JSX.Element;
