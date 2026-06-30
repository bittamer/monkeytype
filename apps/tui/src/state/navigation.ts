export type NavigationEntry<Screen extends string = string> = {
  screen: Screen;
};

export type ListNavigationState = {
  cursor: number;
  offset: number;
};

export function pushNavigationEntry<Screen extends string>(
  stack: readonly NavigationEntry<Screen>[],
  screen: Screen,
  limit = 32,
): NavigationEntry<Screen>[] {
  const normalizedLimit = Math.max(Math.floor(limit), 1);
  return [...stack, { screen }].slice(-normalizedLimit);
}

export function popNavigationEntry<Screen extends string>(
  stack: readonly NavigationEntry<Screen>[],
  fallback: Screen,
): { screen: Screen; stack: NavigationEntry<Screen>[] } {
  const previous = stack.at(-1);
  if (previous === undefined) return { screen: fallback, stack: [] };
  return { screen: previous.screen, stack: stack.slice(0, -1) };
}

export function moveListCursor(
  state: ListNavigationState,
  itemCount: number,
  delta: number,
  viewportSize: number,
): ListNavigationState {
  return setListCursor(state, itemCount, state.cursor + delta, viewportSize);
}

export function setListCursor(
  state: ListNavigationState,
  itemCount: number,
  cursor: number,
  viewportSize: number,
): ListNavigationState {
  const normalizedCount = Math.max(Math.floor(itemCount), 0);
  if (normalizedCount === 0) return { cursor: 0, offset: 0 };

  const normalizedViewport = Math.max(Math.floor(viewportSize), 1);
  const maxCursor = normalizedCount - 1;
  const nextCursor = clamp(Math.floor(cursor), 0, maxCursor);
  const maxOffset = Math.max(normalizedCount - normalizedViewport, 0);
  let nextOffset = clamp(Math.floor(state.offset), 0, maxOffset);

  if (nextCursor < nextOffset) {
    nextOffset = nextCursor;
  } else if (nextCursor >= nextOffset + normalizedViewport) {
    nextOffset = nextCursor - normalizedViewport + 1;
  }

  return { cursor: nextCursor, offset: nextOffset };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
