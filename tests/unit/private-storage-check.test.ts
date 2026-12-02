import { describe, expect, it } from 'vitest';
import { checkPrivateStorage } from '../../scripts/private-storage-check';
import type { PrivateProofStoragePort } from '../../src/core/ports/bank.port';
import { ok } from '../../src/lib/result';

function fixture(anonymous: number, removed: number, control = 200) {
  const objects = new Map<string, Uint8Array>();
  const deletions: string[] = [];
  const storage: PrivateProofStoragePort = {
    async uploadPrivateProof({ storageKey, bytes }) {
      objects.set(storageKey, bytes);
      return ok({ storageKey });
    },
    async getTemporaryAdminViewUrl({ storageKey }) {
      return ok({ presignedUrl: `https://files.invalid/${storageKey}?signed` });
    },
    async deleteProofImmediately(storageKey) {
      deletions.push(storageKey);
      objects.delete(storageKey);
      return ok({ deleted: true });
    },
  };
  const request: typeof fetch = async (input, options) => {
    expect(options).toMatchObject({ cache: 'no-store', redirect: 'error' });
    const url = new URL(String(input));
    const key = url.pathname.slice(1);
    if (!url.search) return new Response(null, { status: anonymous });
    const bytes = objects.get(key);
    if (!bytes) return new Response(null, { status: removed });
    const status = key.endsWith('-control.png') ? control : 200;
    return new Response(new Uint8Array(bytes), { status });
  };
  return { storage, request, objects, deletions };
}

describe('nettoyage du diagnostic de stockage privé', () => {
  it('nettoie les deux clés même si le stockage perd la réponse de la seconde écriture', async () => {
    const probe = fixture(403, 404);
    const upload = probe.storage.uploadPrivateProof;
    probe.storage.uploadPrivateProof = async (input) => {
      const written = await upload(input);
      if (input.storageKey.endsWith('-probe.png')) throw Error('Interruption du transport');
      return written;
    };
    await expect(checkPrivateStorage(probe.storage, probe.request)).rejects.toThrow('Interruption');
    expect(new Set(probe.deletions).size).toBe(2);
    expect(probe.objects.size).toBe(0);
  });

  it('signale un nettoyage incomplet et tente de supprimer chaque objet', async () => {
    const probe = fixture(503, 404);
    const remove = probe.storage.deleteProofImmediately;
    probe.storage.deleteProofImmediately = async (key) => {
      if (key.endsWith('-control.png')) throw Error('Interruption du transport');
      return remove(key);
    };
    await expect(checkPrivateStorage(probe.storage, probe.request)).rejects.toThrow('Nettoyage');
    expect([...probe.objects.keys()]).toHaveLength(1);
    expect([...probe.objects.keys()][0]).toMatch(/-control\.png$/);
  });
});

describe('lectures du diagnostic de stockage privé', () => {
  it.each([403, 404])(
    'vérifie la version courante même si le bucket renvoie %d',
    async (status) => {
      const probe = fixture(403, status);
      await expect(checkPrivateStorage(probe.storage, probe.request)).resolves.toBeUndefined();
      expect(probe.deletions).toHaveLength(2);
      expect(probe.objects.size).toBe(0);
    },
  );

  it.each([
    [200, 404, 200, /lecture publique/i],
    [503, 404, 200, /lecture publique/i],
    [403, 200, 200, /version courante/i],
    [404, 503, 200, /version courante/i],
    [403, 403, 403, /témoin/i],
  ] as const)(
    'refuse le résultat incertain et nettoie les deux objets (%s, %s, %s)',
    async (anonymous, removed, control, cause) => {
      const probe = fixture(anonymous, removed, control);
      await expect(checkPrivateStorage(probe.storage, probe.request)).rejects.toThrow(cause);
      expect(new Set(probe.deletions).size).toBe(2);
      expect(probe.objects.size).toBe(0);
    },
  );
});
