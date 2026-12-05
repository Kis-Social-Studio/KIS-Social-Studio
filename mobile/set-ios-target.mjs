import { readFile, writeFile } from 'node:fs/promises';

const iosBundleId = 'com.kissocialstudio.app';

if (process.argv[2] === '--print-bundle-id') {
  console.log(iosBundleId);
  process.exit(0);
}

const project = new URL('./ios/App/App.xcodeproj/project.pbxproj', import.meta.url);
const contents = await readFile(project, 'utf8');
const target = /IPHONEOS_DEPLOYMENT_TARGET = \d+(?:\.\d+)*;/g;
if (!contents.match(target)) throw Error('Cible Xcode introuvable.');
const bundleId = /(PRODUCT_BUNDLE_IDENTIFIER\s*=\s*)"?(?:com\.kissocialstudio\.kis|com\.kissocialstudio\.app)"?\s*;/g;
if (!contents.match(bundleId)) throw Error('Identifiant iOS KIS introuvable dans le projet Xcode.');
await writeFile(project, contents
  .replace(target, 'IPHONEOS_DEPLOYMENT_TARGET = 17.0;')
  .replace(bundleId, (_, prefix) => prefix + iosBundleId + ';'));

const plist = new URL('./ios/App/App/Info.plist', import.meta.url);
const settings = await readFile(plist,'utf8');
if (!settings.includes('<key>NSFaceIDUsageDescription</key>')) {
  await writeFile(plist,settings.replace('<dict>','<dict>\n\t<key>NSFaceIDUsageDescription</key>\n\t<string>Déverrouiller KIS Social Studio sur cet appareil.</string>'));
}
