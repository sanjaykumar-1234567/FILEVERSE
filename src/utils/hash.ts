/**
 * Computes a real SHA-256 hex digest using the Web Crypto API.
 */
export async function computeSHA256(data: ArrayBuffer | Blob): Promise<string> {
  const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computeTextSHA256(text: string): Promise<string> {
  const encoder = new TextEncoder();
  return computeSHA256(encoder.encode(text).buffer as ArrayBuffer);
}
