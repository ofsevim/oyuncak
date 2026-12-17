import { useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { usePlayerPreferences } from '@/hooks/usePlayerPreferences';

export default function ExperiencePreferences({ children }: { children: ReactNode }) {
  const preferences = usePlayerPreferences();
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', preferences.reducedMotion);
  }, [preferences.reducedMotion]);
  return <MotionConfig reducedMotion={preferences.reducedMotion ? 'always' : 'user'}>{children}</MotionConfig>;
}
