import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDivisions,
  getDistrictsByDivision,
  getUpazilasByDistrict,
  getUpazilaById,
  searchAreas,
} from '../areas.ts';

test('MAP-4: returns all 8 divisions of Bangladesh', () => {
  const divisions = getDivisions();
  assert.equal(divisions.length, 8);
  const namesEn = divisions.map((d) => d.nameEn);
  assert.ok(namesEn.includes('Dhaka'));
  assert.ok(namesEn.includes('Chattogram'));
  assert.ok(namesEn.includes('Sylhet'));
  assert.ok(namesEn.includes('Rajshahi'));
});

test('MAP-4: filters districts by division ID', () => {
  const dhakaDistricts = getDistrictsByDivision(3);
  assert.ok(dhakaDistricts.length > 0);
  const districtNames = dhakaDistricts.map((d) => d.nameEn);
  assert.ok(districtNames.includes('Dhaka'));
  assert.ok(districtNames.includes('Gazipur'));

  const barishalDistricts = getDistrictsByDivision(1);
  assert.ok(barishalDistricts.map((d) => d.nameEn).includes('Barishal'));
});

test('MAP-4: filters upazilas by district ID', () => {
  const dhakaUpazilas = getUpazilasByDistrict(18);
  assert.ok(dhakaUpazilas.length > 0);
  const upazilaNames = dhakaUpazilas.map((u) => u.nameEn);
  assert.ok(upazilaNames.includes('Dhanmondi'));
  assert.ok(upazilaNames.includes('Gulshan'));
  assert.ok(upazilaNames.includes('Uttara'));
  assert.ok(upazilaNames.includes('Mirpur'));
});

test('MAP-4: retrieves an upazila by its unique ID', () => {
  const dhanmondi = getUpazilaById(1801);
  assert.ok(dhanmondi);
  assert.equal(dhanmondi.nameEn, 'Dhanmondi');
  assert.equal(dhanmondi.nameBn, 'ধানমন্ডি');
  assert.ok(Math.abs(dhanmondi.lat - 23.7465) < 0.01);
  assert.ok(Math.abs(dhanmondi.lng - 90.3752) < 0.01);
});

test('MAP-4: searches areas by English keyword', () => {
  const results = searchAreas('dhanmondi');
  assert.ok(results.length > 0);
  assert.equal(results[0]!.nameEn, 'Dhanmondi');
  assert.equal(results[0]!.type, 'upazila');
  assert.ok(results[0]!.lat !== undefined);
  assert.ok(results[0]!.lng !== undefined);
});

test('MAP-4: searches areas by Bangla keyword', () => {
  const results = searchAreas('মিরপুর');
  assert.ok(results.length > 0);
  const mirpur = results.find((r) => r.nameBn.includes('মিরপুর'));
  assert.ok(mirpur);
  assert.equal(mirpur.type, 'upazila');
});

test('MAP-4: searches areas by district name', () => {
  const results = searchAreas('Sylhet');
  assert.ok(results.length > 0);
  const sylhet = results.find((r) => r.nameEn === 'Sylhet');
  assert.ok(sylhet);
  assert.equal(sylhet.type, 'district');
});

test('MAP-4: returns empty array for empty search queries', () => {
  assert.deepEqual(searchAreas(''), []);
  assert.deepEqual(searchAreas('   '), []);
});
