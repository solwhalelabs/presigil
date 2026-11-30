import { readFileSync, writeFileSync } from 'node:fs';

// Minimal JSON-RPC client. Read and simulate methods only: the firewall never signs or sends.
export const ALLOWED = new Set(['getAccountInfo', 'getMultipleAccounts', 'getEpochInfo', 'simulateTransaction', 'getAddressLookupTable']);

export type Rpc = (method: string, params: unknown[]) => Promise<any>;

export function httpRpc(url: string): Rpc {
  let id = 0;
  return async (method, params) => {
    if (!ALLOWED.has(method)) throw new Error(`rpc method ${method} is not allowed (read and simulate only)`);
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
      });
      if (res.status === 429 && attempt < 4) { await new Promise(r => setTimeout(r, 1000 * (attempt + 1))); continue; }
      if (!res.ok) throw new Error(`rpc ${method}: HTTP ${res.status}`);
      const j: any = await res.json();
      if (j.error) throw new Error(`rpc ${method}: ${j.error.message}`);
      return j.result;
    }
  };
}

// Record live responses to a JSON file, or replay them offline (tests and CI).
const key = (m: string, p: unknown[]) => JSON.stringify([m, p]);

export function recordingRpc(inner: Rpc, path: string): Rpc & { save(): void } {
  const entries: Record<string, any> = {};
  const f: any = async (m: string, p: unknown[]) => { const r = await inner(m, p); entries[key(m, p)] = r; return r; };
  f.save = () => writeFileSync(path, JSON.stringify(entries, null, 1) + '\n');
  return f;
}

export function replayRpc(path: string): Rpc {
  const entries = JSON.parse(readFileSync(path, 'utf8'));
  return async (m, p) => {
    if (!ALLOWED.has(m)) throw new Error(`rpc method ${m} is not allowed`);
    const k = key(m, p);
    if (!(k in entries)) throw new Error(`fixture has no response for ${m}`);
    return entries[k];
  };
}
