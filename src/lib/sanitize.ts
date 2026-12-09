import "server-only";
import sanitizeHtml from "sanitize-html";

/** A brief HTML-t mentés előtt szanitizáljuk: csak a szerkesztő által előállított tagek maradnak. */
export function sanitizeBrief(html: string) {
  return sanitizeHtml(html || "", {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "h2", "h3", "ul", "ol", "li", "a", "blockquote", "pre", "code"],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["https", "http", "mailto"],
    transformTags: { a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }) },
  }).slice(0, 50000);
}
