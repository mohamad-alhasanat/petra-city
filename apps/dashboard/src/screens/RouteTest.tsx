// Route test (task 3.1): pick two points of the path network and a mode, and see the route the app will give, worked
// out by the same code the app uses (packages/shared/src/routing.ts). It uses the network as it is now in the
// dashboard; the app uses what is published.
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ROUTE_MODES, buildGraph, findRoute, formatDistance } from '@petra-city/shared';
import type { NetworkView, RouteMode } from '@petra-city/shared';
import { api } from '../api.ts';
import { MapFallback } from '../map/MapFallback.tsx';
import { ErrorNotice, useCurrentTheme } from '../ui.tsx';

const RouteTestMap = lazy(() => import('../map/RouteTestMap.tsx').then((m) => ({ default: m.RouteTestMap })));

export function RouteTestScreen() {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const [network, setNetwork] = useState<NetworkView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [mode, setMode] = useState<RouteMode>('shortest');
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);

  useEffect(() => {
    api<NetworkView>('/network').then(setNetwork, setError);
  }, []);

  const graph = useMemo(
    () =>
      network
        ? buildGraph(
            network.nodes.map((n) => ({ id: n.id, location: [n.lng, n.lat] })),
            network.edges,
            new Set(network.edges.filter((e) => e.closed).map((e) => e.id)),
          )
        : null,
    [network],
  );
  const route = useMemo(
    () => (graph && start && end ? findRoute(graph, start, end, mode) : null),
    [graph, start, end, mode],
  );
  const onRoute = useMemo(() => new Set(route?.segments.map((s) => s.edge_id) ?? []), [route]);
  const nameOf = (id: string | null) => {
    const node = network?.nodes.find((n) => n.id === id);
    return node ? node.name || t(`options.node_type.${node.type}`, { defaultValue: node.type }) : '—';
  };

  function pick(nodeId: string) {
    if (!start || (start && end)) {
      setStart(nodeId);
      setEnd(null);
    } else if (nodeId !== start) {
      setEnd(nodeId);
    }
  }

  return (
    <>
      <p className="eyebrow">{t('routeTest.eyebrow')}</p>
      <h1>{t('routeTest.title')}</h1>
      <p className="lede">{t('routeTest.intro')}</p>
      {error !== null && <ErrorNotice error={error} />}
      <section className="card">
        <div className="scope-choice" role="radiogroup" aria-label={t('routeTest.mode')}>
          {ROUTE_MODES.map((m) => (
            <label key={m} className="day-check">
              <input type="radio" checked={mode === m} onChange={() => setMode(m)} />
              {t(`routeTest.modes.${m}`)}
            </label>
          ))}
        </div>
        <p className="hint">{t(`routeTest.modeHints.${mode}`)}</p>
        <MapFallback>
          <Suspense fallback={<div className="district-map" aria-busy="true" />}>
            <RouteTestMap
              theme={theme}
              label={t('routeTest.map')}
              network={network}
              start={start}
              end={end}
              route={onRoute}
              onPick={pick}
            />
          </Suspense>
        </MapFallback>
        <p className="hint">
          {start ? (end ? t('routeTest.again') : t('routeTest.pickEnd')) : t('routeTest.pickStart')}
        </p>
        {network && network.edges.length === 0 && <p className="muted">{t('routeTest.noNetwork')}</p>}
      </section>
      {start && end && (
        <section className="card" aria-live="polite">
          <h2>{t('routeTest.result', { from: nameOf(start), to: nameOf(end) })}</h2>
          {route ? (
            <ul className="facts">
              <li>{t('routeTest.length', { length: formatDistance(route.lengthM) })}</li>
              <li>
                {route.ascentM !== null && route.descentM !== null
                  ? t('routeTest.climb', { up: Math.round(route.ascentM), down: Math.round(route.descentM) })
                  : t('routeTest.climbUnknown')}
              </li>
              <li>{t('routeTest.steps', { count: route.stepsRecorded })}</li>
              {route.segmentsWithoutSteps > 0 && (
                <li>{t('routeTest.stepsUnknown', { count: route.segmentsWithoutSteps })}</li>
              )}
              <li className="muted">{t('routeTest.segments', { count: route.segments.length })}</li>
            </ul>
          ) : (
            <p>{t(`routeTest.none.${mode}`)}</p>
          )}
        </section>
      )}
    </>
  );
}
