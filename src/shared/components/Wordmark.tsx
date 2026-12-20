import logo from '../../../HOOK-MENCLUB.svg';

export function Wordmark({ size = 'md', inverse = false }: { size?: 'sm' | 'md' | 'xl'; inverse?: boolean }) {
  return (
    <img className={`wordmark wordmark--${size}${inverse ? ' wordmark--inverse' : ''}`} src={logo} alt="Hook Menclub" />
  );
}
