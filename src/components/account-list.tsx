import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ScrollView, StyleSheet, type LayoutChangeEvent, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { AccountTag } from "@/components/account-tag";
import type { Colors } from "@/components/use-colors";
import { DRAG_GAP, dragLimits, settleDistance, targetPosition } from "@/reorder";
import type { Account } from "@/types";

const HOLD_MS = 400;
const DRAG_THRESHOLD = 8;
const EDGE_ZONE = 80;
const EDGE_SPEED = 520;

export type AccountListHandle = {
  cancelDrag: () => void;
};

type DragState = {
  generation: number;
  dragGeneration: SharedValue<number>;
  dragIndex: SharedValue<number>;
  targetIndex: SharedValue<number>;
  translation: SharedValue<number>;
  maxAbs: SharedValue<number>;
  lift: SharedValue<number>;
  heights: SharedValue<number[]>;
  scrollY: SharedValue<number>;
  scrollAtStart: SharedValue<number>;
  viewTop: SharedValue<number>;
  viewH: SharedValue<number>;
  contentH: SharedValue<number>;
  edgeVelocity: SharedValue<number>;
  autoScroll: { setActive: (active: boolean) => void };
  reduceMotion: boolean;
  claim: (index: number) => boolean;
  update: (index: number, translationY: number, absoluteY: number, pointers: number) => void;
  finish: (index: number, id: string, canceled: boolean) => void;
};

export const AccountList = forwardRef<
  AccountListHandle,
  {
    accounts: Account[];
    now: number;
    colors: Colors;
    searching: boolean;
    menuId: string | null;
    header?: ReactNode;
    footer?: ReactNode;
    emptyNode?: ReactNode;
    onCopy: (account: Account) => void;
    onOpenMenu: (account: Account) => void;
    onOpenMenuIndex: (index: number) => void;
    onCommit: (id: string, to: number) => void;
    onMove: (id: string, direction: -1 | 1) => void;
    onEdit: (account: Account) => void;
    registerTag: (id: string, node: ViewInstance | null) => void;
  }
>(function AccountList(
  {
    accounts,
    now,
    colors,
    searching,
    menuId,
    header,
    footer,
    emptyNode,
    onCopy,
    onOpenMenu,
    onOpenMenuIndex,
    onCommit,
    onMove,
    onEdit,
    registerTag,
  },
  ref,
) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const dragEnabled = !searching && accounts.length > 1;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const heightsRef = useRef<number[]>([]);
  useEffect(() => {
    heightsRef.current.length = accounts.length;
  }, [accounts.length]);

  // Shared values and React layout reach the screen separately, so clearing the
  // offsets next to an order change can flash a wrong frame. Instead, a drop
  // mounts new row bodies in the same React commit as the new order, and they
  // ignore offsets that belong to a drag from another generation. The gestures
  // stay mounted.
  const [generation, setGeneration] = useState(0);
  const dragGeneration = useSharedValue(0);
  const dragIndex = useSharedValue(-1);
  const targetIndex = useSharedValue(-1);
  const translation = useSharedValue(0);
  const maxAbs = useSharedValue(0);
  const lift = useSharedValue(0);
  const heights = useSharedValue<number[]>([]);
  const scrollY = useSharedValue(0);
  const scrollAtStart = useSharedValue(0);
  const viewTop = useSharedValue(0);
  const viewH = useSharedValue(0);
  const contentH = useSharedValue(0);
  const edgeVelocity = useSharedValue(0);
  const autoScrollOn = useSharedValue(false);

  const motion = (ms: number) => {
    "worklet";
    return reduceMotion ? 0 : ms;
  };

  function applyDistance(index: number) {
    "worklet";
    const list = heights.get();
    const limits = dragLimits(list, DRAG_GAP, index);
    const raw = translation.get() + scrollY.get() - scrollAtStart.get();
    const dist = Math.min(Math.max(raw, limits.min), limits.max);
    if (Math.abs(dist) > maxAbs.get()) maxAbs.set(Math.abs(dist));
    targetIndex.set(targetPosition(list, DRAG_GAP, index, dist));
  }

  function edgeSpeed(absoluteY: number): number {
    "worklet";
    const top = viewTop.get();
    const bottom = top + viewH.get();
    if (absoluteY < top + EDGE_ZONE) {
      return -EDGE_SPEED * Math.min(1, Math.max(0, (top + EDGE_ZONE - absoluteY) / EDGE_ZONE));
    }
    if (absoluteY > bottom - EDGE_ZONE) {
      return EDGE_SPEED * Math.min(1, Math.max(0, (absoluteY - (bottom - EDGE_ZONE)) / EDGE_ZONE));
    }
    return 0;
  }

  function scrollToY(y: number) {
    scrollRef.current?.scrollTo({ y, animated: false });
  }

  const autoScroll = useFrameCallback((frame) => {
    "worklet";
    const speed = edgeVelocity.get();
    if (speed === 0 || dragIndex.get() === -1) return;
    const dt = Math.min(frame.timeSincePreviousFrame ?? 16, 32) / 1000;
    const max = Math.max(0, contentH.get() - viewH.get());
    const next = Math.min(Math.max(scrollY.get() + speed * dt, 0), max);
    if (next !== scrollY.get()) {
      scrollY.set(next);
      scheduleOnRN(scrollToY, next);
    }
    applyDistance(dragIndex.get());
  }, false);

  function toggleAutoScroll(active: boolean) {
    autoScroll.setActive(active);
  }

  function setAutoScroll(active: boolean) {
    "worklet";
    if (autoScrollOn.get() === active) return;
    autoScrollOn.set(active);
    scheduleOnRN(toggleAutoScroll, active);
  }

  function claim(index: number): boolean {
    "worklet";
    if (dragIndex.get() !== -1 && dragGeneration.get() === generation) return false;
    dragGeneration.set(generation);
    dragIndex.set(index);
    targetIndex.set(index);
    translation.set(0);
    maxAbs.set(0);
    scrollAtStart.set(scrollY.get());
    lift.set(withTiming(1, { duration: motion(150) }));
    return true;
  }

  function update(index: number, translationY: number, absoluteY: number, pointers: number) {
    "worklet";
    if (dragIndex.get() !== index || pointers > 1) return;
    translation.set(translationY);
    applyDistance(index);
    // Holding still near an edge must open the menu, not scroll the card away.
    const speed = maxAbs.get() < DRAG_THRESHOLD ? 0 : edgeSpeed(absoluteY);
    edgeVelocity.set(speed);
    setAutoScroll(speed !== 0);
  }

  function commitDrop(id: string, to: number) {
    setGeneration((current) => current + 1);
    onCommit(id, to);
  }

  function releaseTo(from: number, dist: number, commit: boolean, id: string, to: number) {
    "worklet";
    lift.set(withTiming(0, { duration: motion(180) }));
    translation.set(
      withTiming(dist, { duration: motion(180) }, (finished) => {
        if (!finished) return;
        if (commit && to !== from) {
          // Leave the offsets in place: they hold the old rows still until the
          // new rows replace them.
          scheduleOnRN(commitDrop, id, to);
        } else {
          dragIndex.set(-1);
          targetIndex.set(-1);
          translation.set(0);
        }
      }),
    );
  }

  function finish(index: number, id: string, canceled: boolean) {
    "worklet";
    if (dragIndex.get() !== index) return;
    setAutoScroll(false);
    edgeVelocity.set(0);
    const comp = scrollY.get() - scrollAtStart.get();
    if (canceled || maxAbs.get() < DRAG_THRESHOLD) {
      targetIndex.set(index);
      releaseTo(index, -comp, false, id, index);
      if (!canceled) scheduleOnRN(onOpenMenuIndex, index);
      return;
    }
    const to = targetIndex.get();
    const settle = settleDistance(heights.get(), DRAG_GAP, index, to) - comp;
    releaseTo(index, settle, true, id, to);
  }

  const drag: DragState = {
    generation,
    dragGeneration,
    dragIndex,
    targetIndex,
    translation,
    maxAbs,
    lift,
    heights,
    scrollY,
    scrollAtStart,
    viewTop,
    viewH,
    contentH,
    edgeVelocity,
    autoScroll,
    reduceMotion,
    claim,
    update,
    finish,
  };

  useImperativeHandle(
    ref,
    () => {
      const stopDrag = () => {
        autoScroll.setActive(false);
        autoScrollOn.set(false);
        edgeVelocity.set(0);
        dragIndex.set(-1);
        targetIndex.set(-1);
        translation.set(0);
        maxAbs.set(0);
        lift.set(0);
      };
      return { cancelDrag: stopDrag };
    },
    [autoScroll, autoScrollOn, edgeVelocity, dragIndex, targetIndex, translation, maxAbs, lift],
  );

  function setHeight(index: number, height: number) {
    heightsRef.current[index] = height;
    heights.set([...heightsRef.current]);
  }

  function measureViewport(event: LayoutChangeEvent) {
    viewH.set(event.nativeEvent.layout.height);
    scrollRef.current?.measureInWindow((_x, y) => {
      viewTop.set(y);
    });
  }

  return (
    <ScrollView
      ref={scrollRef}
      onScroll={(event) => {
        scrollY.set(event.nativeEvent.contentOffset.y);
      }}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      onLayout={measureViewport}
      onContentSizeChange={(_w, h) => {
        contentH.set(h);
      }}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
    >
      {header}
      {accounts.length === 0
        ? emptyNode
        : accounts.map((account, index) => (
            <DraggableRow
              key={account.id}
              account={account}
              index={index}
              now={now}
              colors={colors}
              drag={drag}
              dragEnabled={dragEnabled}
              selected={menuId === account.id}
              searching={searching}
              canMoveUp={index > 0}
              canMoveDown={index < accounts.length - 1}
              onCopy={onCopy}
              onHoldRelease={onOpenMenu}
              onMove={onMove}
              onEdit={onEdit}
              registerTag={registerTag}
              onHeight={setHeight}
            />
          ))}
      {footer}
    </ScrollView>
  );
});

type RowProps = {
  account: Account;
  index: number;
  now: number;
  colors: Colors;
  drag: DragState;
  dragEnabled: boolean;
  selected: boolean;
  searching: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onCopy: (account: Account) => void;
  onHoldRelease: (account: Account) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onEdit: (account: Account) => void;
  registerTag: (id: string, node: ViewInstance | null) => void;
  onHeight: (index: number, height: number) => void;
};

function DraggableRow(props: RowProps) {
  const { account, index, drag, dragEnabled } = props;
  const claimed = useSharedValue(false);

  const pan = usePanGesture({
    enabled: dragEnabled,
    activateAfterLongPress: HOLD_MS,
    maxPointers: 1,
    onActivate: () => {
      claimed.set(drag.claim(index));
    },
    onUpdate: (event) => {
      if (!claimed.get()) return;
      drag.update(index, event.translationY, event.absoluteY, event.numberOfPointers);
    },
    onFinalize: (event) => {
      if (!claimed.get()) return;
      claimed.set(false);
      drag.finish(index, account.id, event.canceled);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <RowBody key={drag.generation} {...props} />
    </GestureDetector>
  );
}

function RowBody({
  account,
  index,
  now,
  colors,
  drag,
  dragEnabled,
  selected,
  searching,
  canMoveUp,
  canMoveDown,
  onCopy,
  onHoldRelease,
  onMove,
  onEdit,
  registerTag,
  onHeight,
}: RowProps) {
  const {
    generation,
    dragGeneration,
    dragIndex,
    targetIndex,
    translation,
    lift,
    heights,
    scrollY,
    scrollAtStart,
    reduceMotion,
  } = drag;

  const rowStyle = useAnimatedStyle(() => {
    const from = dragGeneration.get() === generation ? dragIndex.get() : -1;
    if (from === index) {
      const list = heights.get();
      const limits = dragLimits(list, DRAG_GAP, index);
      const raw = translation.get() + scrollY.get() - scrollAtStart.get();
      const dist = Math.min(Math.max(raw, limits.min), limits.max);
      const raised = lift.get();
      return {
        transform: [{ translateY: dist }, { scale: reduceMotion ? 1 : 1 + 0.03 * raised }],
        zIndex: 10,
        elevation: 8 * raised,
        shadowOpacity: 0.28 * raised,
        shadowRadius: 12 * raised,
        shadowOffset: { width: 0, height: 6 * raised },
      };
    }
    let shift = 0;
    if (from !== -1) {
      const moved = heights.get()[from] + DRAG_GAP;
      const to = targetIndex.get();
      if (from < index && index <= to) shift = -moved;
      else if (to <= index && index < from) shift = moved;
    }
    return {
      transform: [
        { translateY: from === -1 || reduceMotion ? shift : withTiming(shift, { duration: 200 }) },
      ],
      zIndex: 0,
      elevation: 0,
      shadowOpacity: 0,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 0 },
    };
  });

  const outlineStyle = useAnimatedStyle(() => ({
    opacity:
      dragGeneration.get() === generation && dragIndex.get() === index ? lift.get() : 0,
  }));

  return (
    <Animated.View
      style={[styles.row, { shadowColor: colors.shadow }, rowStyle]}
      onLayout={(event) => {
        onHeight(index, event.nativeEvent.layout.height);
      }}
    >
      <AccountTag
        account={account}
        now={now}
        colors={colors}
        selected={selected}
        dragEnabled={dragEnabled}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        searching={searching}
        onCopy={onCopy}
        onHoldRelease={onHoldRelease}
        onMove={onMove}
        onEdit={onEdit}
        registerTag={registerTag}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.outline, { borderColor: colors.accent }, outlineStyle]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, gap: DRAG_GAP },
  row: { borderRadius: 16 },
  outline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderRadius: 16,
    borderTopRightRadius: 44,
    borderBottomRightRadius: 44,
  },
});