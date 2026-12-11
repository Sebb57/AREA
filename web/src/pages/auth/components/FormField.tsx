import type { InputHTMLAttributes } from "react";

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
    <div>
      <label htmlFor={inputId}>{label}</label>
      <input id={inputId} name={name} {...inputProps} />
    </div>
  );
}
