export interface FeatureCardProps {
  /** Lucide icon, rendered in siq-red. */
  icon: string;
  title: string;
  description?: string;
  /** 32 (Home), 40 (About), 48 (Partners). */
  iconSize?: number;
  /** 20 (Home), 24 (About), 30 (Partners). */
  titleSize?: number;
  padding?: number;
  align?: 'left' | 'center';
  hover?: boolean;
  children?: React.ReactNode;
}
export declare function FeatureCard(props: FeatureCardProps): JSX.Element;
