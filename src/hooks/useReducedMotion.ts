import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Системная настройка «уменьшить движение». Когда она включена,
 * анимации в интерфейсе должны применяться мгновенно.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let alive = true;

    try {
      const initial = AccessibilityInfo.isReduceMotionEnabled?.();
      if (initial && typeof initial.then === 'function') {
        initial
          .then((value) => {
            if (alive) setReduced(Boolean(value));
          })
          .catch(() => undefined);
      }
    } catch {
      /* AccessibilityInfo может отсутствовать в тестовом окружении */
    }

    let subscription: { remove?: () => void } | undefined;
    try {
      subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) =>
        setReduced(Boolean(value)),
      );
    } catch {
      subscription = undefined;
    }

    return () => {
      alive = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
}
