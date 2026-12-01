import { watchAvailability, describeAvailability } from '../registration-deadline.js';
import { registrationEvents } from '../register/events.js';

const events = {
  marathon: { title: 'Marathon', pages: [] },
  cricket: { title: 'Cricket', pages: [2, 3] },
  football: { title: 'Football', pages: [4, 5, 6, 7] },
  volleyball: { title: 'Volleyball', pages: [8, 9] },
  carrom: { title: 'Carrom', pages: [10, 11] },
  badminton: { title: 'Badminton', pages: [12, 13] },
  'ghumat-aarti': { title: 'Ghumat Aarti', pages: [14, 15, 16, 17] },
  'group-dance': { title: 'Group Dance', pages: [18, 19] },
  fugdi: { title: 'Fugdi', pages: [20] },
  'street-play': { title: 'Street Play', pages: [21], notice: 'These reference rules apply to both levels. For Group, participants must belong to the same constituency and do not need a college ID; the college-only requirements on the sheet apply only to Intercollege. The current registration deadline below replaces the date on the sheet.' },
  'solo-singing': { title: 'Solo Singing', pages: [22, 23] },
  painting: { title: 'Painting', pages: [24, 25] },
  rangoli: { title: 'Rangoli', pages: [26, 27] },
  'cricket-women': { title: 'Cricket (Women)', pages: [2, 3], notice: 'These reference rules apply to the women’s event, despite the men’s heading on the original sheet. The current registration deadline below replaces the date on the sheet.' },
  'volleyball-women': { title: 'Volleyball (Women)', pages: [8, 9], notice: 'These reference rules apply to the women’s event, despite the men’s heading on the original sheets. The current registration deadline below replaces the date on the sheets.' },
  yogasana: { title: 'Yogasana', pages: [] },
  'short-film': { title: 'Short Film', pages: [], notice: 'Rules coming soon.' },
  'reel-making': { title: 'Reel Making contest', pages: [], notice: 'Additional rules are coming soon.' }
};

const params = new URLSearchParams(window.location.search);
const requestedEvent = params.get('event');
const eventName = requestedEvent === 'street-play-state' ? 'street-play' : requestedEvent;
const event = Object.hasOwn(events, eventName) ? events[eventName] : null;
const message = document.querySelector('#rules-message');
const homeLink = document.querySelector('#home-link');
const register = document.querySelector('#register');

if (params.get('allow_register') === 'true') {
  homeLink.href = '/?allow_register=true';
}

if (!event) {
  message.textContent = 'This event could not be found. Please return to the homepage and choose an event.';
} else {
  const heading = eventName === 'marathon' ? 'Marathon information' : `${event.title} rules`;
  document.title = `${heading} | CM Trophy`;
  document.querySelector('#event-title').textContent = heading;
  if (event.notice) message.textContent = event.notice;

  const isRegistrationEvent = registrationEvents.includes(eventName);
  const showRegister = params.get('allow_register') === 'true';
  if (isRegistrationEvent || showRegister) {
    const registrationStatus = document.querySelector('#registration-status');
    registrationStatus.textContent = 'Checking registration availability...';
    watchAvailability(isRegistrationEvent ? eventName : null, (status) => {
      if (isRegistrationEvent) registrationStatus.textContent = describeAvailability(status);
      else registrationStatus.textContent = !status ? 'Registration availability is temporarily unavailable.'
        : status.open ? '' : 'State level registrations are closed.';
      register.hidden = !showRegister || !status?.open;
    });
  }

  if (eventName === 'marathon') {
    document.querySelector('#marathon-information').hidden = false;
  } else if (eventName === 'yogasana') {
    document.querySelector('#yogasana-information').hidden = false;
  } else if (eventName === 'reel-making') {
    document.querySelector('#reel-making-information').hidden = false;
  } else {
    const pages = document.querySelector('#rule-pages');
    event.pages.forEach((pageNumber, index) => {
      const link = document.createElement('a');
      link.href = `/rules/pages/page-${pageNumber}.jpg`;
      link.className = 'rule-page';
      link.setAttribute('aria-label', `Open ${event.title} rules sheet ${index + 1} of ${event.pages.length} at full size`);
      const image = document.createElement('img');
      image.src = link.href;
      image.alt = `${event.title} rules sheet ${index + 1} of ${event.pages.length} (original document page ${pageNumber})`;
      image.loading = 'lazy';
      link.append(image);
      pages.append(link);
    });
  }
}
