import { constituencies, events, registrationEvents, streetPlayLevels, requiresTeamName, genders, tshirtSizes } from './events.js';
import { fetchAvailability, watchAvailability, describeAvailability } from '../registration-deadline.js';
import { ageOnDate, validateEmail, validateRegistration } from './validation.js?v=registration-null-check';

const form = document.querySelector('#wizard');
const categorySelect = document.querySelector('#category');
const registrationConstituency = document.querySelector('#registration-constituency');
const eventSelect = document.querySelector('#event');
const eventOption = document.querySelector('#event-option');
const optionLabel = document.querySelector('#event-option-label');
const teamNameLabel = document.querySelector('#team-name-label');
const collegeNameLabel = document.querySelector('#college-name-label');
const productionNameLabel = document.querySelector('#production-name-label');
const socialHandleLabel = document.querySelector('#social-handle-label');
const primary = document.querySelector('#primary');
const roster = document.querySelector('#roster');
const error = document.querySelector('#error');
const consent = document.querySelector('#consent');
const verificationStatus = document.querySelector('#verification-status');
const retryVerification = document.querySelector('#retry-verification');
const submitButton = document.querySelector('#submit');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
let step = 1;
let configuredEvent = '';
let turnstileToken = '';
let turnstileWidget = null;
let turnstileScript;
let verificationAttempt = 0;
let availability = null;
let stopWatchingAvailability;
let submitting = false;

function updateAvailability(status) {
  availability = status;
  document.querySelector('#availability').textContent = describeAvailability(status);
  submitButton.disabled = submitting || !status?.open;
}

function reportVerification(outcome, code) {
  Promise.resolve().then(() => {
    const data = { outcome };
    if (outcome === 'failure') {
      const value = String(code);
      data.code = /^\d{6}$/.test(value) ? value : 'unknown';
    }
    if (outcome !== 'success') {
      const person = primary.querySelector('.participant');
      const name = person.querySelector('[name="fullName"]').value.trim();
      if (name) {
        data.name = name;
        data.phone = person.querySelector('[name="phone"]').value.trim();
      }
      const { width, height } = window.screen;
      const language = navigator.language;
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const connection = navigator.connection?.effectiveType;
      data.device = {
        screen: Number.isInteger(width) && width > 0 && width <= 99999 &&
          Number.isInteger(height) && height > 0 && height <= 99999 ? `${width}x${height}` : '',
        language: typeof language === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(language) ? language : '',
        timezone: typeof timezone === 'string' && /^[A-Za-z0-9_+/-]{1,64}$/.test(timezone) ? timezone : '',
        connection: ['slow-2g', '2g', '3g', '4g'].includes(connection) ? connection : ''
      };
    }
    return fetch('/api/verification-analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      keepalive: true
    });
  }).then((response) => {
    if (!response.ok) console.warn('Verification analytics could not be recorded.');
  }).catch(() => console.warn('Verification analytics could not be recorded.'));
}

function loadTurnstile() {
  if (!turnstileScript) {
    turnstileScript = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = false;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('Turnstile script could not be loaded.'));
      };
      document.head.append(script);
    }).catch((loadError) => {
      turnstileScript = null;
      throw loadError;
    });
  }
  return turnstileScript;
}

function clearVerification() {
  verificationAttempt++;
  turnstileToken = '';
  if (turnstileWidget !== null) window.turnstile.remove(turnstileWidget);
  turnstileWidget = null;
}

async function setupVerification() {
  clearVerification();
  const attempt = verificationAttempt;
  const reportedFailures = new Set();
  let reportedSuccess = false;
  verificationStatus.textContent = 'Loading security check...';
  retryVerification.hidden = true;
  try {
    const configResponse = await fetch('/api/turnstile-config', { cache: 'no-store' });
    if (!configResponse.ok) throw new Error('Verification configuration is unavailable.');
    const config = await configResponse.json();
    if (typeof config.siteKey !== 'string' || !config.siteKey) throw new Error('Verification configuration is invalid.');
    await loadTurnstile();
    await new Promise((resolve) => window.turnstile.ready(resolve));
    if (attempt !== verificationAttempt || step !== 5) return;
    verificationStatus.textContent = 'Complete the security check before submitting.';
    turnstileWidget = window.turnstile.render('#turnstile-widget', {
      sitekey: config.siteKey,
      action: 'registration',
      size: 'compact',
      callback: (token) => {
        if (attempt !== verificationAttempt) return;
        turnstileToken = token;
        verificationStatus.textContent = 'Security check complete.';
        retryVerification.hidden = true;
        if (!reportedSuccess) {
          reportedSuccess = true;
          reportVerification('success');
        }
      },
      'expired-callback': () => {
        if (attempt !== verificationAttempt) return;
        turnstileToken = '';
        verificationStatus.textContent = 'Security check expired. Please retry it.';
        retryVerification.hidden = false;
      },
      'error-callback': (code) => {
        if (attempt !== verificationAttempt) return;
        turnstileToken = '';
        verificationStatus.textContent = 'Security check failed. Please retry it.';
        retryVerification.hidden = false;
        const normalizedCode = /^\d{6}$/.test(String(code)) ? String(code) : 'unknown';
        if (!reportedFailures.has(normalizedCode)) {
          reportedFailures.add(normalizedCode);
          reportVerification('failure', normalizedCode);
        }
      }
    });
  } catch (setupError) {
    if (attempt !== verificationAttempt || step !== 5) return;
    console.error('Registration security check could not be loaded.');
    verificationStatus.textContent = 'Security check could not be loaded. Please retry.';
    retryVerification.hidden = false;
    reportVerification('setup_failure');
  }
}

function fillOptions(select, values, placeholder) {
  select.replaceChildren(new Option(placeholder, ''));
  values.forEach((value) => select.add(new Option(value.label || value, value.value || value)));
}

function updateIdentification(fieldset) {
  const age = ageOnDate(fieldset.querySelector('[name="dateOfBirth"]').value, today());
  const collegePlay = eventSelect.value === 'street-play' && eventOption.value === 'Intercollege';
  const groups = [
    ['.epic-field', age !== null && age >= 18],
    ['.aadhaar-field', !collegePlay && age !== null && age < 18],
    ['.parent-epic-field', age !== null && age < 18],
    ['.college-id-field', collegePlay]
  ];
  groups.forEach(([selector, visible]) => {
    const group = fieldset.querySelector(selector);
    group.hidden = !visible;
    group.querySelectorAll('input').forEach((input) => { input.required = visible; });
  });
}

function configureParticipant(fieldset) {
  const fields = [
    ['.gender-field', !events[eventSelect.value]?.gender],
    ['.constituency-field', false]
  ];
  fields.forEach(([selector, visible]) => {
    const group = fieldset.querySelector(selector);
    group.hidden = !visible;
    group.querySelector('select').required = visible;
  });
  updateIdentification(fieldset);
}

function makeParticipant(isPrimary) {
  const fieldset = document.querySelector('#participant-template').content.firstElementChild.cloneNode(true);
  fillOptions(fieldset.querySelector('[name="gender"]'), genders, 'Select gender');
  fillOptions(fieldset.querySelector('[name="constituency"]'), constituencies, 'Select constituency');
  fillOptions(fieldset.querySelector('[name="tshirtSize"]'), tshirtSizes, 'Select size');
  const birthDate = fieldset.querySelector('[name="dateOfBirth"]');
  birthDate.max = today();
  birthDate.addEventListener('change', () => updateIdentification(fieldset));
  fieldset.querySelector('.remove-member').hidden = isPrimary;
  fieldset.querySelector('.remove-member').addEventListener('click', () => {
    fieldset.remove();
    updateRoster();
  });
  configureParticipant(fieldset, isPrimary);
  return fieldset;
}

function updateRoster() {
  const event = events[eventSelect.value];
  if (!event) return;
  const members = [...roster.querySelectorAll('.participant')];
  members.forEach((member, index) => {
    member.querySelector('legend').textContent = `Participant ${index + 2}`;
    member.querySelector('.remove-member').disabled = members.length <= event.min - 1;
  });
  document.querySelector('#add-member').disabled = members.length >= event.max - 1;
  document.querySelector('#roster-description').textContent = eventSelect.value === 'rangoli'
    ? `One or two participants may register. Currently ${members.length + 1} participant(s).`
    : `Team size: ${event.min}–${event.max}, including the captain. Currently ${members.length + 1} participant(s).`;
}

function configureEvent() {
  const event = events[eventSelect.value];
  const isStreetPlay = eventSelect.value === 'street-play';
  if (configuredEvent !== eventSelect.value) {
    fillOptions(eventOption, isStreetPlay ? streetPlayLevels : [], 'Select a level');
  }
  optionLabel.hidden = !isStreetPlay;
  eventOption.required = isStreetPlay;
  teamNameLabel.hidden = !event || !requiresTeamName(event);
  teamNameLabel.querySelector('input').required = !!event && requiresTeamName(event);
  const intercollege = isStreetPlay && eventOption.value === 'Intercollege';
  collegeNameLabel.hidden = !intercollege;
  collegeNameLabel.querySelector('input').required = intercollege;
  document.querySelector('#constituency-label').textContent = intercollege ? 'College constituency' : 'Constituency';
  document.querySelector('#constituency-note').hidden = !event || event.max === 1 || intercollege;
  productionNameLabel.hidden = eventSelect.value !== 'short-film';
  productionNameLabel.querySelector('input').required = eventSelect.value === 'short-film';
  socialHandleLabel.hidden = eventSelect.value !== 'reel-making';
  socialHandleLabel.querySelector('input').required = eventSelect.value === 'reel-making';
  if (!event) {
    document.querySelector('#event-description').textContent = '';
    return;
  }
  document.querySelector('#event-description').textContent = event.max > 1
    ? `Team size: ${event.min}–${event.max}, including the captain.`
    : `This is an individual event.${event.rulesPending ? ' Rules coming soon.' : ''}`;
  document.querySelector('#roster-heading').textContent = 'Team roster';
  const primaryTitle = eventSelect.value === 'cricket-women' ? 'Team Leader / Captain' : 'Primary participant';
  document.querySelector('#primary-heading').textContent = primaryTitle;
  primary.querySelector('legend').textContent = primaryTitle;
  if (configuredEvent !== eventSelect.value) {
    configuredEvent = eventSelect.value;
    roster.replaceChildren();
    for (let i = 1; i < event.min; i++) roster.append(makeParticipant(false));
    updateRoster();
  }
  document.querySelectorAll('.participant').forEach(configureParticipant);
}

function collectPerson(fieldset) {
  const person = {};
  fieldset.querySelectorAll('[name]').forEach((input) => { person[input.name] = input.value; });
  if (!(eventSelect.value === 'street-play' && eventOption.value === 'Intercollege')) person.constituency = registrationConstituency.value;
  if (events[eventSelect.value]?.gender) person.gender = events[eventSelect.value].gender;
  return person;
}

function collectRegistration(confirmed = false) {
  const event = events[eventSelect.value];
  return {
    category: event?.category,
    event: eventSelect.value,
    eventOption: eventSelect.value === 'street-play' ? eventOption.value : '',
    teamName: event && requiresTeamName(event) ? document.querySelector('#team-name').value : '',
    collegeName: eventSelect.value === 'street-play' && eventOption.value === 'Intercollege' ? document.querySelector('#college-name').value : '',
    collegeConstituency: eventSelect.value === 'street-play' && eventOption.value === 'Intercollege' ? registrationConstituency.value : '',
    productionName: eventSelect.value === 'short-film' ? document.querySelector('#production-name').value : '',
    socialHandle: eventSelect.value === 'reel-making' ? document.querySelector('#social-handle').value : '',
    email: document.querySelector('#email').value,
    participants: [...primary.querySelectorAll('.participant'), ...roster.querySelectorAll('.participant')].map(collectPerson),
    consent: confirmed || consent.checked
  };
}

function showStep(nextStep) {
  step = nextStep;
  document.querySelectorAll('[data-step]').forEach((section) => { section.hidden = Number(section.dataset.step) !== step; });
  const isTeam = events[eventSelect.value]?.max > 1;
  const displayedStep = !isTeam && step === 5 ? 4 : step;
  document.querySelector('#progress').textContent = `Step ${displayedStep} of ${isTeam ? 5 : 4}`;
  document.querySelector('#back').hidden = step === 1;
  document.querySelector('#next').hidden = step === 5;
  document.querySelector('#submit').hidden = step !== 5;
  error.textContent = '';
  document.querySelector(`[data-step="${step}"] h2`).focus();
}

function validateVisibleStep() {
  const section = document.querySelector(`[data-step="${step}"]`);
  for (const input of section.querySelectorAll('input, select')) {
    if (!input.closest('[hidden]') && !input.reportValidity()) return false;
  }
  return true;
}

function renderReview(data) {
  const review = document.querySelector('#review');
  review.replaceChildren();
  const summary = document.createElement('p');
  summary.textContent = `${data.category} — ${events[data.event].name}${data.eventOption ? ` — ${data.eventOption}` : ''}${data.teamName ? ` — ${data.teamName}` : ''}`;
  review.append(summary);
  if (data.email) {
    const email = document.createElement('p');
    email.textContent = `Email: ${data.email}`;
    review.append(email);
  }
  if (data.collegeName) {
    const college = document.createElement('p');
    college.textContent = `College: ${data.collegeName}`;
    review.append(college);
    const constituency = document.createElement('p');
    constituency.textContent = `College constituency: ${data.collegeConstituency}`;
    review.append(constituency);
  }
  if (data.productionName) {
    const production = document.createElement('p');
    production.textContent = `Production name: ${data.productionName}`;
    review.append(production);
  }
  if (data.socialHandle) {
    const handle = document.createElement('p');
    handle.textContent = `Social media handle: ${data.socialHandle}`;
    review.append(handle);
  }
  data.participants.forEach((person, index) => {
    const item = document.createElement('p');
    item.className = 'review-person';
    const label = index === 0 ? (data.event === 'cricket-women' ? 'Team Leader / Captain' : 'Primary participant') : `Participant ${index + 1}`;
    item.textContent = `${label}: ${person.fullName} | ${person.dateOfBirth} | ${person.gender} | ${person.phone}${person.constituency ? ` | ${person.constituency}` : ''} | ${person.tshirtSize}`;
    review.append(item);
  });
  const rules = `/rules/?event=${encodeURIComponent(events[data.event].rules || data.event)}`;
  document.querySelector('#rules-link').href = rules;
  document.querySelector('#success-rules-link').href = rules;
  document.querySelector('#rules-link').textContent = events[data.event].rulesPending ? 'View event information' : 'Read the event rules';
  document.querySelector('#rules-link-suffix').textContent = events[data.event].rulesPending ? ': rules are coming soon.' : ' before submitting.';
  document.querySelector('#rules-link').setAttribute('aria-label', `${document.querySelector('#rules-link').textContent} (opens in a new tab)`);
  document.querySelector('#success-rules-link').textContent = events[data.event].rulesPending ? 'View event information' : 'View event rules';
  document.querySelector('#success-rules-link').setAttribute('aria-label', `${document.querySelector('#success-rules-link').textContent} (opens in a new tab)`);
  document.querySelector('#consent-label').textContent = events[data.event].rulesPending
    ? 'Rules are coming soon. I confirm that I have permission to submit these details.'
    : 'I have read the rules and confirm that I have permission to submit these details for all participants.';
}

categorySelect.addEventListener('change', () => {
  fillOptions(eventSelect, registrationEvents
    .filter((value) => events[value].category === categorySelect.value)
    .map((value) => ({ value, label: events[value].name })), 'Select an event');
  eventSelect.dispatchEvent(new Event('change'));
});
eventSelect.addEventListener('change', () => {
  error.textContent = '';
  configureEvent();
  stopWatchingAvailability?.();
  availability = null;
  submitButton.disabled = true;
  document.querySelector('#availability').textContent = eventSelect.value ? 'Checking registration availability...' : '';
  if (eventSelect.value) stopWatchingAvailability = watchAvailability(eventSelect.value, updateAvailability);
});
eventOption.addEventListener('change', configureEvent);
document.querySelector('#add-member').addEventListener('click', () => {
  if (roster.children.length < events[eventSelect.value].max - 1) {
    roster.append(makeParticipant(false));
    updateRoster();
  }
});
document.querySelector('#back').addEventListener('click', () => {
  if (step === 5) {
    consent.checked = false;
    clearVerification();
  }
  showStep(step === 5 && events[eventSelect.value].max === 1 ? 3 : step - 1);
});
document.querySelector('#next').addEventListener('click', async () => {
  if (!validateVisibleStep()) return;
  if (step === 3) {
    const emailError = validateEmail(document.querySelector('#email').value);
    if (emailError) {
      error.textContent = emailError;
      document.querySelector('#email').focus();
      return;
    }
  }
  if (step === 2) {
    const nextButton = document.querySelector('#next');
    const backButton = document.querySelector('#back');
    nextButton.disabled = true;
    backButton.disabled = true;
    eventSelect.disabled = true;
    eventOption.disabled = true;
    error.textContent = 'Checking registration availability...';
    try {
      const status = await fetchAvailability(eventSelect.value);
      updateAvailability(status);
      if (!status.open) {
        error.textContent = 'Registration for the selected event is not open now.';
        return;
      }
    } catch (availabilityError) {
      console.error('Registration availability could not be checked.');
      updateAvailability(null);
      error.textContent = 'Registration availability is temporarily unavailable. Please try again.';
      return;
    } finally {
      nextButton.disabled = false;
      backButton.disabled = false;
      eventSelect.disabled = false;
      eventOption.disabled = false;
    }
  }
  const next = step === 3 && events[eventSelect.value].max === 1 ? 5 : step + 1;
  if (next === 5) {
    const data = collectRegistration(true);
    const validationError = validateRegistration(data);
    if (validationError) {
      error.textContent = validationError;
      return;
    }
    renderReview(data);
  }
  showStep(next);
  if (next === 5) setupVerification();
});
retryVerification.addEventListener('click', setupVerification);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!availability?.open) {
    error.textContent = availability ? 'Registration for the selected event is not open now.' : 'Registration availability is temporarily unavailable. Please try again.';
    return;
  }
  if (step !== 5 || !validateVisibleStep()) return;
  const data = collectRegistration();
  const validationError = validateRegistration(data);
  if (validationError) {
    error.textContent = validationError;
    return;
  }
  if (!turnstileToken) {
    error.textContent = 'Please complete the security check before submitting.';
    return;
  }
  const button = submitButton;
  const back = document.querySelector('#back');
  submitting = true;
  button.disabled = true;
  back.disabled = true;
  retryVerification.disabled = true;
  error.textContent = '';
  try {
    const status = await fetchAvailability(data.event);
    updateAvailability(status);
    if (!status.open) {
      error.textContent = 'Registration for the selected event is not open now.';
      submitting = false;
      button.disabled = true;
      back.disabled = false;
      retryVerification.disabled = false;
      return;
    }
  } catch (availabilityError) {
    console.error('Registration availability could not be checked.');
    updateAvailability(null);
    error.textContent = 'Registration availability is temporarily unavailable. Please try again.';
    submitting = false;
    button.disabled = true;
    back.disabled = false;
    retryVerification.disabled = false;
    return;
  }
  let result;
  try {
    result = await fetch('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, turnstileToken })
    });
  } catch (networkError) {
    error.textContent = 'The submission status is unknown. Please contact the organisers before trying again.';
    submitting = false;
    button.disabled = !availability?.open;
    back.disabled = false;
    retryVerification.disabled = false;
    setupVerification();
    return;
  }
  let body;
  try {
    body = await result.json();
  } catch (parseError) {
    error.textContent = 'The submission status is unknown. Please contact the organisers before trying again.';
    submitting = false;
    button.disabled = !availability?.open;
    back.disabled = false;
    retryVerification.disabled = false;
    setupVerification();
    return;
  }
  if (!result.ok || typeof body.registrationNumber !== 'string' || !/^CM-[0-9A-F-]{36}$/.test(body.registrationNumber)) {
    error.textContent = typeof body.error === 'string' ? body.error : 'The submission status is unknown. Please contact the organisers before trying again.';
    submitting = false;
    button.disabled = !availability?.open;
    back.disabled = false;
    retryVerification.disabled = false;
    setupVerification();
    return;
  }
  clearVerification();
  stopWatchingAvailability?.();
  document.querySelector('#registration-number').textContent = body.registrationNumber;
  form.hidden = true;
  document.querySelector('#progress').textContent = '';
  document.querySelector('#success').hidden = false;
  document.querySelector('#success h2').focus();
});

primary.append(makeParticipant(true));
primary.querySelector('legend').textContent = 'Primary participant';
fillOptions(registrationConstituency, constituencies, 'Select constituency');
document.querySelectorAll('[data-step] h2, #success h2').forEach((heading) => { heading.tabIndex = -1; });
form.hidden = false;
showStep(1);
submitButton.disabled = true;
