// The district map on the phone (task 2.8). MapLibre reads the map file in pieces (byte ranges), which Android cannot
// do inside the app package, so the map file and label fonts that ship inside the app are copied once into the app's
// own folder, and again only when an app update brings a new map. The map is never downloaded (CLAUDE.md).
import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../theme';
import { MAP_FILES, MAP_VERSION } from './files.generated';
import dark from './style-dark.json';
import light from './style-light.json';

let ready: Promise<string> | null = null;

/** Puts the map files in place (once per map version); gives the folder's address, without a trailing slash. */
export function prepareMap(): Promise<string> {
  ready ??= copyMapFiles().catch((error: unknown) => {
    ready = null;
    throw error;
  });
  return ready;
}

async function copyMapFiles(): Promise<string> {
  const dir = new Directory(Paths.document, 'map');
  const stamp = new File(dir, 'version.txt');
  const folder = dir.uri.replace(/\/$/, '');
  if (stamp.exists && stamp.textSync() === MAP_VERSION) return folder;
  // The app's own copy of a map it carries: replaced whole by the new one.
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  for (const entry of MAP_FILES) {
    const asset = Asset.fromModule(entry.asset);
    await asset.downloadAsync();
    if (!asset.localUri) throw new Error(`The map file ${entry.path} is missing from the app.`);
    const target = new File(dir, ...entry.path.split('/'));
    target.parentDirectory.create({ intermediates: true, idempotent: true });
    await new File(asset.localUri).copy(target);
  }
  // Written last: an interrupted copy is started again next time.
  await stamp.write(MAP_VERSION);
  return folder;
}

/** The approved map look (Q56) for the phone's theme, pointing at the map files on the phone; null until ready. */
export function useDistrictStyle(): { style: StyleSpecification | null; failed: boolean } {
  const { name } = useTheme();
  const [folder, setFolder] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    prepareMap().then(
      (path) => {
        if (live) setFolder(path);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);
  const style = useMemo(() => {
    if (!folder) return null;
    const text = JSON.stringify(name === 'dark' ? dark : light);
    return JSON.parse(text.split('{{MAP}}').join(folder)) as StyleSpecification;
  }, [folder, name]);
  return { style, failed };
}
