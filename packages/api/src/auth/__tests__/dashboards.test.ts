import test from 'node:test';
import assert from 'node:assert/strict';
import { canOpenDashboard, canUseAssistant, getDashboardAccess, pickDashboard } from '../dashboards.ts';

const role = (name: string, status = 'verified') => ({ role: name, status });

test('dashboards: only a pet owner can open the consumer dashboard', () => {
  assert.deepEqual(getDashboardAccess([], []).allowed, []);
  assert.deepEqual(getDashboardAccess([role('vet')], []).allowed, ['doctor']);
  assert.deepEqual(getDashboardAccess([role('admin')], []).allowed, ['admin']);
  assert.deepEqual(getDashboardAccess([role('owner'), role('vet')], []).allowed, ['doctor', 'consumer']);
  assert.deepEqual(getDashboardAccess([role('owner')], []).allowed, ['consumer']);
});

test('dashboards: each verified role opens its own dashboard first', () => {
  for (const [name, expected] of [
    ['rescuer', 'rescuer'],
    ['vet', 'doctor'],
    ['shelter', 'shelter'],
    ['admin', 'admin'],
    ['superadmin', 'superadmin'],
  ] as const) {
    assert.equal(pickDashboard(getDashboardAccess([role(name)], []), null), expected);
  }
});

test('dashboards: the business type decides where a provider goes', () => {
  const open = (types: string[]) =>
    pickDashboard(getDashboardAccess([role('provider')], types), null);
  for (const type of ['vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet']) {
    assert.equal(open([type]), 'doctor');
  }
  assert.equal(open(['pet_shop']), 'vendor');
  assert.equal(open(['groomer']), 'provider');
  assert.equal(open([]), 'provider');
  assert.deepEqual(
    getDashboardAccess([role('provider')], ['pet_shop', 'vet_clinic', 'vet_clinic']).allowed,
    ['doctor', 'vendor']
  );
});

test('dashboards: only verified roles give access', () => {
  const access = getDashboardAccess(
    [role('admin', 'pending'), role('vet', 'rejected'), role('rescuer', 'suspended')],
    []
  );
  assert.deepEqual(access.allowed, []);
  assert.deepEqual(access.pending, ['admin']);
  assert.deepEqual(access.rejected, ['doctor', 'rescuer']);
  assert.equal(canOpenDashboard(access, 'admin'), false);
});

test('dashboards: a pending second request does not hide access already given', () => {
  const access = getDashboardAccess([role('vet'), role('provider', 'pending')], ['vet_clinic']);
  assert.deepEqual(access.allowed, ['doctor']);
  assert.deepEqual(access.pending, []);
});

test('dashboards: a superadmin may open admin, but an admin may not open superadmin', () => {
  assert.equal(canOpenDashboard(getDashboardAccess([role('superadmin')], []), 'admin'), true);
  assert.equal(canOpenDashboard(getDashboardAccess([role('admin')], []), 'superadmin'), false);
});

test('dashboards: the last choice is used only while it is still allowed', () => {
  const access = getDashboardAccess([role('vet'), role('rescuer')], []);
  assert.equal(pickDashboard(access, 'rescuer'), 'rescuer');
  assert.equal(pickDashboard(access, 'admin'), 'doctor');
  assert.equal(pickDashboard(access, 'nonsense'), 'doctor');
});

test('only doctors and pet shop owners have no AI assistant', () => {
  const canUse = (roles: Parameters<typeof getDashboardAccess>[0], types: string[] = []) =>
    canUseAssistant(getDashboardAccess(roles, types));
  assert.equal(canUse([]), true);
  assert.equal(canUse([role('rescuer')]), true);
  assert.equal(canUse([role('vet', 'pending')]), true);
  assert.equal(canUse([role('vet')]), false);
  for (const type of ['vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet'])
    assert.equal(canUse([role('provider')], [type]), false, type);
  assert.equal(canUse([role('provider')], ['groomer']), true);
  assert.equal(canUse([role('provider', 'pending')], ['pet_shop']), true);
  assert.equal(canUse([role('provider')], ['pet_shop']), false);
  assert.equal(canUse([role('vet'), role('admin')]), true);
  assert.equal(canUse([role('provider'), role('admin')], ['pet_shop']), true);
});
