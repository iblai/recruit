/** The first message in a DRF error value: a string, a list, or nested documents. */
function firstMessage(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) return value.join(" ");
  const items = Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? Object.values(value)
      : [];
  for (const item of items) {
    const message = firstMessage(item);
    if (message) return message;
  }
  return "";
}

/** The platform's words in an error body; "" when it has none (an HTML page, nothing). */
export function detailOf(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const d = data as Record<string, unknown>;
  const text = [d.detail, d.message, d.error].find((v) => typeof v === "string");
  if (typeof text === "string") return text;
  // DRF field errors: { field: ["msg"] }, nested for JSON documents.
  const [first] = Object.entries(d);
  return first ? `${first[0]}: ${firstMessage(first[1]) || String(first[1])}` : "";
}
