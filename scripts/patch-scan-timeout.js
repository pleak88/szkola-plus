// ponytail: patches a dependency. Expo gives its Swift module scan 5 seconds,
// hard-coded; the free Intel build machine needs longer under load and the
// iOS build then fails ("scan-modules timed out after 5000 ms"). Remove this
// script once expo-modules-autolinking makes the limit configurable.
const fs = require('fs');

const file = 'node_modules/expo-modules-autolinking/build/platforms/apple/moduleScanner.js';
try {
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes('timeout: 5000')) {
    fs.writeFileSync(file, source.replace('timeout: 5000', 'timeout: 180000'));
    console.log('scan timeout raised to 180 s');
  } else if (!source.includes('timeout: 180000')) {
    console.warn('scan timeout not found: expo-modules-autolinking changed, check this script');
  }
} catch {
  console.warn('scan timeout not patched: file missing');
}
