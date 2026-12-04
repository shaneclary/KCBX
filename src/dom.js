// A small element builder. Station data only ever reaches the page as text
// nodes or checked attributes, never as markup.
import { safeHttpUrl } from "./format.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * el("a", { class: "row", href: link, onclick: handler }, "Label", childElement)
 * Attributes that are null, undefined or false are left off.
 */
export function el(tagName, attributes = {}, ...children) {
  const element = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === "class") element.className = value;
    else if (name.startsWith("on") && typeof value === "function") element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? "" : String(value));
  }
  appendChildren(element, children);
  return element;
}

function appendChildren(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** One of the icons defined in index.html. Decorative: name the control, not the icon. */
export function icon(iconName) {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  const use = document.createElementNS(SVG_NAMESPACE, "use");
  use.setAttribute("href", `#icon-${iconName}`);
  svg.append(use);
  return svg;
}

/**
 * A link that leaves this site, opening in a new tab. Most of these addresses
 * come from the station's feeds, so each is checked here, whatever checked it
 * before: one that is not a plain web address is shown as text, not as a link.
 */
export function outboundLink(href, label, attributes = {}) {
  const address = safeHttpUrl(href);
  if (!address) return el("span", {}, label);
  return el("a", { href: address, target: "_blank", rel: "noopener", ...attributes }, label);
}

export function replaceChildren(parent, ...children) {
  parent.replaceChildren();
  appendChildren(parent, children);
}

/** Tells screen-reader users about a change they cannot see. */
export function announce(message) {
  const announcer = document.querySelector("[data-announcer]");
  if (announcer) announcer.textContent = message;
}
