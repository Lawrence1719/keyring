import { StyleSheet, View } from "react-native";

const SIZE = 44;
const THICK = 4;

// Two clipped half rings rotate to leave the remaining arc [theta, 360],
// so the empty part grows clockwise from the top.
export function CountdownRing({
  remaining,
  period,
  track,
  progress,
  hole,
}: {
  remaining: number;
  period: number;
  track: string;
  progress: string;
  hole: string;
}) {
  const fraction = Math.min(1, Math.max(0, remaining / period));
  const theta = (1 - fraction) * 360;
  const rightRotation = Math.min(theta, 180);
  const leftRotation = Math.max(0, theta - 180);
  // A uniform full-circle border is rotation-invariant, so each spinner must
  // be a half-ring stroke inside a full-size wrapper centered on the root.
  const spinner = {
    width: SIZE,
    height: SIZE,
    position: "absolute" as const,
    top: 0,
  };
  const half = {
    position: "absolute" as const,
    top: 0,
    width: SIZE / 2,
    height: SIZE,
    borderWidth: THICK,
    borderColor: progress,
  };
  return (
    <View
      style={styles.root}
      accessibilityElementsHidden={true}
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.track, { borderColor: track }]} />
      <View style={styles.rightClip}>
        <View
          style={[
            spinner,
            { left: -SIZE / 2, transform: [{ rotate: `${rightRotation}deg` }] },
          ]}
        >
          <View
            style={[
              half,
              {
                left: SIZE / 2,
                borderLeftWidth: 0,
                borderTopRightRadius: SIZE / 2,
                borderBottomRightRadius: SIZE / 2,
              },
            ]}
          />
        </View>
      </View>
      <View style={styles.leftClip}>
        <View
          style={[spinner, { left: 0, transform: [{ rotate: `${leftRotation}deg` }] }]}
        >
          <View
            style={[
              half,
              {
                left: 0,
                borderRightWidth: 0,
                borderTopLeftRadius: SIZE / 2,
                borderBottomLeftRadius: SIZE / 2,
              },
            ]}
          />
        </View>
      </View>
      <View style={[styles.hole, { backgroundColor: hole }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: SIZE, height: SIZE },
  track: {
    position: "absolute",
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: THICK,
  },
  rightClip: {
    position: "absolute",
    top: 0,
    right: 0,
    width: SIZE / 2,
    height: SIZE,
    overflow: "hidden",
  },
  leftClip: {
    position: "absolute",
    top: 0,
    left: 0,
    width: SIZE / 2,
    height: SIZE,
    overflow: "hidden",
  },
  hole: {
    position: "absolute",
    top: THICK,
    left: THICK,
    width: SIZE - THICK * 2,
    height: SIZE - THICK * 2,
    borderRadius: (SIZE - THICK * 2) / 2,
  },
});