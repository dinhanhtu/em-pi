const statusOf = (err: unknown): number | undefined => (err instanceof Error && "status" in err ? (err as { status?: number }).status : undefined);

/** The question was answered or withdrawn (the route's 410): nothing is left to answer. */
export const questionGone = (err: unknown): boolean => statusOf(err) === 410;

/** The terminal no longer matches what the phone showed (the route's 409: the card moved, the question left the screen, the answers did not land): the phone's copy is stale. */
export const questionMoved = (err: unknown): boolean => statusOf(err) === 409;
