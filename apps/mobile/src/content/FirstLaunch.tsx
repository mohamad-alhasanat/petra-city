// Sends a first-time visitor to the onboarding (task 2.7); afterwards the app opens on Home.
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useContent } from './ContentProvider';
import { getMeta } from './db';

export function FirstLaunch() {
  const { db } = useContent();
  const router = useRouter();
  const segments = useSegments();
  const checked = useRef(false);
  useEffect(() => {
    if (!db || checked.current) return;
    checked.current = true;
    void getMeta(db, 'onboarded').then((done) => {
      if (!done && segments[0] !== 'onboarding') router.replace('/onboarding');
    });
  }, [db, router, segments]);
  return null;
}
