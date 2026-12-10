import { NextResponse } from 'next/server';

export const MAX_REQUEST_BYTES = 100 * 1024;

function bodyError(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function readRequestBytes(request: Request): Promise<Uint8Array | NextResponse> {
  const declared = request.headers.get('content-length');
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) return bodyError(400, 'Invalid Content-Length');
    if (Number(declared) > MAX_REQUEST_BYTES) return bodyError(413, 'Request body too large');
  }
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_REQUEST_BYTES);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, size);
      if (size + value.byteLength > MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => {});
        return bodyError(413, 'Request body too large');
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } catch {
    return bodyError(400, 'Could not read request body');
  } finally {
    reader.releaseLock();
  }
}

export function decodeRequestText(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function readRequestJson(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return bodyError(415, 'Expected application/json');
  }
  const bytes = await readRequestBytes(request);
  if (bytes instanceof NextResponse) return bytes;
  try {
    return JSON.parse(decodeRequestText(bytes)) as unknown;
  } catch {
    return bodyError(400, 'Invalid JSON payload');
  }
}
