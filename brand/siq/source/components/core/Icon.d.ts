export interface IconProps {
  /** Lucide icon name, PascalCase or kebab-case (e.g. "ArrowRight", "map-pin"). */
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** "currentColor" for filled stars. */
  fill?: string;
  style?: React.CSSProperties;
  className?: string;
}
export declare function Icon(props: IconProps): JSX.Element;
