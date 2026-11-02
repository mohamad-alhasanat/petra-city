export interface GameCardProps {
  title: string;
  developer: string;
  image?: string;
  /** e.g. "4.8★ (96 reviews)" — only the first token is shown on the card. */
  rating?: string;
  tags?: string[];
  platforms?: string[];
  onClick?: () => void;
}
export declare function GameCard(props: GameCardProps): JSX.Element;
