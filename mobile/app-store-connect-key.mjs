import { createPrivateKey } from 'node:crypto';

export function readAppStoreConnectKey(value) {
  const input = (value || '').trim().replace(/\\r\\n|\\n/g, '\n');
  if (!input) {
    throw new Error('Le secret ASC_PRIVATE_KEY est vide ou inaccessible.');
  }

  let key;
  try {
    if (input.startsWith('-----BEGIN PRIVATE KEY-----')) {
      key = createPrivateKey(input);
    } else {
      const base64 = input.replace(/\s/g, '');
      const decoded = Buffer.from(base64, 'base64');
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) ||
          decoded.toString('base64').replace(/=+$/, '') !== base64.replace(/=+$/, '')) {
        throw new Error();
      }

      // Accept both base64-encoded .p8 files and the body of a PKCS#8 PEM.
      key = decoded.subarray(0, 27).toString() === '-----BEGIN PRIVATE KEY-----'
        ? createPrivateKey(decoded)
        : createPrivateKey({ key: decoded, format: 'der', type: 'pkcs8' });
    }
  } catch {
    throw new Error('Le secret ASC_PRIVATE_KEY ne contient pas une clé .p8 lisible.');
  }

  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new Error('La clé App Store Connect doit utiliser la courbe P-256.');
  }
  return key;
}
