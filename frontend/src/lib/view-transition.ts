import { useCallback } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom';

export type NavDirection = 'forward' | 'back' | 'fade';

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> };
};

export const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

export const supportsViewTransitions = (): boolean => {
  if (typeof document === 'undefined') return false;
  return typeof (document as ViewTransitionDocument).startViewTransition === 'function';
};

/**
 * Runs a DOM update inside the native View Transitions API when available.
 * Falls back to an immediate update for unsupported browsers or reduced motion.
 * React 19.2 does not ship <ViewTransition>, so we use the native API directly.
 */
export function runViewTransition(update: () => void, direction: NavDirection = 'fade'): void {
  if (!supportsViewTransitions() || prefersReducedMotion()) {
    update();
    return;
  }

  const doc = document as ViewTransitionDocument;
  const root = document.documentElement;

  if (direction !== 'fade') {
    root.dataset.navDirection = direction;
  } else {
    delete root.dataset.navDirection;
  }

  try {
    const transition = doc.startViewTransition?.(() => {
      flushSync(update);
    });
    if (transition) {
      void transition.finished.finally(() => {
        delete root.dataset.navDirection;
      });
    } else {
      delete root.dataset.navDirection;
    }
  } catch {
    delete root.dataset.navDirection;
    update();
  }
}

export function useTransitionNavigate(): (to: To, direction?: NavDirection, options?: NavigateOptions) => void {
  const navigate = useNavigate();
  return useCallback(
    (to: To, direction: NavDirection = 'fade', options?: NavigateOptions) => {
      runViewTransition(() => navigate(to, options), direction);
    },
    [navigate],
  );
}
