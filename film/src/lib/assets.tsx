import React, {createContext, useContext, useEffect, useState} from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

export type Analysis = {fps: number; rms: number[]; bird: number[]; bass: number[]; high: number[]; events: {t: number; type: string; label?: string}[]};
export type Capture = {id: string; file: string; w: number; h: number; device: string; theme?: string; role?: string; page?: string; step?: number | string; title_fa?: string; rects?: {name: string; x: number; y: number; w: number; h: number}[]};
export type Assets = {logoPoints: Float32Array; analysis: Analysis; captures: Record<string, Capture>};

const Ctx = createContext<Assets | null>(null);
export const useAssets = () => useContext(Ctx)!;
export const emptyAnalysis: Analysis = {fps: 60, rms: [], bird: [], bass: [], high: [], events: []};
/** Sample a per-frame envelope at time t (seconds) with linear interpolation. */
export const env = (arr: number[], t: number) => {
  if (!arr.length) return 0; const x = Math.max(0, t * 60), i = Math.min(arr.length - 1, Math.floor(x)), j = Math.min(arr.length - 1, i + 1), f = x - Math.floor(x);
  return arr[i] + (arr[j] - arr[i]) * f;
};

const fonts: [string, string, string][] = [
  ['HZ Naskh', 'fonts/naskh-display-600.woff', '600'],
  ['HZ Noto Naskh', 'fonts/noto-naskh-arabic-600.ttf', '600'],
  ['HZ Vazir', 'fonts/vazirmatn-400.ttf', '400'],
  ['HZ Vazir', 'fonts/vazirmatn-700.ttf', '700'],
  ['HZ Vazir', 'fonts/Vazir-Light.woff', '300'],
  ['HZ Vazir', 'fonts/Vazir-Thin.woff', '100'],
];

export const AssetProvider: React.FC<{analysis: string; children: React.ReactNode}> = ({analysis, children}) => {
  const [a, setA] = useState<Assets | null>(null);
  const [handle] = useState(() => delayRender('assets'));
  useEffect(() => {
    (async () => {
      await Promise.all(fonts.map(async ([fam, file, weight]) => { const f = new FontFace(fam, `url(${staticFile(file)})`, {weight}); await f.load(); (document.fonts as any).add(f); }));
      const logoPoints = new Float32Array(await (await fetch(staticFile('data/logo-points.bin'))).arrayBuffer());
      const an = await fetch(staticFile(`audio/${analysis}`)).then(r => (r.ok ? r.json() : emptyAnalysis)).catch(() => emptyAnalysis);
      const list: Capture[] = await fetch(staticFile('captures/manifest.json')).then(r => (r.ok ? r.json() : [])).catch(() => []);
      setA({logoPoints, analysis: an, captures: Object.fromEntries(list.map(c => [c.id, c]))});
      continueRender(handle);
    })();
  }, [analysis, handle]);
  return a ? <Ctx.Provider value={a}>{children}</Ctx.Provider> : null;
};
