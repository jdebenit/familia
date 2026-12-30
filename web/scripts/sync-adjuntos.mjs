import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve(process.cwd(), '..', 'Adjuntos');
const destDir = path.resolve(process.cwd(), 'public', 'adjuntos');

if (!fs.existsSync(srcDir)) {
  console.log('[sync-adjuntos] No Adjuntos/ directory found, skipping.');
  process.exit(0);
}

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });

let count = 0;
function copyRecursive(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const srcPath = path.join(from, entry.name);
    const dstPath = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(dstPath, { recursive: true });
      copyRecursive(srcPath, dstPath);
    } else if (!entry.name.startsWith('.') && !entry.name.toLowerCase().endsWith('.md')) {
      fs.copyFileSync(srcPath, dstPath);
      count++;
    }
  }
}

copyRecursive(srcDir, destDir);
console.log(`[sync-adjuntos] Synced ${count} file(s) from ../Adjuntos -> public/adjuntos`);
