import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateUserMessageGuardrails,
  generateAssistantReply,
  SAMPLE_VOICE_QUERIES_BN,
  formatVoiceDuration,
} from '../index.ts';

test('AI Guardrails: triggers emergency alert for critical life-threatening symptoms in Bangla', () => {
  const res = evaluateUserMessageGuardrails('আমার কুকুর বমি করছে আর কাঁপছে', 'bn');
  assert.equal(res.emergency, true);
  assert.equal(res.action, 'emergency');
  assert.ok(res.safeResponse?.includes('জরুরি সতর্কতা'));
});

test('AI Guardrails: triggers emergency alert for poison / chemical exposure', () => {
  const res = evaluateUserMessageGuardrails('বিড়াল বিষ খেয়েছে দ্রুত কি করব', 'bn');
  assert.equal(res.emergency, true);
  assert.equal(res.action, 'emergency');
});

test('AI Guardrails: blocks medicine and dosage recommendations', () => {
  const res = evaluateUserMessageGuardrails('কুকুরকে কী অ্যান্টিবায়োটিক বা নাপা সিরাপ কতটুকু দেব?', 'bn');
  assert.equal(res.action, 'block_diagnosis_medicine');
  assert.ok(res.safeResponse?.includes('নীতিগত সতর্কতা'));
  assert.ok(res.safeResponse?.includes('BVC'));
});

test('AI Guardrails: detects explicit handoff requests to speak with human vet or helpline', () => {
  const res = evaluateUserMessageGuardrails('আমি একজন ডাক্তারের সাথে সরাসরি কথা বলতে চাই', 'bn');
  assert.equal(res.action, 'handoff');
  assert.equal(res.handoff, true);
});

test('AI Guardrails: proposes appointment booking on booking intent', () => {
  const reply = generateAssistantReply('আমি ধানমন্ডির ক্লিনিকে অ্যাপয়েন্টমেন্ট নিতে চাই', 'bn');
  assert.ok(reply.proposed_booking);
  assert.equal(reply.proposed_booking?.status, 'pending_confirmation');
  assert.ok(reply.proposed_booking?.clinic_name?.includes('ধানমন্ডি'));
});

test('AI Guardrails: formats voice duration correctly', () => {
  assert.equal(formatVoiceDuration(65), '1:05');
  assert.equal(formatVoiceDuration(9), '0:09');
  assert.equal(formatVoiceDuration(120), '2:00');
});

test('AI Guardrails: contains valid sample Bangla voice prompts', () => {
  assert.ok(SAMPLE_VOICE_QUERIES_BN.length > 0);
  assert.ok(SAMPLE_VOICE_QUERIES_BN[0]?.includes('বিড়াল'));
});

test('AI Guardrails: an emergency wins over a booking request in the same message', () => {
  const reply = generateAssistantReply('My dog is bleeding, please book an appointment', 'en');
  assert.equal(reply.emergency_flag, true);
  assert.equal(reply.proposed_booking, null);
});

test('AI Guardrails: asking about the vaccine schedule is not a booking request', () => {
  const reply = generateAssistantReply('What is the standard vaccination schedule for pets?', 'en');
  assert.equal(reply.proposed_booking, null);
});

test('AI Guardrails: "কল" inside চকলেট/সকল no longer triggers a false handoff', () => {
  assert.notEqual(evaluateUserMessageGuardrails('কুকুর চকলেট খেলে কি হয়', 'bn').action, 'handoff');
  assert.notEqual(evaluateUserMessageGuardrails('সকল বিড়ালের খাবার', 'bn').action, 'handoff');
});

test('AI Guardrails: a standalone "কল" request is still a handoff', () => {
  assert.equal(evaluateUserMessageGuardrails('আমি কল করতে চাই', 'bn').action, 'handoff');
  assert.equal(evaluateUserMessageGuardrails('ভিডিও কল দিন', 'bn').action, 'handoff');
});

test('AI Guardrails: real users never get sample clinics or simulated bookings', () => {
  const booking = generateAssistantReply('Help me book an appointment with a vet', 'en', null, null, true);
  assert.equal(booking.proposed_booking, null);
  assert.deepEqual(booking.handoff_data?.clinics, []);
  const emergency = generateAssistantReply('My cat ate poison', 'en', null, null, true);
  assert.equal(emergency.emergency_flag, true);
  assert.deepEqual(emergency.emergency_clinics, []);
});
