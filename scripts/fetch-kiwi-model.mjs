/**
 * Vercel 빌드용 Kiwi 모델. tmp/kiwi-models는 gitignore라 배포에 없음.
 * cong.mdl이 있으면 건너뛰고, 없으면 v0.23.1 base tgz를 받아 푼다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = path.join(ROOT, 'tmp', 'kiwi-models');
const MODEL = path.join(DEST, 'models', 'cong', 'base', 'cong.mdl');
const TGZ_URL =
  'https://github.com/bab2min/Kiwi/releases/download/v0.23.1/kiwi_model_v0.23.1_base.tgz';

function readCString(buf, start, len) {
  const slice = buf.subarray(start, start + len);
  const z = slice.indexOf(0);
  return slice.subarray(0, z === -1 ? len : z).toString('utf8').trim();
}

/**
 * @param {Buffer} tar
 * @param {string} destDir
 */
function extractTar(tar, destDir) {
  const destRoot = path.resolve(destDir);
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const name = readCString(header, 0, 100);
    const prefix = readCString(header, 345, 155);
    const rel = prefix ? `${prefix}/${name}` : name;
    const size = Number.parseInt(readCString(header, 124, 12), 8) || 0;
    const type = String.fromCharCode(header[156] || 0);
    offset += 512;
    const data = tar.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;
    if (!rel || rel === '.') continue;
    const out = path.resolve(destRoot, rel);
    if (out !== destRoot && !out.startsWith(destRoot + path.sep)) {
      throw new Error(`unsafe tar path: ${rel}`);
    }
    if (type === '5' || rel.endsWith('/')) {
      fs.mkdirSync(out, { recursive: true });
      continue;
    }
    if (type !== '0' && type !== '\0') continue;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
}

if (fs.existsSync(MODEL)) {
  console.log(`skip: ${path.relative(ROOT, MODEL)}`);
} else {
  fs.mkdirSync(DEST, { recursive: true });
  console.log(`fetch: ${TGZ_URL}`);
  const res = await fetch(TGZ_URL);
  if (!res.ok) {
    throw new Error(`kiwi model download failed: ${res.status} ${res.statusText}`);
  }
  const gz = Buffer.from(await res.arrayBuffer());
  extractTar(gunzipSync(gz), DEST);
  if (!fs.existsSync(MODEL)) {
    throw new Error(`extract failed: missing ${path.relative(ROOT, MODEL)}`);
  }
  console.log(`ok: ${path.relative(ROOT, MODEL)}`);
}

const kiwiDistPkg = path.join(ROOT, 'node_modules', 'kiwi-nlp', 'dist', 'package.json');
const kiwiDistBody = '{"type":"module"}';
let kiwiDistCurrent = '';
try {
  kiwiDistCurrent = fs.readFileSync(kiwiDistPkg, 'utf8').trim();
} catch {
  kiwiDistCurrent = '';
}
if (kiwiDistCurrent === kiwiDistBody) {
  console.log(`skip: ${path.relative(ROOT, kiwiDistPkg)}`);
} else {
  fs.mkdirSync(path.dirname(kiwiDistPkg), { recursive: true });
  fs.writeFileSync(kiwiDistPkg, kiwiDistBody);
  console.log(`ok: ${path.relative(ROOT, kiwiDistPkg)}`);
}
