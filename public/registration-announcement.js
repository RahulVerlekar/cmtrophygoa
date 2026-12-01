import { watchAvailability } from './registration-deadline.js';

const announcement = document.querySelector('.registration-announcement');
watchAvailability(null, (status) => {
  announcement.textContent = !status ? 'Registration availability is temporarily unavailable.'
    : status.open ? 'State level registrations are now open' : 'State level registrations are closed';
});
