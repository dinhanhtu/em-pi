// The Android app's notification switch. Only the app's WebView has `EmPiAndroid.setNotifications`; a browser does not.

interface Env {
  EmPiAndroid?: { notificationsOn?: () => boolean; setNotifications?: (on: boolean) => void };
}

export interface AndroidNotify {
  on: boolean;
  set: (on: boolean) => void;
}

/** The switch when running inside the Android app, else null. */
export function androidNotify(env: Env = globalThis as Env): AndroidNotify | null {
  const app = env.EmPiAndroid;
  if (typeof app?.setNotifications !== "function" || typeof app.notificationsOn !== "function") return null;
  return { on: app.notificationsOn(), set: (on) => app.setNotifications!(on) };
}
