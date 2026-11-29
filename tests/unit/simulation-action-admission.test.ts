import { beforeEach, expect, it, vi } from 'vitest';
import { ok } from '../../src/lib/result';
const probes = vi.hoisted(() => ({ access: vi.fn(), simulation: vi.fn(), create: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('../../src/composition/portal-mutation', () => ({ portalMutationError: probes.access }));
vi.mock('../../src/composition/simulation', () => ({ simulation: probes.simulation }));
import { createSimulationBookingAction } from '../../src/app/actions/simulation.actions';
beforeEach(() => {
  vi.clearAllMocks();
  probes.access.mockResolvedValue(null);
  probes.simulation.mockResolvedValue(ok({ createBooking: { execute: probes.create } }));
  probes.create.mockResolvedValue(ok({ bookingId: 'local-test-booking' }));
});
it('applies the organizer mutation quota before any simulation or reservation work', async () => {
  probes.access.mockResolvedValue(new Response(null, { status: 429 }));
  const id = crypto.randomUUID();
  const result = await createSimulationBookingAction(id, { organizationId: id });
  expect(result.success).toBe(false);
  expect(probes.simulation).not.toHaveBeenCalled();
  expect(probes.create).not.toHaveBeenCalled();
});
it('preserves an admitted organizer simulation and its existing tenant check', async () => {
  const id = crypto.randomUUID();
  const input = { organizationId: id };
  expect((await createSimulationBookingAction(id, input)).success).toBe(true);
  expect(probes.create).toHaveBeenCalledWith(input);
  probes.create.mockClear();
  expect(
    (await createSimulationBookingAction(id, { organizationId: crypto.randomUUID() })).success,
  ).toBe(false);
  expect(probes.create).not.toHaveBeenCalled();
});
