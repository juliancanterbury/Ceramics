import type { ReactNode } from 'react';

interface NumberFieldProps { label: string; suffix: string; value: string; onChange: (value: string) => void; hint?: string }

export function NumberField({ label, suffix, value, onChange, hint }: NumberFieldProps) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <input type="text" inputMode="decimal" autoComplete="off" value={value} onChange={e => onChange(e.target.value)} />
        <span className="suffix">{suffix}</span>
      </span>
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

interface ChoiceProps<T extends string> { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (value: T) => void }

export function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset className="choice">
      <legend className="field-label">{label}</legend>
      <div className="choice-options">
        {options.map(([id, text]) => (
          <label key={id}>
            <input type="radio" name={label} checked={id === value} onChange={() => onChange(id)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
