import { useWindowDimensions } from 'react-native';

/**
 * Width (pt) where the app switches to its wide, regular-width layout.
 *
 * Chosen to match iOS size classes rather than a device list:
 * - iPhone Duo inner display: 669 pt wide in portrait, 951 pt in landscape → wide.
 * - iPhone Duo outer display (466 pt), every other iPhone in portrait, and a
 *   469 pt Split View window on the Duo inner display → phone layout.
 * - iPads and desktop web → wide.
 *
 * Read on every render (useWindowDimensions), because opening or folding iPhone Duo
 * and entering Split View resize the window without restarting the app.
 */
export const LEARNER_TABLET_MIN_WIDTH = 600;

export type LearnerLayout = {
  /** Regular width: iPhone Duo inner display, iPad, desktop web. */
  isTabletLayout: boolean;
  width: number;
  height: number;
};

export function useLearnerLayout(): LearnerLayout {
  const { width, height } = useWindowDimensions();

  return {
    isTabletLayout: width >= LEARNER_TABLET_MIN_WIDTH,
    width,
    height,
  };
}
