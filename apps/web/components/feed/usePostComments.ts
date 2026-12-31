import { useState } from "react";
import { flushSync } from "react-dom";

/**
 * The comments under a post: shut, open to read, or open with the cursor in the box.
 * The comment button is for writing, so it only shuts them once they're open that way.
 */
export function usePostComments() {
  const [state, setState] = useState<"shut" | "reading" | "writing">("shut");
  return {
    open: state !== "shut",
    writing: state === "writing",
    read: () => setState("reading"),
    shut: () => setState("shut"),
    // Drawn before the tap is over: iPhones only bring up the keyboard for a box that takes the cursor during one.
    toggle: () => flushSync(() => setState(state === "writing" ? "shut" : "writing")),
  };
}
