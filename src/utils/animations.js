/**
 * TradeSphere Motion Design System
 * --------------------------------
 * Shared animation variants, transition timings, and springs for Motion/React.
 * Strict adherence to:
 * - Purposeful motion that communicates state changes
 * - Fast, crisp transitions (150ms - 250ms)
 * - Spring physics for active pill indicators (Linear/Raycast style)
 */

export const pageVariants = {
  initial: {
    opacity: 0,
    y: 8,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1], // Custom snappy cubic bezier
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: 0.15,
      ease: [0.7, 0, 0.84, 0],
    },
  },
}

export const staggerContainer = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
}

export const staggerItem = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.25,
      ease: [0.16, 1, 0.3, 1],
    },
  },
}

export const modalBackdropVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
}

export const modalPanelVariants = {
  initial: { opacity: 0, scale: 0.95, y: 10 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 400,
      damping: 30,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 8,
    transition: { duration: 0.15 },
  },
}

export const springPillTransition = {
  type: 'spring',
  stiffness: 450,
  damping: 35,
}

export const priceTickVariants = {
  initial: { scale: 1 },
  gain: {
    backgroundColor: ['rgba(16, 185, 129, 0.35)', 'transparent'],
    scale: [1.02, 1],
    transition: { duration: 0.45, ease: 'easeOut' },
  },
  loss: {
    backgroundColor: ['rgba(244, 63, 94, 0.35)', 'transparent'],
    scale: [1.02, 1],
    transition: { duration: 0.45, ease: 'easeOut' },
  },
}
