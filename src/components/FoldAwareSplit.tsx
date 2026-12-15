import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { ReservedRegionsProvider, useReservedRegions } from 'react-native-reserved-regions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { foldLayout, type FoldLayout, type FoldPose } from '../lib/foldLayout';

export type { FoldPose } from '../lib/foldLayout';

type Size = { width: number; height: number };

/**
 * Reads the fold of a half-open iPhone Duo for the content inside this view.
 *
 * Uses the system's reserved regions (iOS 27.1+, Android foldables) rather than the hinge
 * angle, as Apple recommends: a region is only active while the fold actually divides the
 * screen, and its frame is in this view's own points, so it stays right in Split View.
 * Phones, iPad, web and a flat or closed Duo always get { pose: 'flat' }.
 */
function useFold(size: Size | null): FoldLayout {
  const regions = useReservedRegions();
  return size ? foldLayout(regions, size) : { pose: 'flat' };
}

function useSize(): [Size | null, (e: LayoutChangeEvent) => void] {
  const [size, setSize] = useState<Size | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
  };
  return [size, onLayout];
}

type SplitProps = {
  /** Lesson header and slide: above (tabletop) or left of (book) the fold. */
  primary: ReactNode;
  /** Captions and controls: below (tabletop) or right of (book) the fold. */
  secondary: (pose: FoldPose) => ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Lays out a screen around the iPhone Duo fold when it's half open. Everywhere else it is
 * exactly a column: `primary` takes the free space and `secondary` sits below it.
 */
export function FoldAwareSplit({ primary, secondary, style }: SplitProps) {
  const [size, onLayout] = useSize();
  return (
    <ReservedRegionsProvider onLayout={onLayout} style={[styles.fill, style]}>
      <SplitAroundFold primary={primary} secondary={secondary} size={size} />
    </ReservedRegionsProvider>
  );
}

function SplitAroundFold({ primary, secondary, size }: Omit<SplitProps, 'style'> & { size: Size | null }) {
  const layout = useFold(size);

  if (layout.pose === 'flat') {
    return (
      <>
        <View style={styles.fill}>{primary}</View>
        {secondary('flat')}
      </>
    );
  }

  if (layout.pose === 'tabletop') {
    // Upright half: the lesson. Flat half: captions and controls, within reach.
    return (
      <>
        <View style={{ height: layout.primary.height }}>{primary}</View>
        <View style={{ height: layout.fold.height }} />
        <View style={styles.fill}>{secondary('tabletop')}</View>
      </>
    );
  }

  // Book: lesson on the left page, captions and controls on the right.
  return (
    <View style={[styles.fill, styles.row]}>
      <View style={{ width: layout.primary.width }}>{primary}</View>
      <View style={{ width: layout.fold.width }} />
      <View style={[styles.fill, styles.centerColumn]}>{secondary('book')}</View>
    </View>
  );
}

/**
 * Frame for a sheet or dialog drawn inside a full-screen <Modal>.
 *
 * Our sheets are JavaScript views, so iOS can't move them off the fold or out from under
 * iPhone Duo's vertical bar the way it does for native sheets. This does it for them:
 * - always keeps children inside the left and right safe-area insets (the vertical bar);
 * - when the device is half open, confines children to the flat half below the fold
 *   (tabletop) or the right-hand page (book), the side people reach for.
 * `style` covers the whole screen (put a scrim colour here); `contentStyle` is the region
 * the children are laid out in (put centring and padding here). Taps on empty space pass
 * through, so a tap-to-close backdrop behind it still works.
 */
export function FoldSafeArea({
  children,
  style,
  contentStyle,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const [size, onLayout] = useSize();
  return (
    <ReservedRegionsProvider onLayout={onLayout} pointerEvents="box-none" style={[styles.fill, style]}>
      <FoldSafeRegion contentStyle={contentStyle} size={size}>
        {children}
      </FoldSafeRegion>
    </ReservedRegionsProvider>
  );
}

function FoldSafeRegion({
  children,
  contentStyle,
  size,
}: {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  size: Size | null;
}) {
  const insets = useSafeAreaInsets();
  const layout = useFold(size);
  const sides = { paddingLeft: insets.left, paddingRight: insets.right };

  const region: ViewStyle =
    layout.pose === 'flat'
      ? styles.fill
      : {
          position: 'absolute',
          left: layout.secondary.x,
          top: layout.secondary.y,
          width: layout.secondary.width,
          height: layout.secondary.height,
        };

  return (
    <View pointerEvents="box-none" style={[region, sides, contentStyle]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  centerColumn: { justifyContent: 'center' },
});
