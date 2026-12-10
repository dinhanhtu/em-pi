/** What to tell someone whose browser cannot take push, from why it cannot: a plain-HTTP address (name the secure one when the server knows it), or a browser that only allows push from the Home Screen. */
export function pushUnsupportedNote(secure: boolean, here: string, publicUrl: string | null): string {
  if (secure) return "This browser can't receive push here. On iPhone or iPad add this page to the Home Screen first, then open it from there and tap the bell.";
  if (publicUrl?.startsWith("https://") && new URL(publicUrl).origin !== here) return `Push needs HTTPS, and this address is plain HTTP. Open ${publicUrl} instead, then tap the bell.`;
  return "Push needs HTTPS, and this address is plain HTTP. Open the dashboard through its HTTPS address, then tap the bell.";
}
