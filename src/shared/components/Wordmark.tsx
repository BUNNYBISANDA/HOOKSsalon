import { SHOP } from '@/shared/config/shop';

export function Wordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'xl' }) {
  return (
    <span className={`wordmark wordmark--${size}`} aria-label={SHOP.name}>
      <span className="wordmark__main" aria-hidden="true">{SHOP.wordmark}</span>
      <span className="wordmark__sub" aria-hidden="true">{SHOP.wordmarkSub}</span>
    </span>
  );
}
