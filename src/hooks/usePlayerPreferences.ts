import { useEffect, useState } from 'react';
import { getPlayerPreferences, PREFERENCES_EVENT } from '@/utils/playerPreferences';

export function usePlayerPreferences() {
  const [preferences, setPreferences] = useState(getPlayerPreferences);
  useEffect(() => {
    const update = () => setPreferences(getPlayerPreferences());
    window.addEventListener(PREFERENCES_EVENT, update);
    return () => window.removeEventListener(PREFERENCES_EVENT, update);
  }, []);
  return preferences;
}
