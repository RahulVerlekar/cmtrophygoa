import { constituencies, events, marathonDistances, rangoliCategories, streetPlayLevels, requiresTeamName, genders, tshirtSizes } from './events.js';

function isText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

function containsNull(value) {
  return typeof value === 'string' && value.includes('\0');
}

export function validateEmail(email) {
  if (containsNull(email)) return 'Remove unsupported characters from the email address by retyping it.';
  if (email && (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return 'Enter a valid email address, or leave it blank.';
  }
  return null;
}

export function ageOnDate(dateOfBirth, today) {
  if (typeof dateOfBirth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const date = new Date(`${dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateOfBirth || dateOfBirth > today) return null;
  const [year, month, day] = dateOfBirth.split('-').map(Number);
  const [currentYear, currentMonth, currentDay] = today.split('-').map(Number);
  return currentYear - year - (currentMonth < month || (currentMonth === month && currentDay < day) ? 1 : 0);
}

export function validateRegistration(data, today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())) {
  if (!data || typeof data !== 'object' || !Object.hasOwn(events, data.event)) return 'Select an event.';
  const event = events[data.event];
  if (data.category !== event.category) return 'Select a valid category and event.';
  if (!Array.isArray(data.participants) || data.participants.length < event.min || data.participants.length > event.max) {
    return `This event requires ${event.min === event.max ? event.min : `${event.min}–${event.max}`} participant(s)${data.event === 'rangoli' ? '.' : ', including the captain.'}`;
  }
  if (requiresTeamName(event) && containsNull(data.teamName)) return 'Remove unsupported characters from the team name by retyping it.';
  if (requiresTeamName(event) && !isText(data.teamName, 100)) return 'Enter a team name.';
  const emailError = validateEmail(data.email);
  if (emailError) return emailError;
  if (data.event === 'marathon' && !marathonDistances.includes(data.eventOption)) return 'Select a marathon distance.';
  if (data.event === 'rangoli' && !rangoliCategories.includes(data.eventOption)) return 'Select a rangoli category.';
  if (data.event === 'street-play' && !streetPlayLevels.includes(data.eventOption)) return 'Select a Street Play level.';
  const intercollege = data.event === 'street-play' && data.eventOption === 'Intercollege';
  const collegePlay = intercollege;
  if (intercollege && !constituencies.includes(data.collegeConstituency)) return 'Select the college constituency.';
  if (collegePlay && containsNull(data.collegeName)) return 'Remove unsupported characters from the college name by retyping it.';
  if (collegePlay && !isText(data.collegeName, 150)) return 'Enter the college name.';
  if (data.event === 'short-film' && containsNull(data.productionName)) return 'Remove unsupported characters from the production name by retyping it.';
  if (data.event === 'short-film' && !isText(data.productionName, 100)) return 'Enter the production name.';
  if (data.event === 'reel-making' && containsNull(data.socialHandle)) return 'Remove unsupported characters from the social media handle by retyping it.';
  if (data.event === 'reel-making' && !isText(data.socialHandle, 100)) return 'Enter a social media handle.';
  const captainConstituency = data.participants[0]?.constituency;

  for (const [index, person] of data.participants.entries()) {
    const label = index === 0 ? 'Primary participant' : `Participant ${index + 1}`;
    if (!person || typeof person !== 'object' || !isText(person.fullName, 100)) return `${label}: enter a full name.`;
    if (containsNull(person.fullName)) return `${label}: remove unsupported characters from the full name by retyping it.`;
    const age = ageOnDate(person.dateOfBirth, today);
    if (age === null) return `${label}: enter a valid date of birth.`;
    if (data.event !== 'street-play' && data.event !== 'street-play-state' && data.event !== 'marathon' && age < 16) return `${label}: participants must be at least 16 years old.`;
    if (!genders.includes(person.gender)) return `${label}: select a gender.`;
    if (event.gender && person.gender !== event.gender) return `${label}: gender must match the selected event category.`;
    if (!intercollege && !constituencies.includes(person.constituency)) return `${label}: select a constituency.`;
    if (event.max > 1 && !intercollege && person.constituency !== captainConstituency) return `${label}: the team must belong to the same constituency.`;
    if (typeof person.phone !== 'string' || !/^\+?[0-9 ()-]{7,20}$/.test(person.phone) || person.phone.replace(/\D/g, '').length < 7 || person.phone.replace(/\D/g, '').length > 15) return `${label}: enter a valid phone number.`;
    if (!tshirtSizes.includes(person.tshirtSize)) return `${label}: select a T-shirt size.`;
    if (collegePlay) {
      if (containsNull(person.collegeId)) return `${label}: remove unsupported characters from the college ID number by retyping it.`;
      if (!isText(person.collegeId, 50)) return `${label}: enter a college ID number.`;
    }
    if (age < 18) {
      if (!collegePlay && (typeof person.aadhaar !== 'string' || !/^\d{12}$/.test(person.aadhaar.replace(/\s/g, '')))) return `${label}: enter a 12-digit Aadhaar number.`;
      if (containsNull(person.parentEpic)) return `${label}: remove unsupported characters from the parent's EPIC number by retyping it.`;
      if (!isText(person.parentEpic, 50)) return `${label}: enter a parent's EPIC number.`;
    } else {
      if (containsNull(person.epic)) return `${label}: remove unsupported characters from the EPIC number by retyping it.`;
      if (!isText(person.epic, 50)) return `${label}: enter an EPIC number.`;
    }
  }
  if (data.consent !== true) return 'Confirm that you have read the rules and agree to submit the information.';
  return null;
}

export function sanitizedRegistration(data, today) {
  const validationError = validateRegistration(data, today);
  if (validationError) return { error: validationError };
  const event = events[data.event];
  const intercollege = data.event === 'street-play' && data.eventOption === 'Intercollege';
  const collegePlay = intercollege;
  const participants = data.participants.map((person) => {
    const age = ageOnDate(person.dateOfBirth, today || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
    const result = {
      fullName: person.fullName.trim(),
      dateOfBirth: person.dateOfBirth,
      gender: person.gender,
      phone: person.phone.trim(),
      tshirtSize: person.tshirtSize
    };
    result.constituency = intercollege ? data.collegeConstituency : person.constituency;
    if (data.event === 'badminton') result.ageCategory = age <= 30 ? '16–30' : age <= 50 ? '31–50' : '51 and above';
    if (collegePlay) result.collegeId = person.collegeId.trim();
    if (age < 18) {
      if (!collegePlay) result.aadhaar = person.aadhaar.replace(/\s/g, '');
      result.parentEpic = person.parentEpic.trim();
    } else if (age >= 18) result.epic = person.epic.trim();
    return result;
  });
  const result = { category: event.category, event: data.event, participants, consent: true };
  if (requiresTeamName(event)) result.teamName = data.teamName.trim();
  if (data.email) result.email = data.email.trim();
  if (collegePlay) result.collegeName = data.collegeName.trim();
  if (intercollege) result.collegeConstituency = data.collegeConstituency;
  if (data.event === 'short-film') result.productionName = data.productionName.trim();
  if (data.event === 'reel-making') result.socialHandle = data.socialHandle.trim();
  if (data.event === 'marathon' || data.event === 'rangoli' || data.event === 'street-play') result.eventOption = data.eventOption;
  return { data: result };
}
