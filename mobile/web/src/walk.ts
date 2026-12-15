// The order the pane list was last drawn in, its filters and search included: a pane's Previous/Next arrows walk the way
// the person walked to get there. Kept in memory only — after a reload, or a pane opened from a notification, the view
// falls back to the whole list's order, so the arrows still step through panes.
let order: string[] = [];

export const rememberWalk = (ids: string[]): void => {
  order = ids;
};

export const walkOrder = (): string[] => order;