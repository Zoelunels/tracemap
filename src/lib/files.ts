/** Same limit as the API: larger documents are refused there anyway, so fail early here with a clear message. */
export const MAX_SPEC_BYTES = 2 * 1024 * 1024;

export async function readFileText(f: File): Promise<string> {
  if (f.size > MAX_SPEC_BYTES)
    throw new Error(`${f.name} is ${(f.size / 1048576).toFixed(1)} MiB; the limit is 2 MiB.`);
  return await f.text();
}
