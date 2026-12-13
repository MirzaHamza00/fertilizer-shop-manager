// On macOS builds, give the app an ad-hoc signature (free, no Apple account).
// Without any signature, Apple-chip Macs say the app "is damaged".
const { execSync } = require('child_process');
const path = require('path');

exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appPath = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  console.log('Ad-hoc signing', appPath);
  execSync(`codesign --force --deep --sign - "${appPath}"`, { stdio: 'inherit' });
};
