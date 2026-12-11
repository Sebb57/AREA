import type { InputHTMLAttributes } from "react";
import "./FormField.css";

type FormFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
};

export default function FormField({
  label,
  id,
  name,
  ...inputProps
}: FormFieldProps) {
  const inputId = id ?? name;

  return (
    <div className="field">
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        className="field__input"
        id={inputId}
        name={name}
        {...inputProps}
      />
    </div>
  );
}
