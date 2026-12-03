// A minimal ZIP writer: stored (uncompressed) entries, enough for exporting a folder of files.
// No ZIP64, so an archive must stay under 4 GB and 65,535 entries.

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(entries: ZipEntry[], date = new Date()): Uint8Array<ArrayBuffer> {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const files = entries.map((e) => ({ name: new TextEncoder().encode(e.name), data: e.data, crc: crc32(e.data) }));
  const localSize = files.reduce((n, f) => n + 30 + f.name.length + f.data.length, 0);
  const centralSize = files.reduce((n, f) => n + 46 + f.name.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const v = new DataView(out.buffer);
  let at = 0;
  const u16 = (n: number) => { v.setUint16(at, n, true); at += 2; };
  const u32 = (n: number) => { v.setUint32(at, n, true); at += 4; };
  const bytes = (b: Uint8Array) => { out.set(b, at); at += b.length; };
  // Fields shared by local and central headers: version needed, UTF-8 flag, stored, time, date, crc, sizes, name length.
  const common = (f: (typeof files)[number]) => {
    u16(20); u16(0x0800); u16(0); u16(time); u16(day); u32(f.crc); u32(f.data.length); u32(f.data.length); u16(f.name.length);
  };
  const offsets: number[] = [];
  for (const f of files) {
    offsets.push(at);
    u32(0x04034b50); common(f); u16(0); bytes(f.name); bytes(f.data);
  }
  files.forEach((f, k) => {
    // Version made by, then the common fields, extra, comment, disk, attributes and the local header offset.
    u32(0x02014b50); u16(20); common(f); u16(0); u16(0); u16(0); u16(0); u32(0); u32(offsets[k]!); bytes(f.name);
  });
  u32(0x06054b50); u16(0); u16(0); u16(files.length); u16(files.length); u32(centralSize); u32(localSize); u16(0);
  return out;
}
