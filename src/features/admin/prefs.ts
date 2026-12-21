import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const K_THEME = 'hook.v1.admin.theme';
const K_SIDEBAR = 'hook.v1.admin.sidebar';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode: preference just isn't remembered */ }
}

/** Light by default (the shop's identity); the choice is remembered on this device. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => (read(K_THEME) === 'dark' ? 'dark' : 'light'));
  useEffect(() => write(K_THEME, theme), [theme]);
  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  return [theme, toggle];
}

export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => read(K_SIDEBAR) === 'collapsed');
  useEffect(() => write(K_SIDEBAR, collapsed ? 'collapsed' : 'expanded'), [collapsed]);
  const toggle = useCallback(() => setCollapsed((c) => !c), []);
  return [collapsed, toggle];
}
