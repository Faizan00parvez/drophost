import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const action = process.argv[2] || 'status';

const TARGET_DIRS = ['public'];

function copySnapshot(fromDir, toDir) {
  if (!fs.existsSync(fromDir)) {
    console.error(`Missing snapshot directory: ${fromDir}`);
    process.exit(1);
  }
  for (const dir of TARGET_DIRS) {
    const src = path.join(fromDir, dir);
    const dst = path.join(toDir, dir);
    if (!fs.existsSync(src)) continue;
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, { recursive: true });
  }
  const srcIndex = path.join(fromDir, 'src', 'index.js');
  if (fs.existsSync(srcIndex)) {
    fs.copyFileSync(srcIndex, path.join(toDir, 'src', 'index.js'));
  }
  const destWorker = path.join(toDir, 'public', '_worker.js');
  fs.copyFileSync(path.join(toDir, 'src', 'index.js'), destWorker);
}

if (action === 'restore-v1' || action === 'v1') {
  copySnapshot(path.join(ROOT, 'backups', 'v1-deployed'), ROOT);
  console.log('Restored DropHost v1 design from backups/v1-deployed.');
  console.log('Run "npm test" and "npm run deploy" to publish v1 live.');
} else if (action === 'save-v2') {
  const dest = path.join(ROOT, 'backups', 'v2-redesign');
  fs.mkdirSync(dest, { recursive: true });
  for (const dir of ['public', 'src']) {
    fs.rmSync(path.join(dest, dir), { recursive: true, force: true });
    fs.cpSync(path.join(ROOT, dir), path.join(dest, dir), { recursive: true });
  }
  console.log('Saved DropHost v2 design snapshot to backups/v2-redesign.');
} else if (action === 'apply-v2' || action === 'v2') {
  copySnapshot(path.join(ROOT, 'backups', 'v2-redesign'), ROOT);
  console.log('Applied DropHost v2 design from backups/v2-redesign.');
  console.log('Run "npm test" and "npm run deploy" to publish v2 live.');
} else {
  const hasV1 = fs.existsSync(path.join(ROOT, 'backups', 'v1-deployed', 'public', 'index.html'));
  const hasV2 = fs.existsSync(path.join(ROOT, 'backups', 'v2-redesign', 'public', 'index.html'));
  console.log(JSON.stringify({ hasV1Backup: hasV1, hasV2Snapshot: hasV2 }, null, 2));
}
