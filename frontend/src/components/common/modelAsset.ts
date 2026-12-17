// The bin model ships as scrambled, split chunks so the file isn't sitting in the network tab as a
// downloadable .glb. This only deters casual copying; anyone reading this code can rebuild it.
const SEED = 2009781752;
const PARTS = ['0a2d18b6b45c', 'd7ae71e5291c', '6c9c5d5c5505', 'ac64a83732b1', 'aa042d6953f0', '20f89b872d2a'];
const BASE = '/about/assets/';

let pending: Promise<ArrayBuffer> | null = null;

export function loadBinModel(): Promise<ArrayBuffer> {
  pending ??= (async () => {
    const chunks = await Promise.all(PARTS.map(async (name) => {
      const res = await fetch(`${BASE}${name}.dat`);
      if (!res.ok) throw new Error(`asset ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    }));
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let offset = 0;
    for (const c of chunks) { bytes.set(c, offset); offset += c.length; }
    let s = SEED >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      bytes[i] ^= s & 0xff;
    }
    return bytes.buffer;
  })().catch((err) => { pending = null; throw err; });
  return pending;
}
