export interface FooterProps {
  logoSrc?: string;
  blurb?: string;
  links?: string[];
  onNavigate?: (link: string) => void;
  location?: string;
  phone?: string;
  email?: string;
  company?: string;
}
export declare function Footer(props: FooterProps): JSX.Element;
