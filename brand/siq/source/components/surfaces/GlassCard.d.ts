export interface GlassCardProps {
  /** 24 (p-6), 32 (p-8) or 40 (p-10) on site. */
  padding?: number | string;
  /** white/5 → white/10 on hover. */
  hover?: boolean;
  radius?: number;
  align?: 'left' | 'center';
  children?: React.ReactNode;
  style?: React.CSSProperties;
}
export declare function GlassCard(props: GlassCardProps): JSX.Element;
