import { Component } from 'react';
import type { ReactNode } from 'react';
import i18n from '../i18n.ts';

/**
 * If the map cannot be drawn (no WebGL on this computer, or the map file failed to load), the rest of the page keeps
 * working: the location can still be typed as numbers.
 */
export class MapFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error('The district map could not be shown', error);
  }

  override render() {
    if (this.state.failed) return <p className="hint block">{i18n.t('map.failed')}</p>;
    return this.props.children;
  }
}
