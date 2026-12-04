// The phone's share sheet. A browser has the Web Share API; the Android app's WebView does not, so the app hands the
// page `EmPiAndroid.share` instead. Typed by hand so this file needs no DOM types.

interface Env {
  navigator?: { share?: (data: { title: string; text: string }) => Promise<void> };
  EmPiAndroid?: { share?: (title: string, text: string) => void };
}

/** Whether this page can hand text to another app. */
export const canShare = (env: Env = globalThis as Env): boolean => typeof env.navigator?.share === "function" || typeof env.EmPiAndroid?.share === "function";

/** Opens the share sheet with `text`; false when the person closed it without choosing an app (the app's sheet cannot tell). */
export async function shareText(text: string, title: string, env: Env = globalThis as Env): Promise<boolean> {
  if (typeof env.navigator?.share === "function") {
    try {
      await env.navigator.share({ title, text });
      return true;
    } catch (err) {
      if ((err as Error).name === "AbortError") return false;
      throw err;
    }
  }
  env.EmPiAndroid!.share!(title, text);
  return true;
}
