// Small text helpers shared by the views. Everything the site shows comes from
// outside (the station's APIs and feeds), so links are checked before they are used.

const BARE_DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i;
// A full stop after a title ("Dr.") or an initial ("J.S. Bach") does not end a sentence.
const NOT_A_SENTENCE_END = /\b(Dr|Mr|Mrs|Ms|Fr|St|Sr|Jr|[A-Z])\.$/;

/** A usable http(s) address, or null. Repairs "nytimes.com/thedaily"; refuses script and data links. */
export function safeHttpUrl(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const candidate = BARE_DOMAIN_PATTERN.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? candidate : null;
  } catch {
    return null;
  }
}

/** The first sentence of a description, cut cleanly with an ellipsis if it runs past maxLength. */
export function firstSentence(text, maxLength = 160) {
  if (typeof text !== "string") return "";
  const squeezed = text.replace(/\s+/g, " ").trim();
  if (squeezed === "") return "";

  let sentence = squeezed;
  // The station's feeds sometimes drop the space after a full stop ("Coast.Regular"),
  // so a capital letter straight after one also counts as a new sentence.
  const sentenceEnd = /[.!?](["”’]?)(?=\s|$|[A-Z])/g;
  let match;
  while ((match = sentenceEnd.exec(squeezed)) !== null) {
    const upToFullStop = squeezed.slice(0, match.index + 1);
    if (!NOT_A_SENTENCE_END.test(upToFullStop)) {
      sentence = upToFullStop + match[1]; // keep a closing quote with its sentence
      break;
    }
  }

  if (sentence.length <= maxLength) return sentence;
  const cut = sentence.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : maxLength).replace(/[,;:]$/, "")}…`;
}
