import React, { useLayoutEffect, useRef } from "react";
import { t } from "../../i18n/i18n";
import { INCOMPLETE_TITLE, useFormComplete } from "./formComplete";

type SubmitButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Shown as the tooltip while a required field is still empty. */
  incompleteTitle?: string;
};

/**
 * A form's submit button that stays disabled until every mandatory (`required`) field of its form is filled, so the
 * button and the field markers can't disagree (formComplete.ts).
 */
const SubmitButton: React.FC<SubmitButtonProps> = ({ disabled, title, incompleteTitle, children, ...rest }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  // The button's own form, read once mounted (before the completeness check below runs)
  useLayoutEffect(() => {
    formRef.current = ref.current?.form ?? null;
  });
  const complete = useFormComplete(formRef);
  const incomplete = !complete;
  return (
    <button
      ref={ref}
      type="submit"
      disabled={disabled || incomplete}
      title={incomplete ? incompleteTitle ?? t(INCOMPLETE_TITLE) : title}
      {...rest}
    >
      {children}
    </button>
  );
};

export default SubmitButton;
