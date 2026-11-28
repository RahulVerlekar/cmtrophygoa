import test from 'node:test';
import assert from 'node:assert/strict';
import { isRegistrationOpen, registrationClosesAt } from '../public/registration-deadline.js';

test('registration cutoff is 3:00 AM IST on Nov 29, 2026 and closes at the exact instant', () => {
  assert.equal(new Date(registrationClosesAt).toISOString(), '2026-11-28T21:30:00.000Z');
  assert.equal(isRegistrationOpen(registrationClosesAt - 1), true);
  assert.equal(isRegistrationOpen(registrationClosesAt), false);
  assert.equal(isRegistrationOpen(registrationClosesAt + 1), false);
});
