import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPhoneForDial,
  buildTelUrl,
  buildDirectionsUrl,
  buildBookingUrl,
  parseBookingUrl,
} from '../actions.ts';

test('MAP-6: formats phone numbers correctly for dialing', () => {
  assert.equal(formatPhoneForDial('+880 1712-345678'), '+8801712345678');
  assert.equal(formatPhoneForDial('(02) 223382103'), '02223382103');
  assert.equal(buildTelUrl('+880 1712-345678'), 'tel:+8801712345678');
});

test('MAP-6: builds Google Maps directions URL', () => {
  const url = buildDirectionsUrl(23.7465, 90.3752);
  assert.equal(url, 'https://www.google.com/maps/dir/?api=1&destination=23.7465,90.3752');
});

test('MAP-6: builds standard booking URL conforming to schema.md §5.4.5', () => {
  const url = buildBookingUrl({
    locationId: '30000000-0000-0000-0000-000000000002',
    vetId: '40000000-0000-0000-0000-000000000001',
    serviceId: '1',
    bookingType: 'slot',
    date: '2026-11-25',
  });

  assert.equal(
    url,
    '/book?locationId=30000000-0000-0000-0000-000000000002&vetId=40000000-0000-0000-0000-000000000001&serviceId=1&bookingType=slot&date=2026-11-25'
  );
});

test('MAP-6: parses booking URL params correctly for APT-1 integration', () => {
  const url =
    '/book?locationId=30000000-0000-0000-0000-000000000002&vetId=40000000-0000-0000-0000-000000000001&serviceId=1&bookingType=serial&date=2026-11-25';

  const parsed = parseBookingUrl(url);
  assert.deepEqual(parsed, {
    locationId: '30000000-0000-0000-0000-000000000002',
    vetId: '40000000-0000-0000-0000-000000000001',
    serviceId: '1',
    bookingType: 'serial',
    date: '2026-11-25',
  });
});
