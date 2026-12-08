// LZ4 frames (the codec Arrow IPC files use for compressed buffers), decoded in place with no dependency: the frame
// header, then its blocks (compressed, or stored as they are), each block's matches reaching back into earlier output.

const MAGIC = 0x184d2204;

export function lz4Frame(src: Uint8Array): Uint8Array {
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  if (src.length < 7 || dv.getUint32(0, true) !== MAGIC) throw new Error('Not an LZ4 frame');
  const flg = src[4];
  const bd = src[5];
  const blockChecksum = (flg >> 4) & 1;
  const hasSize = (flg >> 3) & 1;
  const hasDict = flg & 1;
  const blockMax = [0, 0, 0, 0, 1 << 16, 1 << 18, 1 << 20, 1 << 22][(bd >> 4) & 7] || 1 << 16;
  let ip = 6;
  let size = -1;
  if (hasSize) {
    size = Number(dv.getBigUint64(ip, true));
    ip += 8;
  }
  if (hasDict) ip += 4;
  ip += 1; // the header's checksum
  let out = new Uint8Array(size >= 0 ? size : blockMax * 2);
  let op = 0;
  const room = (n: number) => {
    if (op + n <= out.length) return;
    const bigger = new Uint8Array(Math.max(out.length * 2, op + n));
    bigger.set(out.subarray(0, op));
    out = bigger;
  };
  while (ip + 4 <= src.length) {
    let bs = dv.getUint32(ip, true);
    ip += 4;
    if (bs === 0) break;
    const stored = (bs & 0x80000000) !== 0;
    bs &= 0x7fffffff;
    const end = ip + bs;
    if (end > src.length) throw new Error('Cut short LZ4 data');
    if (stored) {
      room(bs);
      out.set(src.subarray(ip, end), op);
      op += bs;
    } else {
      room(blockMax);
      while (ip < end) {
        const token = src[ip++];
        let lit = token >> 4;
        if (lit === 15) {
          let s: number;
          do {
            s = src[ip++];
            lit += s;
          } while (s === 255);
        }
        room(lit);
        out.set(src.subarray(ip, ip + lit), op);
        ip += lit;
        op += lit;
        if (ip >= end) break;
        const offset = src[ip] | (src[ip + 1] << 8);
        ip += 2;
        let ml = token & 15;
        if (ml === 15) {
          let s: number;
          do {
            s = src[ip++];
            ml += s;
          } while (s === 255);
        }
        ml += 4;
        if (!offset || offset > op) throw new Error('Bad LZ4 data');
        room(ml);
        // A match may overlap what it writes (offset smaller than its length): copied a byte at a time.
        for (let k = 0, from = op - offset; k < ml; k++) out[op + k] = out[from + k];
        op += ml;
      }
    }
    ip = end + (blockChecksum ? 4 : 0);
  }
  return out.subarray(0, op);
}
