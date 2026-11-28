export const registrationClosesAt = Date.parse('2026-11-29T03:00:00+05:30');

export function isRegistrationOpen(now = Date.now()) {
  return now < registrationClosesAt;
}

export function scheduleRegistrationClosure(onClose) {
  return setTimeout(onClose, Math.max(0, registrationClosesAt - Date.now()));
}
