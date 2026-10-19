'use strict';

jest.mock('../src/db/pool', () => ({ query: jest.fn() }));

const { refreshSlotStatus } = require('../src/services/slotService');

describe('closed-slot status preservation', () => {
  test('does not reopen an administratively closed slot during occupancy refresh', async () => {
    const client = {
      query: jest.fn().mockResolvedValueOnce({
        rows: [{ booked_count: 0, capacity: 20, status: 'closed' }],
      }),
    };

    await refreshSlotStatus(client, 77);

    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.query).toHaveBeenCalledWith(
      'SELECT booked_count, capacity, status FROM slots WHERE id = $1',
      [77],
    );
  });

  test('recalculates status for slots that are not explicitly closed', async () => {
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({ rows: [{ booked_count: 8, capacity: 10, status: 'almost_full' }] })
        .mockResolvedValueOnce({ rows: [] }),
    };

    await refreshSlotStatus(client, 78);

    expect(client.query).toHaveBeenNthCalledWith(
      2,
      'UPDATE slots SET status = $1 WHERE id = $2',
      ['almost_full', 78],
    );
  });
});
