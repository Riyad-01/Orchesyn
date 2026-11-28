// Async feature bundle for LazyMotion (SYSTEM-DESIGN.md slimming).
// domMax = animations + variants + exit + gestures + layout/layoutId (ui.tsx needs layout).
// This file becomes its own chunk, fetched after first paint — not in the critical path.
export { domMax as default } from 'framer-motion';
