// Draws a formula. One that can't be drawn throws, and says why.

import temml from "./vendor/temml.mjs";

export function drawFormula(source, display) {
  const box = document.createElement(display ? "div" : "span");
  try {
    box.innerHTML = temml.renderToString(source, { displayMode: display, throwOnError: true });
  } catch (error) {
    throw new Error(error.message.replace(/^\s*(?:ParseError:\s*)?/, "").split("\n")[0]);
  }
  return box;
}
