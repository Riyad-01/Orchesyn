'use client';

/**
 * Slim motion entry (SYSTEM-DESIGN.md §slimming).
 *
 * Components import { m, AnimatePresence } from '@/lib/motion' instead of
 * { motion, AnimatePresence } from 'framer-motion'. `m` renders without any
 * bundled animation features; MotionProvider lazy-loads domMax as a separate
 * chunk after first paint. First render is static, animations attach when the
 * chunk lands — the LazyMotion-documented trade, same shape as the Supabase
 * lazy-load. `strict` guarantees nobody reintroduces the full `motion` import
 * under this provider without a loud dev-time error.
 */
import { LazyMotion, MotionConfig, m, AnimatePresence } from 'framer-motion';
import type { ReactNode } from 'react';

const loadFeatures = () => import('./features').then((mod) => mod.default);

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

export { m, AnimatePresence };
