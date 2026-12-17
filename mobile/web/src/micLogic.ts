/** `start` is the wait for the phone to hand over the microphone, which can take a second or more. */
export type MicPhase = "idle" | "start" | "rec" | "work";

/**
 * What a tap on the mic button does. While the microphone is being opened a tap must do nothing: each extra start released the
 * capture the one before it was still opening, and the log held runs of 5 to 8 taps in two seconds (rage on the button).
 */
export const micTapAction = (phase: MicPhase): "start" | "stop" | "wait" => (phase === "idle" ? "start" : phase === "rec" ? "stop" : "wait");

export const micLabel = (phase: MicPhase): string =>
  phase === "rec" ? "Stop and transcribe" : phase === "work" ? "Transcribing" : phase === "start" ? "Starting the microphone" : "Record a voice message";
