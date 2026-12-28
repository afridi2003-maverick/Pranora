import { DISTRICTS, DIVISIONS } from '../map/areas.ts';

const DHAKA_DISTRICT = 'Dhaka';

/** The database accepts only these two fees. */
const FEES = { dhaka: 60, outside: 120 } as const;
export type DeliveryArea = keyof typeof FEES;

/** The price follows the district, so nobody can pick an area that does not match the address. */
export function deliveryArea(districtId: number): DeliveryArea {
  return DISTRICTS.find((d) => d.id === districtId)?.nameEn === DHAKA_DISTRICT ? 'dhaka' : 'outside';
}

export function deliveryFee(districtId: number): number {
  return FEES[deliveryArea(districtId)];
}

/** One line for the shop: home, district, division. The same on web and mobile. */
export function deliveryAddress(home: string, districtId: number): string {
  const district = DISTRICTS.find((d) => d.id === districtId);
  const division = DIVISIONS.find((d) => d.id === district?.divisionId);
  if (!district || !division) throw new Error('Unknown district');
  const area = deliveryArea(districtId) === 'dhaka' ? 'Inside Dhaka' : 'Outside Dhaka';
  return `${home.trim()}, District: ${district.nameEn}, Division: ${division.nameEn} (${area})`;
}
