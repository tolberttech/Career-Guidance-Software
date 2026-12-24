// Shared lists used by the quiz, search filters and profiles.
export const FIELDS = {
  health: 'Health and care',
  agri: 'Farming, fishing and forestry',
  trades: 'Building and skilled trades',
  tech: 'Computers and technology',
  business: 'Business and money',
  education: 'Teaching and social work',
  public: 'Law, government and safety',
  mining: 'Mining, energy and environment',
  service: 'Hotels, food, beauty and fashion',
  media: 'Media and creative work',
  transport: 'Transport and ports',
};

export const SUBJECTS = {
  math: 'Mathematics', english: 'English', biology: 'Biology', chemistry: 'Chemistry',
  physics: 'Physics', geography: 'Geography', history: 'History and civics',
  economics: 'Economics', literature: 'Literature', agriculture: 'Agriculture',
  computer: 'Computer studies', art: 'Art and home economics',
};

export const COUNTIES = [
  'Bomi', 'Bong', 'Gbarpolu', 'Grand Bassa', 'Grand Cape Mount', 'Grand Gedeh', 'Grand Kru',
  'Lofa', 'Margibi', 'Maryland', 'Montserrado', 'Nimba', 'River Cess', 'River Gee', 'Sinoe',
];

export const STRENGTHS = {
  hands: 'Working with my hands', logic: 'Numbers and problem solving', care: 'Caring for people',
  talk: 'Speaking and persuading', ideas: 'Creating and imagining', order: 'Planning and organising',
};

export const GOALS = {
  help: 'Help people in my community', soon: 'Start earning soon', business: 'Run my own business',
  pay: 'Earn a high income later on', county: 'Work in any county, not only Monrovia',
  outdoors: 'Work outside, not at a desk',
};

// The longest time someone is willing or able to study after high school.
export const STUDY = { 1: 'Up to 1 year', 2: 'Up to 2 years', 4: 'Up to 4 years', 9: 'As long as it takes' };

export const LEVELS = {
  jhs: 'Junior high', shs: 'Senior high', grad: 'Finished high school', college: 'In college or training',
  work: 'Working or looking for work', out: 'Not in school now',
};

// Programme tags link careers to the schools that teach them.
export const PROGRAMS = {
  medicine: 'Medicine', nursing: 'Nursing', midwifery: 'Midwifery', pharmacy: 'Pharmacy',
  health: 'Health sciences', lab: 'Laboratory technology', agriculture: 'Agriculture', forestry: 'Forestry',
  engineering: 'Engineering', electrical: 'Electricity', electronics: 'Electronics',
  building: 'Building trades (masonry, carpentry)', plumbing: 'Plumbing', auto: 'Auto mechanics',
  metal: 'Metal work and machinery', it: 'Information technology', coding: 'Coding', business: 'Business',
  accounting: 'Accounting', education: 'Teacher education', law: 'Law', social: 'Social sciences',
  science: 'Science', environment: 'Environmental science', geology: 'Geology', hospitality: 'Hospitality and cooking',
  beauty: 'Cosmetology', tailoring: 'Tailoring', police: 'Police training', theology: 'Theology',
};

// Interest types (Holland's RIASEC model, in plain words).
export const TYPES = {
  R: ['Doer', 'You like practical work: tools, machines, plants, animals, being on your feet.'],
  I: ['Thinker', 'You like to find out how and why things work, and to solve problems.'],
  A: ['Creator', 'You like to make new things: writing, music, design, style.'],
  S: ['Helper', 'You like to teach, care for and support other people.'],
  E: ['Leader', 'You like to persuade, sell, organise people and start things.'],
  C: ['Organiser', 'You like order: records, numbers, plans and clear steps.'],
};
