// How a "tell raspberry to ..." command opens. No imports, so the omp extension and the claude hook can share it
// with the server without loading the server's code.

// A bare "send" is left out on purpose: "send raspberry the logs" has no clean message to pass on, but "send to raspberry ..."
// has. "tell to" and "ask to" are the same command, and the name may be written "@em-pi" as the phone's box suggests it.
export const VERB = /^\s*(?:please\s+)?(?:(?:tell|ask)(?:\s+to)?|have|send\s+to)\s+(?:(?:the|my)\s+)?@?(?=\S)/i;

/** Whether the text opens like a command at all: a cheap test before anything asks the server. */
export const looksLikeTell = (text: string): boolean => VERB.test(text);
