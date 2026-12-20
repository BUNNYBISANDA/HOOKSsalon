import { useEffect, useState, useSyncExternalStore } from 'react';
import './envPanel.css';
import { PRESET_KEYS, PRESET_LABEL } from './environmentPresets';
import { env, overrides, overridesVersion, resetOverrides, setOverrides, subscribeOverrides, type EnvOverrides } from './envStore';
import { bangkokMinutes } from './solarPosition';

/**
 * Development-only environment preview. Toggle with Shift+E. Loaded through a DEV-guarded lazy import
 * (see BarberExperience), so it is not part of production builds. Console: window.__env.
 */
type NumKey = 'cloudCover' | 'haze' | 'rain' | 'wet' | 'wind' | 'sunPhi' | 'minutes';

const fmtMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

export default function EnvironmentPanel() {
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useSyncExternalStore(subscribeOverrides, overridesVersion);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.shiftKey && e.key.toLowerCase() === 'e' && !(e.target instanceof HTMLInputElement)) setOpen((o) => !o); };
    window.addEventListener('keydown', onKey);
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => { window.removeEventListener('keydown', onKey); window.clearInterval(id); };
  }, []);

  if (!open) return <button type="button" className="envp-open" onClick={() => setOpen(true)} title="Environment preview (Shift+E)">ENV</button>;

  const o = overrides;
  const set = (p: Partial<EnvOverrides>) => setOverrides(p);
  const live = env.state;
  const auto = (key: NumKey, label: string, min: number, max: number, step: number, liveVal: number, fmt: (v: number) => string = (v) => v.toFixed(2)) => {
    const v = o[key];
    return (
      <label className="envp-row" key={key}>
        <span>{label} <em>{fmt(v ?? liveVal)}{v === null ? ' · auto' : ''}</em></span>
        <input type="range" min={min} max={max} step={step} value={v ?? liveVal} onChange={(e) => set({ [key]: Number(e.target.value) } as Partial<EnvOverrides>)} />
        {v !== null && <button type="button" onClick={() => set({ [key]: null } as Partial<EnvOverrides>)}>auto</button>}
      </label>
    );
  };
  const mult = (key: 'cloudSpeed' | 'sunIntensity' | 'exposure', label: string, min: number, max: number) => (
    <label className="envp-row" key={key}>
      <span>{label} <em>×{o[key].toFixed(2)}</em></span>
      <input type="range" min={min} max={max} step={0.05} value={o[key]} onChange={(e) => set({ [key]: Number(e.target.value) } as Partial<EnvOverrides>)} />
    </label>
  );

  return (
    <aside className="envp" aria-label="Environment preview">
      <header>
        <strong>Environment</strong>
        <button type="button" onClick={() => setOpen(false)}>×</button>
      </header>
      <p className="envp-status">{env.label}<br />sun {env.sunElevation.toFixed(1)}° · wet {env.wetness.toFixed(2)} · {env.quality}{env.weather ? ` · cloud ${Math.round(env.weather.cloud * 100)}% rain ${env.weather.rainMm.toFixed(1)}mm` : ' · no weather'}</p>
      <div className="envp-presets">
        {(['auto', ...PRESET_KEYS] as const).map((k) => (
          <button key={k} type="button" className={o.preset === k ? 'on' : ''} onClick={() => set({ preset: k })}>{k === 'auto' ? 'Auto' : PRESET_LABEL[k]}</button>
        ))}
      </div>
      {auto('minutes', 'Time of day (Bangkok)', 0, 1439, 5, bangkokMinutes(new Date()), (v) => fmtMin(v))}
      {auto('cloudCover', 'Cloud coverage', 0, 1, 0.01, live.cloudCover)}
      {mult('cloudSpeed', 'Cloud speed', 0, 6)}
      {mult('sunIntensity', 'Sun intensity', 0, 2)}
      {auto('sunPhi', 'Sun direction (° from facade)', -110, 110, 1, 0, (v) => `${Math.round(v)}°`)}
      {auto('haze', 'Atmospheric haze', 0, 1, 0.01, live.haze)}
      {auto('rain', 'Rain intensity', 0, 1, 0.01, live.rain)}
      {auto('wet', 'Ground wetness', 0, 1, 0.01, env.wetness)}
      {auto('wind', 'Wind speed', 0, 1, 0.01, live.wind)}
      {mult('exposure', 'Exposure', 0.5, 1.8)}
      <label className="envp-row"><span>Quality</span>
        <select value={o.quality} onChange={(e) => set({ quality: e.target.value as EnvOverrides['quality'] })}>
          {['auto', 'high', 'medium', 'low'].map((q) => <option key={q}>{q}</option>)}
        </select>
      </label>
      <button type="button" className="envp-reset" onClick={resetOverrides}>Reset to automatic</button>
    </aside>
  );
}
