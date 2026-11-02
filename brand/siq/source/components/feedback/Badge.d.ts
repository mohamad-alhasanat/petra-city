export interface BadgeProps {
  children?: React.ReactNode;
  /** red = "Coming Soon" (source); sand / glass are tonal variants. */
  tone?: 'red' | 'sand' | 'glass';
}
export declare function Badge(props: BadgeProps): JSX.Element;
