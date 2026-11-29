// @ts-check
import { test, expect } from '../fixtures';

test('seeded booking is retrievable by ref with the seeded details', async ({ booking, event, account, api }) => {
  const stored = await api.getBookingByRef(booking.bookingRef);
  expect(stored).toMatchObject({
    id: booking.id,
    eventId: event.id,
    customerEmail: account.email,
    quantity: 2,
    status: 'confirmed',
  });
});
