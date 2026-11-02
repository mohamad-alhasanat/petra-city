export interface ChapterCardProps {
  image: string;
  title: string;
  description: string;
  /** e.g. "1 - 5 Persons per session" — red uppercase line with Users icon. */
  capacity?: string;
  comingSoon?: boolean;
  onClick?: () => void;
}
export declare function ChapterCard(props: ChapterCardProps): JSX.Element;
