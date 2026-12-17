/**
 * A code as the platform's slugs take it (64 at most): lowercase letters, digits, dashes and
 * underscores. `typing` keeps a trailing dash, so a code typed by hand can hold one.
 */
export function slugify(value: string, typing = false): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 64);
  return typing ? slug : slug.replace(/-+$/, "");
}
