# Keyring: Stage 10, drag to reorder

**Goal:** the owner holds an account card, drags it up or down, and lets go. The new order is saved.

The rules in `AGENTS.md`, `QODER_INSTRUCTIONS.md` and `REDESIGN.md` still apply, except where this file changes how press and hold works.

## 1. Rules

- **No new dependencies.** `react-native-gesture-handler` 3.3, `react-native-reanimated` 4.7 and `react-native-worklets` are already installed. Don't add a drag-list package or `expo-haptics`.
- Don't change `src/storage.ts`, `src/lock.ts`, `src/backup.ts`, or anything about how accounts are stored.
- Save through the existing `persistOrder` queue in `app/index.tsx`. Don't write a second one.
- **Don't run `expo prebuild`.** This stage changes only JavaScript, and prebuild clears the owner's signing settings in Xcode.
- Don't delete Keyring from any phone or simulator. Use fake accounts only. Never log codes or secrets.

Gesture Handler 3 changed its API. Read these first, and check names against the installed packages:
- https://docs.expo.dev/versions/v58.0.0/sdk/gesture-handler/
- https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/use-pan-gesture

Use `usePanGesture` with `activateAfterLongPress`, not the old `Gesture.Pan()` builder. Use `scheduleOnRN` from `react-native-worklets` to call normal functions from a gesture. Check whether Expo Router already provides `GestureHandlerRootView`; add one in `app/_layout.tsx` only if it doesn't.

## 2. How it behaves

| Action | Result |
|---|---|
| Tap | Copies the code, as now |
| Swipe without holding | Scrolls the list, as now |
| Hold 400 ms | The card lifts |
| Hold, then let go without moving | Opens the account menu, as now |
| Hold, then move more than 8 points | Drags the card. The menu doesn't open |
| Let go after dragging | The card settles into place and the order is saved |

A hold must **never** copy the code, whether or not the card moved.

**The menu now opens on release**, not at 400 ms. This is the only change to it. Its rows are Copy code and Edit. Move up and Move down stay as VoiceOver actions on each card, not as menu rows.

**While dragging:**
- The card follows the finger up and down only. It has the 2 px `accent` outline, scale 1.03 and a soft shadow, and is drawn above the others. Add the shadow color to `src/components/use-colors.ts`.
- Other cards slide to open a gap when the dragged card's leading edge (its bottom moving down, its top moving up) passes their center, about 200 ms.
- Cards have different heights (no issuer, large text), so use measured heights, not a fixed one.
- The card can't go above the first position or below the last.
- Near the top or bottom edge of the visible list, the list scrolls by itself, faster closer to the edge. It stops at the ends. The card stays under the finger. It starts only after the finger has moved more than 8 points, so a still hold near an edge opens the menu.
- Codes and rings keep updating every second. That update must not move, drop or flicker the card.
- Only one card can be dragged at a time. Ignore a second finger.
- With Reduce Motion on, skip the scale and sliding animations. Dragging still works.

**While searching:** no dragging. A hold still opens the menu.

**With one account:** no dragging. A hold still opens the menu.

**Saving:**
- Save once, on release, and only if the position changed. No toast on success.
- Update the list and `orderRef`, and increase `moveGenerationRef`, exactly as `moveAccount` does now. Share that code between both.
- If saving fails, the existing error toast and reload apply.
- There must be no flash of the old order when the card is let go.

**Cancelling:** if the app stops being active, locks, loses screen focus, or the system cancels the gesture during a drag, put the card back in its original place. Save nothing and don't open the menu. Check `event.canceled`.

**If the list reloads during a drag** (`load()`), finish or cancel the drag cleanly. Never save an order that drops an account.

**Hint below the list:** "Hold an account and drag to move it. Hold and let go for more options." With one account: "Press and hold an account for more options." Still hidden while searching.

## 3. How to build it

- `app/index.tsx` is already long. Put the card in `src/components/account-tag.tsx` and the drag list in `src/components/account-list.tsx`.
- Put the position math in `src/reorder.ts` as pure functions with no UI: the target position from the measured heights, the 12 point gap and the drag distance; and moving an id from one position to another.
- `FlatList` removes cards that are off screen, which would lose measured heights and could remove the dragged card during auto-scroll. Use a scroll view that keeps all cards mounted.
- With every card mounted, the update each second must stay cheap. Memoize the card, and work out a code again only when its time period changes, not every second.
- Run the drag on the UI thread. Don't set React state on every finger movement.
- The React Compiler is on. Follow the Reanimated docs for reading and writing shared values with it (`get()` and `set()`).

## 4. Tests

Add `__tests__/reorder.test.ts`:
- Move first to last, last to first, one step each way, and no movement.
- Cards of different heights.
- Dragging far past both ends stays inside the list.
- One account, and an empty list.
- An unknown id changes nothing. The result always has exactly the same ids as the input.

## 5. Check before reporting

1. `npx tsc --noEmit`, `npm run lint`, `npm test`.
2. In a Release build on the iPhone simulator, with at least 15 fake accounts, some without an issuer:
   - Every row of the table in section 2.
   - Drag first to last with auto-scroll, and back.
   - Close and reopen the app: the order is kept.
   - Hold a drag for 35 seconds, so codes change during it.
   - Start a drag, then send the app to the background: the old order returns.
   - Search, then hold: the menu opens and nothing drags.
   - Repeat a drag at the largest text size and with Reduce Motion on.
3. Screenshots, light and dark: a card being dragged with the gap visible, the list afterwards, and the menu after a hold.
4. If you can't make real touches in the simulator, say so clearly and list which checks weren't done with real touches. Don't report them as passed.
5. Remove all temporary test code before the final commit.

Commit in small steps, with this file in the first commit. Don't push. Then stop and send the stage report from `QODER_INSTRUCTIONS.md`.
