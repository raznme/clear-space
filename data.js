/* =====================================================================
   Clear Space — app data
   All 18 Standard Spaces live in ONE unified list. No room vs. zone split.
   ===================================================================== */

const COLORS = {
  yellow: { name: 'Yellow', hex: '#E9B949' },
  blue:   { name: 'Blue',   hex: '#4F86C6' },
  green:  { name: 'Green',  hex: '#5C9E6B' },
  purple: { name: 'Purple', hex: '#8C72B8' },
  orange: { name: 'Orange', hex: '#DD8A45' },
  red:    { name: 'Red',    hex: '#CF6B60' },
  white:  { name: 'White',  hex: '#DED7C9' },
  teal:   { name: 'Teal',   hex: '#4C9C95' },
  pink:   { name: 'Pink',   hex: '#CE83A0' },
  brown:  { name: 'Brown',  hex: '#A0805D' },
  slate:  { name: 'Slate',  hex: '#6C7A86' },
  lime:   { name: 'Lime',   hex: '#9FBE4F' }
};

const COLOR_KEYS = Object.keys(COLORS);

const DAYS = [
  { key: 'mon', short: 'Mon', label: 'Monday', long: 'Monday' },
  { key: 'tue', short: 'Tue', label: 'Tuesday', long: 'Tuesday' },
  { key: 'wed', short: 'Wed', label: 'Wednesday', long: 'Wednesday' },
  { key: 'thu', short: 'Thu', label: 'Thursday', long: 'Thursday' },
  { key: 'fri', short: 'Fri', label: 'Friday', long: 'Friday' },
  { key: 'sat', short: 'Sat', label: 'Saturday', long: 'Saturday' },
  { key: 'sun', short: 'Sun', label: 'Sunday', long: 'Sunday' }
];

/* Tier 2 preset weekly schedule (day colors are fixed in Tier 2) */
const PRESET_DAY_COLORS = {
  mon: 'yellow', tue: 'blue', wed: 'green', thu: 'purple',
  fri: 'orange', sat: 'red', sun: 'white'
};

/* Tier 2 preset: which spaces get weekly focus on which day */
const PRESET_SCHEDULE = {
  'kitchen-pantry': ['mon'],
  'dining': ['mon'],
  'primary-bath': ['tue'],
  'bathroom-2': ['tue'],
  'bathroom-3': ['tue'],
  'half-bath': ['tue'],
  'living': ['wed'],
  'den': ['wed'],
  'primary-bed': ['thu'],
  'bedroom-2': ['thu'],
  'bedroom-3': ['thu'],
  'bedroom-4': ['thu'],
  'bedroom-5': ['thu'],
  'bedroom-6': ['thu'],
  'pet': ['fri'],
  'laundry': ['fri'],
  'garage': ['sat'],
  'outdoor': ['sat']
};

/* 18 Standard Spaces: 8 Everyday Core + 10 Extra Spaces.
   tasks: [label, cadence]  cadence = 'daily' | 'weekly' */
const STANDARD_SPACES = [
  /* ---------- Everyday Core Spaces (8) ---------- */
  {
    id: 'kitchen-pantry', name: 'Kitchen & Pantry', group: 'core', color: 'yellow',
    tasks: [
      ['Wipe counters and stovetop', 'daily'],
      ['Load or empty the dishwasher', 'daily'],
      ['Take out kitchen trash', 'daily'],
      ['Sweep kitchen floor', 'daily'],
      ['Check pantry and toss expired food', 'weekly'],
      ['Wipe cabinet fronts and handles', 'weekly']
    ]
  },
  {
    id: 'dining', name: 'Dining Room', group: 'core', color: 'yellow',
    tasks: [
      ['Clear and wipe the table', 'daily'],
      ['Put away items that do not belong here', 'daily'],
      ['Dust chairs and table legs', 'weekly'],
      ['Vacuum under the table', 'weekly']
    ]
  },
  {
    id: 'living', name: 'Living Room', group: 'core', color: 'green',
    tasks: [
      ['Pick up clutter and pillows', 'daily'],
      ['Fold throws and fluff cushions', 'daily'],
      ['Dust TV screen and surfaces', 'weekly'],
      ['Vacuum or sweep the floor', 'weekly']
    ]
  },
  {
    id: 'primary-bed', name: 'Primary Bedroom', group: 'core', color: 'purple',
    tasks: [
      ['Make the bed', 'daily'],
      ['Put away clothes and shoes', 'daily'],
      ['Dust nightstands and dresser', 'weekly'],
      ['Change the bed sheets', 'weekly']
    ]
  },
  {
    id: 'bedroom-2', name: 'Bedroom 2', group: 'core', color: 'purple',
    tasks: [
      ['Make the bed', 'daily'],
      ['Clear the floor and put clothes away', 'daily'],
      ['Dust flat surfaces', 'weekly'],
      ['Change the bed sheets', 'weekly']
    ]
  },
  {
    id: 'primary-bath', name: 'Primary Bathroom', group: 'core', color: 'blue',
    tasks: [
      ['Wipe the sink and counter', 'daily'],
      ['Clear counter clutter and hang towels', 'daily'],
      ['Scrub the toilet', 'weekly'],
      ['Clean the mirror and shower', 'weekly']
    ]
  },
  {
    id: 'bathroom-2', name: 'Bathroom 2', group: 'core', color: 'blue',
    tasks: [
      ['Wipe the sink and counter', 'daily'],
      ['Hang fresh towels', 'daily'],
      ['Scrub the toilet', 'weekly'],
      ['Clean the mirror and tub', 'weekly']
    ]
  },
  {
    id: 'laundry', name: 'Utility / Laundry Room', group: 'core', color: 'orange',
    tasks: [
      ['Start or fold one load of laundry', 'daily'],
      ['Clear the floor and counters', 'daily'],
      ['Wipe washer lid and door', 'weekly'],
      ['Sweep and mop the floor', 'weekly']
    ]
  },

  /* ---------- Extra Spaces (10) ---------- */
  {
    id: 'bedroom-3', name: 'Bedroom 3', group: 'extra', color: 'purple',
    tasks: [
      ['Make the bed', 'daily'],
      ['Clear the floor and put clothes away', 'daily'],
      ['Dust flat surfaces', 'weekly'],
      ['Change the bed sheets', 'weekly']
    ]
  },
  {
    id: 'bedroom-4', name: 'Bedroom 4', group: 'extra', color: 'purple',
    tasks: [
      ['Make the bed', 'daily'],
      ['Clear the floor and put clothes away', 'daily'],
      ['Dust flat surfaces', 'weekly'],
      ['Change the bed sheets', 'weekly']
    ]
  },
  {
    id: 'bedroom-5', name: 'Bedroom 5', group: 'extra', color: 'purple',
    tasks: [
      ['Make the bed', 'daily'],
      ['Clear the floor and put clothes away', 'daily'],
      ['Dust flat surfaces', 'weekly'],
      ['Change the bed sheets', 'weekly']
    ]
  },
  {
    id: 'bedroom-6', name: 'Bedroom 6', group: 'extra', color: 'purple',
    tasks: [
      ['Make the bed', 'daily'],
      ['Clear the floor and put clothes away', 'daily'],
      ['Dust flat surfaces', 'weekly'],
      ['Change the bed sheets', 'weekly']
    ]
  },
  {
    id: 'bathroom-3', name: 'Bathroom 3', group: 'extra', color: 'blue',
    tasks: [
      ['Wipe the sink and counter', 'daily'],
      ['Hang fresh towels', 'daily'],
      ['Scrub the toilet', 'weekly'],
      ['Clean the mirror and tub', 'weekly']
    ]
  },
  {
    id: 'half-bath', name: 'Half Bath / Bathroom 4', group: 'extra', color: 'blue',
    tasks: [
      ['Wipe the sink and counter', 'daily'],
      ['Refresh the hand towel', 'daily'],
      ['Scrub the toilet', 'weekly'],
      ['Clean the mirror and floor', 'weekly']
    ]
  },
  {
    id: 'den', name: 'Den / Music Area', group: 'extra', color: 'green',
    tasks: [
      ['Tidy cords and instruments', 'daily'],
      ['Clear surfaces', 'daily'],
      ['Dust shelves and speakers', 'weekly'],
      ['Vacuum the rug or floor', 'weekly']
    ]
  },
  {
    id: 'garage', name: 'Garage', group: 'extra', color: 'red',
    tasks: [
      ['Clear the walkway', 'weekly'],
      ['Sweep the bay floor', 'weekly'],
      ['Sort recycling and boxes', 'weekly'],
      ['Wipe the workbench', 'weekly']
    ]
  },
  {
    id: 'outdoor', name: 'Outdoor & Patio', group: 'extra', color: 'red',
    tasks: [
      ['Pick up outdoor clutter', 'daily'],
      ['Water the plants', 'daily'],
      ['Sweep the porch or patio', 'weekly'],
      ['Wipe outdoor furniture', 'weekly']
    ]
  },
  {
    id: 'pet', name: 'Pet Care', group: 'extra', color: 'orange',
    tasks: [
      ['Refresh food and water bowls', 'daily'],
      ['Scoop litter or clean the pet area', 'daily'],
      ['Wash pet bedding', 'weekly'],
      ['Wipe bowls and floor mats', 'weekly']
    ]
  }
];

const GROUP_LABELS = {
  core: 'Everyday Core Spaces',
  extra: 'Extra Spaces'
};

/* Encoura ging, never punishing */
const CELEBRATIONS = [
  'Space done. You showed up for yourself today.',
  'Clean space, clear head. Nice work.',
  'That is one space lighter. Keep what you have.',
  'Done is better than perfect. This is done.',
  'Small steps still move the whole house.'
];

const ALL_DONE_LINES = [
  'Every task done. Put the broom down and enjoy it.',
  'Full house, full win. Rest is part of the routine.',
  'You finished the day. That deserves a slow cup of tea.'
];
