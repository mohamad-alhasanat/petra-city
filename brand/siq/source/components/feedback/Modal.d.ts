export interface ModalProps {
  open?: boolean;
  onClose?: () => void;
  /** 1024 = max-w-5xl game detail. */
  maxWidth?: number;
  children?: React.ReactNode;
}
export declare function Modal(props: ModalProps): JSX.Element;
