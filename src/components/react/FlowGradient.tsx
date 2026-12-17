import { useEffect, useState } from 'react';
import Grainient from './Grainient';

type Theme = 'dark' | 'light';

/** Farby od okraja (splýva s pozadím) po žiarivé jadro */
const PALETTES: Record<Theme, string[]> = {
  dark: ['#1a1a1a', '#2a0016', '#7a0040', '#d1006a', '#ff2e96', '#ff8cc4'],
  light: ['#f5f5f5', '#fde3ef', '#ffb3d6', '#ff5aa8', '#f2007a', '#c70063'],
};

const readTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

/** Zrnité svetlo na pozadí (WebGL shader z React Bits) */
export default function FlowGradient() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [fine] = useState(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
  // Na mobile jemnejšie zrno a vyššie rozlíšenie, aby zrnká neboli hranaté
  const [small] = useState(() => matchMedia('(max-width: 900px)').matches);

  // Pri kontakte je žiara zväčšená; zrno sa zjemní, aby ostalo rovnako jemné a text čitateľný
  const [full, setFull] = useState(0);
  useEffect(() => {
    const on = (e: Event) => {
      const v = Math.round((e as CustomEvent<number>).detail * 20) / 20;
      setFull((f) => (f === v ? f : v));
    };
    window.addEventListener('flow:full', on);
    return () => window.removeEventListener('flow:full', on);
  }, []);

  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return (
    <Grainient
      className="flow__canvas"
      colors={PALETTES[theme]}
      type="radial"
      speed={0.7}
      flow={1.1}
      scale={1.15}
      softness={1}
      silk={0.75}
      grainAmount={
        (small ? (theme === 'dark' ? 0.09 : 0.06) : theme === 'dark' ? 0.2 : 0.14) * (1 - full * 0.55)
      }
      grainSize={(small ? 1 : 2.2) * (1 - full * 0.6)}
      grainAnimated
      contrast={1.05}
      saturation={1.1}
      interactive={fine}
      stir={0.8}
      clickSwirl={false}
      intro={false}
      dpr={small ? Math.min(window.devicePixelRatio || 1, 2) : 1}
    />
  );
}
