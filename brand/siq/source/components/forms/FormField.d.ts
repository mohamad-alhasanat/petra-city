/**
 * Labelled dark input / select / textarea.
 * @startingPoint section="Forms" subtitle="Contact form fields with red focus" viewport="700x320"
 */
export interface FormFieldProps {
  label?: string;
  as?: 'input' | 'select' | 'textarea';
  type?: string;
  name?: string;
  placeholder?: string;
  /** For as="select". */
  options?: string[];
  rows?: number;
  value?: string;
  onChange?: (e: any) => void;
  required?: boolean;
}
export declare function FormField(props: FormFieldProps): JSX.Element;
