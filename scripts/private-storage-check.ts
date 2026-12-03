import { required } from '../src/adapters/db/transaction';
import type { PrivateProofStoragePort } from '../src/core/ports/bank.port';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG1sAAAAASUVORK5CYII=',
  'base64',
);
export class StorageCheckError extends Error {}

function checkUnavailable(response: Response, description: string) {
  if (response.status !== 403 && response.status !== 404)
    throw new StorageCheckError(`${description} (HTTP ${response.status}).`);
}

async function checkContents(response: Response, description: string) {
  if (response.status !== 200 || !Buffer.from(await response.arrayBuffer()).equals(PNG))
    throw new StorageCheckError(`${description} (HTTP ${response.status}).`);
}

export async function checkPrivateStorage(storage: PrivateProofStoragePort, request = fetch) {
  const prefix = `diagnostics/${crypto.randomUUID()}`;
  const target = `${prefix}-probe.png`;
  const control = `${prefix}-control.png`;
  const pending = new Set<string>();
  const read = (url: string | URL) =>
    request(url, { signal: AbortSignal.timeout(10_000), cache: 'no-store', redirect: 'error' });
  const sign = async (storageKey: string) =>
    required(await storage.getTemporaryAdminViewUrl({ storageKey, expiresInSeconds: 60 }))
      .presignedUrl;
  try {
    for (const storageKey of [control, target]) {
      pending.add(storageKey);
      required(
        await storage.uploadPrivateProof({ storageKey, bytes: PNG, contentType: 'image/png' }),
      );
    }
    // The control signature expires no later than the probe signature.
    const controlUrl = await sign(control);
    const targetUrl = await sign(target);
    await checkContents(await read(targetUrl), 'Lecture signée du fichier de test impossible');
    const publicUrl = new URL(targetUrl);
    publicUrl.search = '';
    checkUnavailable(await read(publicUrl), 'Refus de lecture publique non confirmé');
    required(await storage.deleteProofImmediately(target));
    checkUnavailable(await read(targetUrl), 'Retrait de la version courante non confirmé');
    await checkContents(
      await read(controlUrl),
      'Lecture du fichier témoin impossible après le retrait',
    );
    pending.delete(target);
  } finally {
    const cleanup = await Promise.allSettled(
      [...pending].map(async (key) => required(await storage.deleteProofImmediately(key))),
    );
    if (cleanup.some((result) => result.status === 'rejected'))
      throw new StorageCheckError('Nettoyage des fichiers de diagnostic incomplet.');
  }
}
