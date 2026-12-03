import { EnvironmentSchema } from '../src/config/env';
import { providers } from '../src/composition/providers';
import { checkPrivateStorage, StorageCheckError } from './private-storage-check';

async function main(): Promise<void> {
  const env = EnvironmentSchema.parse(process.env);
  if (env.APP_ENVIRONMENT !== 'staging' || env.PAYMENTS_ENABLED !== 'false')
    throw Error('Staging configuration required');
  await checkPrivateStorage(providers(env).storage);
  console.info(
    'Écriture, lecture signée, refus public et retrait de la version courante vérifiés.',
  );
}

void main().catch((error: unknown) => {
  if (error instanceof StorageCheckError) console.error(error.message);
  console.error(
    'Contrôle du stockage échoué. Vérifier la configuration et le préfixe diagnostics/ pour un éventuel nettoyage. Aucun secret affiché.',
  );
  process.exitCode = 1;
});
