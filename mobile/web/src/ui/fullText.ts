import type { CSSProperties } from "react";

/** For text a person has to read to the end (an error, a report, what a step printed). The shared `.prompt` class clamps to two lines, which suits a list of cards. */
export const fullText: CSSProperties = { display: "block", whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit" };
