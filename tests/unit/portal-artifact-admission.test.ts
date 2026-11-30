import { beforeEach, expect, it, vi } from 'vitest';
import { ok } from '../../src/lib/result';
const probes = vi.hoisted(() => ({ access: vi.fn(), portal: vi.fn(), render: vi.fn() }));
vi.mock('../../src/composition/portal-artifact', () => ({ portalArtifactError: probes.access }));
vi.mock('../../src/composition/portal', () => ({ portal: probes.portal }));
import { GET as accounting } from '../../src/app/api/portal/accounting/route';
import { GET as exportJournal } from '../../src/app/api/plateforme/export/route';
import { GET as documents } from '../../src/app/api/plateforme/documents/route';
import { GET as qr } from '../../src/app/api/portal/qr/route';
const downloads = [
  { name: 'accounting CSV', handler: accounting, query: '?format=csv', value: 'csv' },
  {
    name: 'accounting XLSX',
    handler: accounting,
    query: '?format=xlsx',
    value: new Uint8Array([1]),
  },
  { name: 'journal CSV', handler: exportJournal, query: '?format=csv', value: new Uint8Array([1]) },
  {
    name: 'journal XLSX',
    handler: exportJournal,
    query: '?format=xlsx',
    value: new Uint8Array([1]),
  },
  {
    name: 'internal invoice',
    handler: documents,
    query: '?id=local',
    value: { bytes: new Uint8Array([1]), filename: 'test.pdf' },
  },
  {
    name: 'Stripe invoice',
    handler: documents,
    query: '?entry=local',
    value: 'https://stripe.com/invoice',
  },
  { name: 'QR PNG', handler: qr, query: '?format=png', value: new Uint8Array([1]) },
  { name: 'QR PDF', handler: qr, query: '?format=pdf', value: new Uint8Array([1]) },
];
beforeEach(() => {
  vi.clearAllMocks();
  probes.access.mockResolvedValue(null);
  probes.portal.mockReturnValue(
    ok({
      financial: { export: probes.render, workbook: probes.render },
      reporting: { export: probes.render },
      billing: { original: probes.render, download: probes.render },
      share: { qrCode: probes.render },
    }),
  );
});
it.each(downloads)(
  'stops $name before generation or provider access when admission is denied',
  async ({ handler, query, value }) => {
    probes.render.mockResolvedValue(ok(value));
    for (const status of [401, 429, 503]) {
      probes.access.mockResolvedValue(new Response(null, { status }));
      const response = await handler(new Request(`https://booking.example/download${query}`));
      expect(response.status).toBe(status);
      expect(probes.portal).not.toHaveBeenCalled();
      expect(probes.render).not.toHaveBeenCalled();
    }
  },
);
it.each(downloads)('preserves the admitted $name response', async ({ handler, query, value }) => {
  probes.render.mockResolvedValue(ok(value));
  const response = await handler(new Request(`https://booking.example/download${query}`));
  expect(response.status).toBe(query.includes('entry=') ? 303 : 200);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(probes.render).toHaveBeenCalledOnce();
});
