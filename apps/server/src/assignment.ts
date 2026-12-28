type Chapter = { id: string; number: string | null; title: string };
type Hint = { chapterTitle?: unknown; chapterNumber?: unknown };

function normalize(value: unknown) {
  return String(value ?? "").normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
}

function numberKey(value: unknown) {
  return normalize(value).replace(/^(rozdział|chapter)\s+/, "").replace(/\.$/, "");
}

// Only infer missing page headers if every available clue points to one chapter.
export function suggestChapters(
  chapters: Chapter[],
  photos: { id: string; result: Hint | null }[],
  manual: Record<string, string> = {},
) {
  const suggested: Record<string, string> = {};
  const destinations = new Set<string>();
  const missing: string[] = [];
  for (const { id, result } of photos) {
    if (manual[id]) {
      destinations.add(manual[id]);
      continue;
    }
    const title = normalize(result?.chapterTitle);
    const number = numberKey(result?.chapterNumber);
    if (!title && !number) {
      missing.push(id);
      continue;
    }
    const matches = chapters.filter(c => {
      if (title && normalize(c.title) !== title) return false;
      if (!number) return true;
      return c.number ? numberKey(c.number) === number : !!title;
    });
    const target = matches.length === 1 ? matches[0]!.id : "";
    destinations.add(target);
    if (target) suggested[id] = target;
  }
  const [only] = destinations;
  if (destinations.size === 1 && only && Object.keys(suggested).length) {
    for (const id of missing) suggested[id] = only;
  }
  return suggested;
}
