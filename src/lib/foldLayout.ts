/**
 * Where the iPhone Duo fold is, and which side of it our content goes on.
 *
 * Takes the reserved regions reported by react-native-reserved-regions (frames in the
 * measuring view's own points) and turns them into a pose plus the two rectangles on
 * either side of the fold. Kept free of React Native imports so plain Node can test it.
 */

export type RegionFrame = { x: number; y: number; width: number; height: number };

/** Structural match for react-native-reserved-regions' ReservedRegion union. */
export type RegionLike =
  | { kind: 'division'; frame: RegionFrame; occludesContent?: boolean }
  | { kind: 'occlusion'; frame: RegionFrame };

/**
 * - 'flat': no active fold (phones, iPhone Duo closed or fully open, iPad, web).
 * - 'tabletop': half open with the fold running across (laptop or tent pose).
 * - 'book': half open with the fold running down the middle.
 */
export type FoldPose = 'flat' | 'tabletop' | 'book';

export type FoldLayout =
  | { pose: 'flat' }
  | {
      pose: 'tabletop' | 'book';
      fold: RegionFrame;
      /** Above (tabletop) or left of (book) the fold: the upright half, for the lesson. */
      primary: RegionFrame;
      /** Below (tabletop) or right of (book) the fold: the flat half, for captions, controls and sheets. */
      secondary: RegionFrame;
    };

/**
 * Splits a view of the given size around the first fold that actually crosses it.
 * Occlusions (camera cutouts) are handled by safe-area insets, not here.
 */
export function foldLayout(regions: readonly RegionLike[], size: { width: number; height: number }): FoldLayout {
  const fold = regions.find(
    (r) =>
      r.kind === 'division' &&
      r.frame.width > 0 &&
      r.frame.height > 0 &&
      crosses(r.frame, size),
  )?.frame;
  if (!fold) return { pose: 'flat' };

  if (fold.width >= fold.height) {
    const top = clamp(fold.y, 0, size.height);
    const bottom = clamp(fold.y + fold.height, 0, size.height);
    return {
      pose: 'tabletop',
      fold,
      primary: { x: 0, y: 0, width: size.width, height: top },
      secondary: { x: 0, y: bottom, width: size.width, height: size.height - bottom },
    };
  }

  const left = clamp(fold.x, 0, size.width);
  const right = clamp(fold.x + fold.width, 0, size.width);
  return {
    pose: 'book',
    fold,
    primary: { x: 0, y: 0, width: left, height: size.height },
    secondary: { x: right, y: 0, width: size.width - right, height: size.height },
  };
}

/** True when the fold lies strictly inside the view, so both sides have room. */
function crosses(frame: RegionFrame, size: { width: number; height: number }): boolean {
  if (frame.width >= frame.height) return frame.y > 0 && frame.y + frame.height < size.height;
  return frame.x > 0 && frame.x + frame.width < size.width;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
