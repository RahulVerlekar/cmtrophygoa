export async function fetchAvailability(event) {
  const query = event ? `?event=${encodeURIComponent(event)}` : '';
  const response = await fetch(`/api/event-status${query}`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Registration availability is unavailable.');
  const status = await response.json();
  const deadline = event ? status.closesAt : status.nextChangeAt;
  if (typeof status.open !== 'boolean' || !Number.isFinite(Date.parse(status.serverTime)) ||
      (deadline !== null && (typeof deadline !== 'string' || !Number.isFinite(Date.parse(deadline))))) {
    throw new Error('Registration availability is invalid.');
  }
  return status;
}

export function watchAvailability(event, onUpdate) {
  let active = true;
  let timer;
  async function refresh() {
    let delay = 60000;
    try {
      const status = await fetchAvailability(event);
      if (!active) return;
      onUpdate(status);
      const deadline = event ? status.closesAt : status.nextChangeAt;
      if (status.open && deadline) {
        delay = Math.min(delay, Math.max(1000, Date.parse(deadline) - Date.parse(status.serverTime)));
      }
    } catch (error) {
      if (!active) return;
      console.error('Registration availability could not be checked.', error);
      onUpdate(null);
    }
    timer = setTimeout(refresh, delay);
  }
  refresh();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}

export function describeAvailability(status) {
  if (!status) return 'Registration availability is temporarily unavailable.';
  if (!status.open) return 'Registration for this event is closed.';
  if (!status.closesAt) return 'Registration is open; no deadline is currently set.';
  const deadline = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'long', timeStyle: 'short'
  }).format(new Date(status.closesAt));
  return `Registration closes on ${deadline} IST.`;
}
