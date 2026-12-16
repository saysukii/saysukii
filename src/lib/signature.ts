/** a drawn signature, kept as a png data url */
export function isSignatureDataUrl(value: string | null | undefined): value is string {
  return typeof value === "string" && value.startsWith("data:image/png;base64,");
}
