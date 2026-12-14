// A pane's Screen button is a peek: the usage log shows it tapped and tapped back to Transcript about equally (57 and 56 in
// two days), almost always before leaving, so the next pane opened on the transcript again. The peek is remembered as the
// pane it was taken in, so it ends by itself on leaving that pane and never needs the stored flag it replaced.

/** Whether `id` shows its transcript, given the pane (if any) the reader peeked at the screen of. */
export const readsTranscript = (peeking: string | null, id: string): boolean => peeking !== id;

/** The peek after a tap of the header's Screen / Transcript button on `id`. */
export const flipPeek = (peeking: string | null, id: string): string | null => (peeking === id ? null : id);
