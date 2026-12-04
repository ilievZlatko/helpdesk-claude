/**
 * `text` (untrusted: e.g. a student's email) made safe to put inside the
 * prompt's own `tags`: any of them it contains loses its `<`, so it can't
 * close a tag and pass itself off as the prompt.
 */
export function promptData(text: string, tags: readonly string[]): string {
  const names = tags.join('|');
  return text.replace(new RegExp(`<(\\/?)(${names})\\b`, 'gi'), '‹$1$2');
}

/** `text` cut to `max` characters, saying so. */
export function cutText(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[…cut]`;
}
