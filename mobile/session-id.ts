// A session log's id: omp names its files "<timestamp>_<uuid>.jsonl" and Claude Code "<uuid>.jsonl", so the id is the uuid before the extension.

const UUID_FILE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i;

/** The session id of a log file path; null when there is no file or its name carries no uuid. */
export function sessionIdOf(file: string | null): string | null {
  return file?.match(UUID_FILE)?.[1]?.toLowerCase() ?? null;
}
