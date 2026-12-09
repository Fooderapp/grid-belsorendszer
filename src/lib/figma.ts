import "server-only";

/** Figma link → előnézeti kép. Tokennel az API-ból, anélkül a nyilvános oEmbedből. */
export async function figmaPreview(url: string): Promise<string | null> {
  if (!/^https:\/\/(www\.)?figma\.com\//.test(url)) return null;
  try {
    const token = process.env.FIGMA_TOKEN;
    const key = url.match(/figma\.com\/(?:file|design|proto|board)\/([a-zA-Z0-9]+)/)?.[1];
    const node = new URL(url).searchParams.get("node-id")?.replace(/-/g, ":");
    if (token && key) {
      if (node) {
        const r = await fetch(`https://api.figma.com/v1/images/${key}?ids=${encodeURIComponent(node)}&format=png&scale=1`, { headers: { "X-Figma-Token": token } });
        const j = (await r.json()) as { images?: Record<string, string> };
        const img = j.images && Object.values(j.images)[0];
        if (img) return img;
      }
      const r = await fetch(`https://api.figma.com/v1/files/${key}?depth=1`, { headers: { "X-Figma-Token": token } });
      const j = (await r.json()) as { thumbnailUrl?: string };
      if (j.thumbnailUrl) return j.thumbnailUrl;
    }
    const r = await fetch(`https://www.figma.com/api/oembed?url=${encodeURIComponent(url)}`);
    if (!r.ok) return null;
    const j = (await r.json()) as { thumbnail_url?: string };
    return j.thumbnail_url || null;
  } catch {
    return null;
  }
}
