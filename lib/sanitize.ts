/**
 * Create safe JSON-LD structured data script content
 */
export function createSafeJsonLd(data: unknown): string {
  const jsonString = JSON.stringify(data);
  // Escape HTML tags in JSON to prevent XSS
  const escaped = (jsonString || "null")
    .replace(/&/g, "\\u0026")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return escaped;
}
