import { useEffect, useRef } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { CODE_LENGTH, cleanCode } from '@/services/auth';
import { useLang } from '@/shared/i18n/LangContext';

/**
 * Six single-digit boxes that behave like one field: type to advance, Backspace to go back,
 * arrow keys to move, paste (or the phone's SMS autofill) fills all six.
 */
export function OtpInput({
  value, onChange, onComplete, invalid, disabled, shakeKey,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete: (v: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  /** Changing this replays the shake animation (a wrong code). */
  shakeKey?: number;
}) {
  const { t } = useLang();
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const focusAt = (i: number) => refs.current[Math.max(0, Math.min(CODE_LENGTH - 1, i))]?.focus();

  useEffect(() => { focusAt(0); }, []);
  // after a wrong code the parent clears the value: start again from the first box
  useEffect(() => { if (value === '') focusAt(0); }, [value, shakeKey]);

  const set = (next: string) => {
    const v = cleanCode(next);
    onChange(v);
    if (v.length === CODE_LENGTH) onComplete(v);
  };

  const onKey = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (value[i]) set(value.slice(0, i) + value.slice(i + 1));
      else if (i > 0) { set(value.slice(0, i - 1) + value.slice(i)); focusAt(i - 1); }
    } else if (e.key === 'ArrowLeft') { e.preventDefault(); focusAt(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focusAt(i + 1); }
  };

  const onType = (i: number, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return;
    // one digit typed, or several at once (SMS autofill / paste into a box)
    const next = cleanCode(value.slice(0, i) + digits + value.slice(i + digits.length));
    set(next);
    focusAt(Math.min(i + digits.length, CODE_LENGTH - 1));
  };

  const onPaste = (e: ClipboardEvent) => {
    e.preventDefault();
    const v = cleanCode(e.clipboardData.getData('text'));
    set(v);
    focusAt(v.length);
  };

  return (
    <div
      key={shakeKey}
      className={`otp ${invalid ? 'otp--bad' : ''}`}
      role="group"
      aria-label={t('authCodeLabel')}
      onPaste={onPaste}
    >
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          className={`otp__box ${value[i] ? 'is-filled' : ''}`}
          value={value[i] ?? ''}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH}
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={t('authDigit', { n: i + 1 })}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          onChange={(e) => onType(i, e.target.value)}
          onKeyDown={onKey(i)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
