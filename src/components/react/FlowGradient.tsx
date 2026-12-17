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
      // Jemné zrno po jednotlivých pixeloch displeja (prirodzené, nie hranaté zhluky)
      grainAmount={theme === 'dark' ? 0.11 : 0.075}
      grainSize={1}
      grainAnimated
      contrast={1.05}
      saturation={1.1}
      interactive={fine}
      stir={0.8}
      clickSwirl={false}
      intro={false}
      dpr={Math.min(window.devicePixelRatio || 1, 2)}
    />
  );
}
