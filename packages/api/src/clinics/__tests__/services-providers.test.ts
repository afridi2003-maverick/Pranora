import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getServiceBySlug,
  resolveServiceSlug,
  getProvidersByServiceSlug,
} from '../services-providers.ts';

test('SVC-2: retrieves service catalog metadata by service slug', () => {
  const consultation = getServiceBySlug('clinic_visit');
  assert.ok(consultation);
  assert.ok(consultation.nameEn.includes('Clinic Consultation'));
  assert.equal(consultation.priceRangeBn, '৳৫০ – ৳৮০০');
});

test('SVC-2: normalizes category slug to corresponding service slug', () => {
  assert.equal(resolveServiceSlug('vet'), 'clinic_visit');
  assert.equal(resolveServiceSlug('vaccination'), 'vaccine_clinic');
  assert.equal(resolveServiceSlug('emergency'), 'emergency_care');
  assert.equal(resolveServiceSlug('home_visit'), 'home_vet_visit');
});

test('SVC-2: retrieves distance-sorted providers offering clinic_visit', () => {
  const providers = getProvidersByServiceSlug('clinic_visit', {
    lat: 23.7465,
    lng: 90.3752, // Dhanmondi
  });

  assert.ok(providers.length > 0);
  assert.ok(providers[0]!.clinicNameEn.includes('Care Pet Clinic'));
  assert.ok(providers[0]!.distanceM < 1000);
  assert.ok(providers[0]!.price > 0);
});

test('SVC-2: filters providers offering vaccination by government ownership', () => {
  const govtProviders = getProvidersByServiceSlug('vaccine_clinic', {
    govt: 'govt',
  });

  assert.ok(govtProviders.length > 0);
  assert.equal(govtProviders.every((p) => p.isGovernment), true);
  const cvh = govtProviders.find((p) => p.clinicNameEn.includes('Central Veterinary Hospital'));
  assert.ok(cvh);
});

test('SVC-2: filters providers by maximum consultation/service price', () => {
  const affordableProviders = getProvidersByServiceSlug('clinic_visit', {
    maxPrice: 200,
  });

  assert.ok(affordableProviders.length > 0);
  assert.equal(affordableProviders.every((p) => p.price <= 200), true);
});

test('SVC-2: filters home visit providers', () => {
  const homeVisitProviders = getProvidersByServiceSlug('home_vet_visit');
  assert.ok(homeVisitProviders.length > 0);
  assert.equal(homeVisitProviders.every((p) => p.offersHomeVisit), true);
});
