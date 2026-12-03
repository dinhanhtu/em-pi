// The phone's share sheet (Web Share API). Typed by hand so this file needs no DOM types.

interface Sharer {
  share?: (data: { title: string; text: string }) => Promise<void>;
}
const sharer = (): Sharer => (globalThis as unknown as { navigator?: Sharer }).navigator ?? {};

/** Whether this browser can hand text to another app. */
export const canShare = (): boolean => typeof sharer().share === "function";

/** Opens the share sheet with `text`; false when the person closed it without choosing an app. */
export async function shareText(text: string, title: string): Promise<boolean> {
  try {
    await sharer().share!({ title, text });
    return true;
  } catch (err) {
    if ((err as Error).name === "AbortError") return false;
    throw err;
  }
}
