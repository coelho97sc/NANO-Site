import { createElement, type ReactElement } from "react";
import NanoNubi from "./nubi-drawing.js";

/**
 * Nubi, NANO's mascot. The drawing is not here: `nubi-drawing.js` is an exact
 * copy of the one the app and its island share (see docs/SOURCES.md). This
 * file only turns it into markup, on the server, so it costs no JavaScript.
 */
export type NubiMood =
  "calm" | "listening" | "thinking" | "speaking" | "done" | "error";

/** [tag, attributes, children], as the drawing returns it. */
type Shape = [string, Record<string, string | number>, Shape[]?];

const { drawing } = NanoNubi as unknown as {
  drawing: (options: { mood: NubiMood; size: number; id: string }) => {
    mood: NubiMood;
    viewBox: string;
    nodes: Shape[];
  };
};

const camel = (name: string) =>
  name === "class"
    ? "className"
    : name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

function toReact(
  [tag, attributes, children]: Shape,
  key: number,
): ReactElement {
  const props = Object.fromEntries(
    Object.entries(attributes).map(([name, value]) => [camel(name), value]),
  );
  return createElement(tag, { key, ...props }, children?.map(toReact));
}

export function Nubi({ mood, size }: { mood: NubiMood; size: number }) {
  const picture = drawing({ mood, size, id: `nubi-${mood}` });
  return (
    <svg
      className={`nubi nubi--${picture.mood}`}
      viewBox={picture.viewBox}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      {picture.nodes.map(toReact)}
    </svg>
  );
}
