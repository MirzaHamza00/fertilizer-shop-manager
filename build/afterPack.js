// On macOS builds, give the app an ad-hoc signature (free, no Apple account).
// Apple-chip Macs refuse to run code with a broken signature, and renaming the
// app breaks Electron's original one. We re-sign from the inside out:
// every helper app and framework first, then the main app. (Using --deep in one
// step can leave helpers that macOS silently refuses to start.)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function sign(target) {
  execFileSync('codesign', ['--force', '--sign', '-', '--timestamp=none', target], { stdio: 'inherit' });
}

exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appPath = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  const fw = path.join(appPath, 'Contents', 'Frameworks');
  console.log('Ad-hoc signing (inside out):', appPath);

  // 1. Loose libraries and helper programs inside frameworks (deepest first)
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) return [];
    return e.isDirectory() ? walk(p) : [p];
  });
  const isExec = f => { try { return (fs.statSync(f).mode & 0o111) !== 0; } catch (e) { return false; } };
  walk(fw)
    .filter(f => /\.(dylib|so|node)$/.test(f) || (isExec(f) && !/\.app\/Contents\/MacOS\//.test(f)))
    .sort((a, b) => b.split(path.sep).length - a.split(path.sep).length)
    .forEach(sign);

  // 2. Frameworks, then helper apps
  const items = fs.readdirSync(fw);
  items.filter(n => n.endsWith('.framework')).forEach(n => sign(path.join(fw, n)));
  items.filter(n => n.endsWith('.app')).forEach(n => sign(path.join(fw, n)));

  // 3. The main app last
  sign(appPath);
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath], { stdio: 'inherit' });
};
