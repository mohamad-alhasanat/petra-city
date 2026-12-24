// The street map of Jordan (Stage H; Mohamad, 2026-12-24, Q330 A): our own map file, cut from the same OpenStreetMap
// build as the district's (`pnpm map:jordan`), kept on our hosting next to the content and read online, only where a
// driver's points can be outside the district: the point screen, and a listing's or a booking's own maps. Inside the
// district the bundled map still works offline (files.ts). When the map does not answer, those screens use the
// district map and say so.
import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useState } from 'react';
import { JORDAN_MAP } from '@petra-city/shared';
import { manifestUrl } from '../config';
import { useTheme } from '../theme';
import dark from './style-jordan-dark.json';
import light from './style-jordan-light.json';

/** The map's folder on the hosting: next to the content list (content/map/). */
export const jordanMapBase = (): string => `${manifestUrl.replace(/\/[^/]*$/, '')}/map`;

/** How long the map may take to answer before the district map is used instead. */
const ANSWER_MS = 6000;

export type JordanMapState = 'checking' | 'online' | 'offline';

/** Whether the map file answers, asked once per opening of a screen that needs it. */
async function mapAnswers(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_MS);
  try {
    const res = await fetch(`${jordanMapBase()}/${JORDAN_MAP.file}`, {
      method: 'HEAD',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The approved map look for the phone's theme, on the map of Jordan; null while checking or when it does not answer.
 * Not `needed` (a ride whose points are all inside the district, Stage H2): nothing is asked, and the bundled district
 * map is used, offline.
 */
export function useJordanStyle(needed = true): { style: StyleSpecification | null; state: JordanMapState } {
  const { name } = useTheme();
  const [answer, setAnswer] = useState<JordanMapState>('checking');
  useEffect(() => {
    if (!needed) return;
    let live = true;
    void mapAnswers().then((ok) => {
      if (live) setAnswer(ok ? 'online' : 'offline');
    });
    return () => {
      live = false;
    };
  }, [needed]);
  const state: JordanMapState = needed ? answer : 'offline';
  const style = useMemo(() => {
    if (state !== 'online') return null;
    const text = JSON.stringify(name === 'dark' ? dark : light);
    return JSON.parse(text.split('{{JORDAN}}').join(jordanMapBase())) as StyleSpecification;
  }, [state, name]);
  return { style, state };
}
