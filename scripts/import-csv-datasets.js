import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PUBLIC_DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CATALOG_FILE = path.join(PUBLIC_DATA_DIR, 'catalog.json');
const PUBLIC_DB_FILE = path.join(PUBLIC_DATA_DIR, 'db.json');

export const CSV_SOURCES = {
  doctorsClean: {
    filename: 'doctors_clean.csv',
    filePath: path.join(DATA_DIR, 'doctors_clean.csv'),
    fallbackPath: path.join(ROOT_DIR, 'public', 'assets', 'aistudio', 'doctors_clean_d5019cb3.csv')
  },
  continental: {
    filename: 'continental_doctors.csv',
    filePath: path.join(DATA_DIR, 'continental_doctors.csv'),
    fallbackPath: path.join(ROOT_DIR, 'public', 'assets', 'aistudio', 'continental_doctors_a9713c47.csv')
  },
  ibnSina: {
    filename: 'Ibn Sina Diagnostic & Imaging Center, Dhanmondi_.csv',
    filePath: path.join(DATA_DIR, 'Ibn Sina Diagnostic & Imaging Center, Dhanmondi_.csv'),
    fallbackPath: path.join(ROOT_DIR, 'public', 'assets', 'aistudio', 'Ibn_Sina_Diagnostic___Imaging_Center__Dhanmondi__3116b533.csv')
  }
};

// RFC 4180 CSV parser supporting multiline, escaped quotes, BOM, and UTF-8
export function parseCsv(content) {
  if (content.charCodeAt(0) === 0xFEFF) {
    content = content.slice(1);
  }
  const rows = [];
  let currentRow = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentVal += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentVal += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentVal.trim());
        currentVal = '';
      } else if (char === '\r') {
        if (nextChar === '\n') i++;
        currentRow.push(currentVal.trim());
        rows.push(currentRow);
        currentRow = [];
        currentVal = '';
      } else if (char === '\n') {
        currentRow.push(currentVal.trim());
        rows.push(currentRow);
        currentRow = [];
        currentVal = '';
      } else {
        currentVal += char;
      }
    }
  }
  if (currentVal || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    rows.push(currentRow);
  }
  return rows.filter(r => r.some(cell => cell !== ''));
}

// Mapping from CSV hospital string in doctors_clean.csv -> existing Popular Diagnostic facility ID
const POPULAR_BRANCH_TO_FACILITY_ID = {
  'Popular Diagnostic - Badda': 'fac-1',
  'Popular Diagnostic - Dhanmondi': 'fac-2',
  'Popular Diagnostic - Shantinagar': 'fac-3',
  'Popular Diagnostic - Mirpur': 'fac-4',
  'Popular Diagnostic - Shyamoli': 'fac-5',
  'Popular Diagnostic - English road': 'fac-6',
  'Popular Diagnostic - Uttara Jashim Uddin (Sector-04)': 'fac-7',
  'Popular Diagnostic - Uttara (U-2)': 'fac-8',
  'Popular Diagnostic - Savar': 'fac-9',
  'Popular Diagnostic - Gazipur': 'fac-10',
  'Popular Diagnostic - Narayangonj': 'fac-11',
  'Popular Diagnostic - Barisal': 'fac-12',
  'Popular Diagnostic - Bogura': 'fac-13',
  'Popular Diagnostic - Rajshahi': 'fac-14',
  'Popular Diagnostic - Rangpur': 'fac-15',
  'Popular Diagnostic - Rangpur (U-2)': 'fac-16',
  'Popular Diagnostic - Dinajpur': 'fac-17',
  'Popular Diagnostic - Kushtia': 'fac-18',
  'Popular Diagnostic - Noakhali': 'fac-19',
  'Popular Diagnostic - Mymensingh': 'fac-20',
  'Popular Diagnostic - Kurigram': 'fac-21'
};

export function transliterateOrTranslateName(nameEn) {
  return nameEn
    .replace(/^Asst\.?\s*Prof\.?\s*Dr\.?/i, 'সহকারী অধ্যাপক ডা.')
    .replace(/^Asstt\.?\s*Prof\.?\s*Dr\.?/i, 'সহকারী অধ্যাপক ডা.')
    .replace(/^Assistant\s+Prof(?:essor)?\.?\s*Dr\.?/i, 'সহকারী অধ্যাপক ডা.')
    .replace(/^Asso\.?\s*Prof\.?\s*Dr\.?/i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Assoc\.?\s*Prof\.?\s*Dr\.?/i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Associate\.?\s*Prof(?:essor)?\.?\s*Dr\.?/i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Associate Professor & Unit Head Dr\.?/i, 'সহযোগী অধ্যাপক ও ইউনিট প্রধান ডা.')
    .replace(/^Prof\.?\s*Dr\.?/i, 'অধ্যাপক ডা.')
    .replace(/^Professor\.?\s*Dr\.?/i, 'অধ্যাপক ডা.')
    .replace(/^Prof\.?\s*Maj\.?\s*\((?:Rtd|Retd)\.?\)\s*Dr\.?/i, 'অব. মেজর অধ্যাপক ডা.')
    .replace(/^Prof\.?\s*Brig\.?\s*Gen\.?\s*Dr\.?/i, 'ব্রিগেডিয়ার জেনারেল অধ্যাপক ডা.')
    .replace(/^Brig\.?\s*Gen\.?\s*\(?Retd?\.?\)?\s*(?:Prof\.?\s*)?Dr\.?/i, 'অব. ব্রিগেডিয়ার জেনারেল ডা.')
    .replace(/^Lt\.?\s*Col(?:onel)?\.?\s*\(?Retd?\.?\)?\s*(?:Prof\.?\s*)?Dr\.?/i, 'অব. লে. কর্নেল ডা.')
    .replace(/^Col(?:onel)?\.?\s*\(?Retd?\.?\)?\s*(?:Prof\.?\s*)?Dr\.?/i, 'অব. কর্নেল ডা.')
    .replace(/^Maj(?:or)?\.?\s*\(?Retd?\.?\)?\s*(?:Prof\.?\s*)?Dr\.?/i, 'অব. মেজর ডা.')
    .replace(/^Capt\.?\s*\(?Retd?\.?\)?\s*Dr\.?/i, 'অব. ক্যাপ্টেন ডা.')
    .replace(/^Senior Consultant\.?\s*Dr\.?/i, 'সিনিয়র কনসালট্যান্ট ডা.')
    .replace(/^Dr\.?/i, 'ডা.')
    .replace(/^Ms\.?/i, 'মিসেস');
}

export function mapDepartmentToSpecialty(dept) {
  const lower = (dept || '').toLowerCase();
  const list = [];
  if (lower.includes('cardio') || lower.includes('cardiac')) list.push('cardiology');
  if (lower.includes('chest') || lower.includes('respiratory') || lower.includes('pulmono') || lower.includes('thoracic')) list.push('chest-medicine');
  if (lower.includes('child') || lower.includes('paediatric') || lower.includes('pediatric') || lower.includes('neonat')) list.push('pediatrics');
  if (lower.includes('gynae') || lower.includes('gynec') || lower.includes('obstet') || lower.includes('infertility')) list.push('gynaecology');
  if (
    lower.includes('internal medicine') ||
    lower.includes('family medicine') ||
    lower.includes('emergency medicine') ||
    /\bmedicine\b/.test(lower)
  ) {
    const segments = lower.split(/[,&/]/).map(s => s.trim());
    if (
      segments.some(s =>
        s === 'medicine' ||
        s === 'internal medicine' ||
        s === 'family medicine' ||
        s === 'emergency medicine' ||
        s === 'natural medicine'
      )
    ) {
      list.push('medicine');
    }
  }
  if (lower.includes('nephro') || lower.includes('kidney')) list.push('nephrology');
  if (lower.includes('neuro surgery') || lower.includes('neurosurgery')) list.push('neurosurgery');
  else if (lower.includes('neuro')) list.push('neurology');
  if (lower.includes('ortho') || lower.includes('spine')) list.push('orthopaedics');
  if (/\bent\b/.test(lower) || lower.includes('e.n.t') || lower.includes('neck') || lower.includes('ear, nose')) list.push('ent');
  if (lower.includes('uro')) list.push('urology');
  if (lower.includes('skin') || lower.includes('derma') || /\bvd\b/.test(lower)) list.push('dermatology');
  if (lower.includes('gastro') || lower.includes('hepat') || lower.includes('liver')) list.push('gastroenterology');
  if (lower.includes('endocrin') || lower.includes('diabet') || lower.includes('hormone') || lower.includes('thyroid')) list.push('endocrinology');
  if (
    lower.includes('general surgery') ||
    lower.includes('colorectal') ||
    lower.includes('laparoscop') ||
    lower.includes('breast') ||
    lower.includes('vascular') ||
    lower.includes('plastic') ||
    lower.includes('burn') ||
    lower.includes('paediatric surgery') ||
    lower.includes('pediatric surgery') ||
    lower.includes('biliary') ||
    lower.includes('pancreatic') ||
    (lower.includes('surg') && !lower.includes('neuro') && !lower.includes('ortho') && !lower.includes('uro') && !lower.includes('cardiac'))
  ) {
    list.push('general-surgery');
  }
  if (lower.includes('onco') || lower.includes('cancer')) list.push('oncology');
  if (lower.includes('eye') || lower.includes('ophthal')) list.push('ophthalmology');
  if (lower.includes('psychiatr') || lower.includes('psychol') || lower.includes('behavioural')) list.push('psychiatry');
  if (lower.includes('physical medicine') || lower.includes('physiotherap') || lower.includes('rehab') || lower.includes('rhabilitation')) list.push('physical-medicine');
  if (lower.includes('rheumat') && list.length === 0) list.push('medicine');

  return Array.from(new Set(list));
}

// Known department keywords that sometimes appear in trailing parentheses in Narayangonj CSV rows
const DEPT_PAREN_REGEX = /(medicine|cardiology|surgery|gynae|gynaecology|obstetrics|child|paediatric|pediatric|neuro|ortho|urology|ent|e\.n\.t|skin|dermatology|gastro|hepat|liver|endocrine|diabetes|diabetology|chest|respiratory|nephrology|kidney|eye|ophthalmology|psychiatry|physical medicine|rehab|rhabilitation|oncology|cancer|dentist|dentistry|haematology|hematology|rheumatology|plastic|vascular|thoracic|colorectal|laparoscop|burn|infertility|neonatology|nutrition|diet|pain|anaesthesia|anesthesia|sonolog|radiology|thyroid)/i;

export function cleanDoctorName(rawName, dept = '') {
  let name = (rawName || '').replace(/\s+/g, ' ').trim();
  const issues = [];
  let shiftNote = null;
  let dayNote = null;

  // 1. Strip "No Image Available " prefix
  if (/^No Image Available\s+/i.test(name)) {
    name = name.replace(/^No Image Available\s+/i, '').trim();
    issues.push('stripped_no_image_prefix');
  }

  // 2. Fix punctuation spacing typos like "Asst, Prof." or "Prof.Dr." or "Dr.A.K.M."
  if (/Asst,\s*Prof/i.test(name)) {
    name = name.replace(/Asst,\s*Prof/i, 'Asst. Prof');
    issues.push('fixed_comma_in_title');
  }
  name = name
    .replace(/\b(Prof|Dr|Asst|Asso|Assoc|Professor|Md)\.(?=[A-Za-z])/g, '$1. ')
    .replace(/\s+\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  // 3. Extract shift/tag suffixes in parentheses at end of name
  let changed = true;
  while (changed) {
    changed = false;
    const parenMatch = name.match(/\s*\(([^()]+)\)\s*$/);
    if (parenMatch) {
      const inner = parenMatch[1].trim();
      const innerLower = inner.toLowerCase();
      if (innerLower === 'morning' || innerLower === 'evening') {
        shiftNote = innerLower === 'morning' ? 'Morning shift' : 'Evening shift';
        name = name.slice(0, parenMatch.index).trim();
        issues.push(`extracted_shift_${innerLower}`);
        changed = true;
        continue;
      }
      if (
        innerLower === 'new' ||
        innerLower === 'new patient' ||
        innerLower === 'online'
      ) {
        name = name.slice(0, parenMatch.index).trim();
        issues.push(`stripped_tag_${innerLower.replace(/\s+/g, '_')}`);
        changed = true;
        continue;
      }
      // Strip Narayangonj-style appended department name inside parentheses (but keep personal nicknames like (Fuad), (Rusho), (Forhad))
      const deptLower = (dept || '').toLowerCase();
      if (
        (deptLower && (deptLower.includes(innerLower) || innerLower.includes(deptLower))) ||
        DEPT_PAREN_REGEX.test(inner)
      ) {
        name = name.slice(0, parenMatch.index).trim();
        issues.push('stripped_trailing_department_paren');
        changed = true;
        continue;
      }
    }

    // Trailing "-2" duplicate suffix (e.g. "Prof.Dr.Kazi Abdullah Al-Mamun-2")
    if (/-\d+$/.test(name)) {
      name = name.replace(/-\d+$/, '').trim();
      issues.push('stripped_trailing_number_suffix');
      changed = true;
      continue;
    }

    // Trailing standalone weekday ("... Friday")
    if (/\s+Friday$/i.test(name)) {
      dayNote = 'Friday';
      name = name.replace(/\s+Friday$/i, '').trim();
      issues.push('extracted_trailing_weekday');
      changed = true;
    }
  }

  name = name.replace(/\s+/g, ' ').trim();
  return { cleanName: name, shiftNote, dayNote, issues };
}

export function extractNickname(name) {
  const m = (name || '').match(/\(([A-Za-z][A-Za-z\s.-]{1,20})\)\s*$/);
  if (!m) return null;
  const inner = m[1].trim().toLowerCase();
  if (['retd', 'rtd', 'ret', 'morning', 'evening', 'new', 'online'].includes(inner)) return null;
  return inner;
}

export function hasMilitaryRank(name) {
  return /\b(brig|col|colonel|lt\.?\s*col|maj|major|capt|captain)\b/i.test(name || '');
}

// Normalize a doctor's name to its core identity string (ignoring academic/military honorifics and punctuation)
export function normalizeCoreName(rawName, dept = '') {
  const { cleanName } = cleanDoctorName(rawName, dept);
  let s = cleanName
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ') // strip parenthetical nicknames/Retd for core comparison
    .replace(/[.,'’\-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading honorific / rank tokens repeatedly
  const prefixTokens = new Set([
    'prof', 'professor', 'assoc', 'asso', 'associate', 'asst', 'asstt', 'assistant',
    'dr', 'brig', 'gen', 'general', 'col', 'colonel', 'lt', 'lieutenant',
    'maj', 'major', 'capt', 'captain', 'retd', 'ret', 'rtd',
    'senior', 'sr', 'consultant', 'unit', 'head', 'and', 'mrs', 'ms', 'mr', 'alhaj'
  ]);

  const tokens = s.split(' ').filter(Boolean);
  let start = 0;
  while (start < tokens.length && prefixTokens.has(tokens[start])) {
    start++;
  }

  const coreTokens = tokens.slice(start).map(tok => {
    if (tok === 'mohammad' || tok === 'mohammed' || tok === 'muhammad' || tok === 'mohd' || tok === 'muhammod') {
      return 'md';
    }
    return tok;
  });

  // Merge consecutive single-letter initials like "a k m" -> "akm" and "s m" -> "sm"
  const merged = [];
  let initialBuf = '';
  for (const tok of coreTokens) {
    if (tok.length === 1 && /[a-z]/.test(tok)) {
      initialBuf += tok;
    } else {
      if (initialBuf) {
        merged.push(initialBuf);
        initialBuf = '';
      }
      merged.push(tok);
    }
  }
  if (initialBuf) merged.push(initialBuf);

  return merged.join(' ');
}

function deriveTitleFromName(cleanName) {
  if (/\b(?:Prof\.?|Professor)\b/i.test(cleanName)) {
    if (/\b(?:Asso\.?|Assoc\.?|Associate)\b/i.test(cleanName)) {
      return { titleEn: 'Associate Professor', titleBn: 'সহযোগী অধ্যাপক' };
    }
    if (/\b(?:Asst\.?|Asstt\.?|Assistant)\b/i.test(cleanName)) {
      return { titleEn: 'Assistant Professor', titleBn: 'সহকারী অধ্যাপক' };
    }
    return { titleEn: 'Professor', titleBn: 'অধ্যাপক' };
  }
  if (/\bSenior Consultant\b/i.test(cleanName)) {
    return { titleEn: 'Senior Consultant', titleBn: 'সিনিয়র কনসালট্যান্ট' };
  }
  return { titleEn: 'Doctor', titleBn: 'চিকিৎসক' };
}

function getSpecialtyBuckets(dept, existingSpecialties = []) {
  const fromDept = mapDepartmentToSpecialty(dept || '');
  const combined = new Set([...(existingSpecialties || []), ...fromDept]);
  if (combined.size === 0 && dept) {
    const cleanDept = dept.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    if (cleanDept.includes('dent')) combined.add('dentistry');
    else if (cleanDept.includes('hemat') || cleanDept.includes('haemat')) combined.add('hematology');
    else if (cleanDept.includes('nutrit') || cleanDept.includes('diet')) combined.add('nutrition');
    else if (cleanDept.includes('anaesth') || cleanDept.includes('anesth') || cleanDept.includes('pain')) combined.add('anesthesia');
    else if (cleanDept.includes('radiol') || cleanDept.includes('sonol') || cleanDept.includes('nuclear')) combined.add('radiology');
    else if (cleanDept.includes('critical') || cleanDept.includes('icu')) combined.add('critical-care');
    else if (cleanDept) combined.add(`dept:${cleanDept}`);
  }
  return combined;
}

function specialtiesOverlap(bucketsA, bucketsB) {
  if (bucketsA.size === 0 || bucketsB.size === 0) return false;
  for (const s of bucketsA) {
    if (bucketsB.has(s)) return true;
  }
  return false;
}

function getDoctorDivisions(doctor) {
  const divs = new Set();
  for (const ch of (doctor.chambers || [])) {
    if (ch.division) divs.add(ch.division.toLowerCase());
  }
  if (divs.size === 0 && doctor.currentWorkplaceEn) {
    const wp = doctor.currentWorkplaceEn.toLowerCase();
    if (/(dhanmondi|badda|shantinagar|mirpur|shyamoli|uttara|savar|gazipur|narayang|english road|dhaka|labaid|ibn sina)/.test(wp)) {
      divs.add('dhaka');
    } else if (wp.includes('barisal')) divs.add('barisal');
    else if (wp.includes('bogura') || wp.includes('rajshahi')) divs.add('rajshahi');
    else if (wp.includes('rangpur') || wp.includes('dinajpur') || wp.includes('kurigram')) divs.add('rangpur');
    else if (wp.includes('kushtia')) divs.add('khulna');
    else if (wp.includes('noakhali')) divs.add('chittagong');
    else if (wp.includes('mymensingh')) divs.add('mymensingh');
  }
  return divs;
}

// Weekday helpers for Ibn Sina schedule parsing
const ALL_DAYS = [
  { en: 'Saturday', bn: 'শনিবার', aliases: ['saturday', 'satarday', 'sat'] },
  { en: 'Sunday', bn: 'রবিবার', aliases: ['sunday', 'sun'] },
  { en: 'Monday', bn: 'সোমবার', aliases: ['monday', 'mon'] },
  { en: 'Tuesday', bn: 'মঙ্গলবার', aliases: ['tuesday', 'tues', 'tue'] },
  { en: 'Wednesday', bn: 'বুধবার', aliases: ['wednesday', 'wed'] },
  { en: 'Thursday', bn: 'বৃহস্পতিবার', aliases: ['thursday', 'thusday', 'thurs', 'thu'] },
  { en: 'Friday', bn: 'শুক্রবার', aliases: ['friday', 'friady', 'fri'] }
];

function extractMentionedDays(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const found = [];

  // Check range expressions like "Saturday to Wednesday" or "Sat to Thu"
  const rangeMatch = lower.match(/\b(sat(?:urday|arday)?|sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday|sday)?|fri(?:day|ady)?)\s*(?:to|-)\s*(sat(?:urday|arday)?|sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday|sday)?|fri(?:day|ady)?)\b/i);
  if (rangeMatch) {
    const startIdx = ALL_DAYS.findIndex(d => d.aliases.includes(rangeMatch[1].toLowerCase()));
    const endIdx = ALL_DAYS.findIndex(d => d.aliases.includes(rangeMatch[2].toLowerCase()));
    if (startIdx >= 0 && endIdx >= 0) {
      let idx = startIdx;
      for (let step = 0; step < 7; step++) {
        found.push(ALL_DAYS[idx].en);
        if (idx === endIdx) break;
        idx = (idx + 1) % 7;
      }
      return Array.from(new Set(found));
    }
  }

  for (const day of ALL_DAYS) {
    for (const alias of day.aliases) {
      const re = new RegExp(`\\b${alias}\\b`, 'i');
      if (re.test(lower)) {
        found.push(day.en);
        break;
      }
    }
  }
  return Array.from(new Set(found));
}

function normalizeOffDayText(raw) {
  if (!raw) return { text: null, corrupted: false, noOffDay: false };
  const trimmed = raw.replace(/\\+r\\+n|\r\n|\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!trimmed) return { text: null, corrupted: false, noOffDay: false };

  const lower = trimmed.toLowerCase();
  if (lower === 'none' || lower === 'na' || lower === 'n/a' || lower === 'no' || lower === 'no off day') {
    return { text: trimmed === 'None' ? 'None (Open all week)' : trimmed, corrupted: false, noOffDay: true };
  }

  const fixed = trimmed
    .replace(/\bSatarday\b/gi, 'Saturday')
    .replace(/\bFRIADY\b/gi, 'Friday')
    .replace(/\bThusday\b/gi, 'Thursday');

  const days = extractMentionedDays(fixed);
  if (days.length === 0 && !/holiday|closed|every/i.test(fixed)) {
    // Corrupted single-character or garbage value like "F", "h", "J", "a", "K"
    return { text: null, corrupted: true, noOffDay: false };
  }

  return { text: fixed, corrupted: false, noOffDay: false };
}

function parseTimeTo24h(hourStr, minStr, ampm) {
  let h = parseInt(hourStr, 10);
  const m = minStr ? parseInt(minStr, 10) : 0;
  if (Number.isNaN(h) || Number.isNaN(m) || h < 1 || h > 12 || m < 0 || m > 59) return null;
  const period = ampm.toUpperCase();
  if (period === 'PM' && h !== 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseIbnSinaSchedule(chamberId, rawTime, rawDaysAvailable, rawOffDay) {
  const cleanedTimeRaw = (rawTime || '')
    .replace(/\\+r\\+n|\r\n|\n/g, '; ')
    .replace(/\s*;\s*/g, '; ')
    .replace(/;\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const offDayInfo = normalizeOffDayText(rawOffDay);

  let daysAvailableText = (rawDaysAvailable || '').trim();
  if (!daysAvailableText || /^not specified; see off day$/i.test(daysAvailableText)) {
    daysAvailableText = null;
  }

  // Detect corrupted sitting time values (e.g. "F", "h", "J.j", "a", "M")
  if (!cleanedTimeRaw || !/\d/.test(cleanedTimeRaw)) {
    const isCorrupted = Boolean(cleanedTimeRaw);
    return {
      sittingTimeText: null,
      daysAvailableText,
      offDayText: offDayInfo.text,
      schedules: [],
      corruptedTime: isCorrupted,
      corruptedOffDay: offDayInfo.corrupted,
      anomalousRange: false
    };
  }

  // Normalize display formatting of sittingTimeText without inventing anything
  const displayTimeText = cleanedTimeRaw
    .replace(/\s*-{2,}\s*/g, ' - ')
    .replace(/(\d)\.(\d{2})/g, '$1:$2')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract all time ranges in the text
  const rangeRegex = /(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)\s*(?:-|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)/gi;
  const ranges = [];
  let m;
  while ((m = rangeRegex.exec(displayTimeText)) !== null) {
    const start24 = parseTimeTo24h(m[1], m[2], m[3]);
    const end24 = parseTimeTo24h(m[4], m[5], m[6]);
    if (start24 && end24) {
      ranges.push({ startTime: start24, endTime: end24, raw: m[0] });
    }
  }

  // Detect anomalous equal start/end range like "3:00 PM -- 3:00 PM"
  if (ranges.length === 1 && ranges[0].startTime === ranges[0].endTime) {
    return {
      sittingTimeText: displayTimeText,
      daysAvailableText,
      offDayText: offDayInfo.text,
      schedules: [],
      corruptedTime: false,
      corruptedOffDay: offDayInfo.corrupted,
      anomalousRange: true
    };
  }

  const schedules = [];
  // Generate structured Schedule entries ONLY when unambiguous (single range, or simple "and" two-slot daily schedule)
  const hasPerBandDays = displayTimeText.includes(';') || /\bonly\b/i.test(displayTimeText);

  if (!hasPerBandDays && ranges.length >= 1 && ranges.length <= 2) {
    const explicitDaysInTime = extractMentionedDays(displayTimeText);
    const offDays = offDayInfo.noOffDay ? [] : extractMentionedDays(offDayInfo.text || '');

    let activeDayNames = [];
    if (explicitDaysInTime.length > 0) {
      activeDayNames = explicitDaysInTime;
    } else if (offDayInfo.noOffDay) {
      activeDayNames = ALL_DAYS.map(d => d.en);
    } else if (offDays.length > 0 && offDays.length < 7) {
      activeDayNames = ALL_DAYS.map(d => d.en).filter(d => !offDays.includes(d));
    }

    let idx = 0;
    for (const dayName of activeDayNames) {
      const dayMeta = ALL_DAYS.find(d => d.en === dayName);
      if (!dayMeta) continue;
      for (const r of ranges) {
        if (r.startTime === r.endTime) continue;
        schedules.push({
          id: `${chamberId}-sch-${idx++}`,
          chamberId,
          dayOfWeek: dayMeta.en,
          dayOfWeekBn: dayMeta.bn,
          startTime: r.startTime,
          endTime: r.endTime,
          maxPatientsPerSession: 20,
          slotDurationMinutes: 15,
          active: true
        });
      }
    }
  }

  return {
    sittingTimeText: displayTimeText,
    daysAvailableText,
    offDayText: offDayInfo.text,
    schedules,
    corruptedTime: false,
    corruptedOffDay: offDayInfo.corrupted,
    anomalousRange: false
  };
}

function splitIbnSinaHospitalAndNotice(rawHospital) {
  const text = (rawHospital || '').replace(/\s+/g, ' ').trim();
  const marker = 'This schedule is based on normal doctor clinic hours.';
  const idx = text.indexOf(marker);
  if (idx >= 0) {
    return {
      hospitalName: text.slice(0, idx).trim() || 'Ibn Sina Diagnostic & Imaging Center, Dhanmondi',
      scheduleNotice: text.slice(idx).trim()
    };
  }
  return {
    hospitalName: text || 'Ibn Sina Diagnostic & Imaging Center, Dhanmondi',
    scheduleNotice: null
  };
}

function formatAppointmentPhone(raw) {
  if (!raw) return '';
  return raw
    .split(',')
    .map(p => p.trim())
    .filter(Boolean)
    .join(', ');
}

function addSourceProvenance(doctor, sourceName) {
  if (!doctor.source) {
    doctor.source = sourceName;
  }
  if (!Array.isArray(doctor.sources)) {
    doctor.sources = doctor.source ? [doctor.source] : [];
  }
  if (!doctor.sources.includes(sourceName)) {
    doctor.sources.push(sourceName);
  }
}

function mergeDepartmentIfMissing(doctor, incomingDept) {
  if (!incomingDept) return false;
  const trimmed = incomingDept.trim();
  if (!trimmed) return false;

  let changed = false;
  if (!doctor.department) {
    doctor.department = trimmed;
    changed = true;
  } else {
    const existingParts = doctor.department.split(',').map(s => s.trim().toLowerCase());
    if (!existingParts.includes(trimmed.toLowerCase()) && !doctor.department.toLowerCase().includes(trimmed.toLowerCase())) {
      doctor.department = `${doctor.department}, ${trimmed}`;
      changed = true;
    }
  }

  const newSpecs = mapDepartmentToSpecialty(trimmed);
  if (newSpecs.length > 0) {
    const merged = Array.from(new Set([...(doctor.specialties || []), ...newSpecs]));
    if (merged.length !== (doctor.specialties || []).length) {
      doctor.specialties = merged;
      doctor.specialtyIds = merged;
      changed = true;
    }
  }
  return changed;
}

function buildChamberForFacility({
  chamberId,
  doctorId,
  facility,
  sittingTimeText = null,
  daysAvailableText = null,
  offDayText = null,
  appointmentInfo = null,
  scheduleNotice = null,
  schedules = [],
  source
}) {
  return {
    id: chamberId,
    doctorId,
    facilityId: facility.id,
    facilityNameEn: facility.nameEn,
    facilityNameBn: facility.nameBn,
    chamberNameEn: facility.nameEn,
    chamberNameBn: facility.nameBn,
    addressEn: facility.addressEn || '',
    addressBn: facility.addressBn || '',
    division: facility.division || '',
    district: facility.district || '',
    area: facility.area || '',
    latitude: facility.latitude ?? null,
    longitude: facility.longitude ?? null,
    locationVerified: Boolean(facility.locationVerified),
    consultationFee: null,
    followUpFee: null,
    bookingPhone: appointmentInfo || facility.phone || '',
    roomNumber: '',
    schedules,
    sittingTimeText,
    daysAvailableText,
    offDayText,
    appointmentInfo,
    scheduleNotice,
    source,
    lastVerifiedDate: new Date().toISOString().split('T')[0]
  };
}

function resolveCsvPath(sourceDef) {
  if (fs.existsSync(sourceDef.filePath)) return sourceDef.filePath;
  if (fs.existsSync(sourceDef.fallbackPath)) return sourceDef.fallbackPath;
  return null;
}

export function runUnifiedCsvImport({ dryRun = false } = {}) {
  if (!fs.existsSync(DB_FILE)) {
    throw new Error(`Primary database file not found: ${DB_FILE}`);
  }

  const dbData = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));

  const beforeStats = {
    doctors: dbData.doctors.length,
    facilities: dbData.facilities.length,
    chambers: dbData.doctors.reduce((acc, d) => acc + (d.chambers ? d.chambers.length : 0), 0),
    users: (dbData.users || []).length,
    appointments: (dbData.appointments || []).length
  };

  // Ensure required facilities exist without touching existing fac-1..fac-21
  const facilitiesById = new Map();
  for (const f of dbData.facilities) {
    facilitiesById.set(f.id, f);
  }

  let newFacilitiesAdded = 0;

  let continentalFac = dbData.facilities.find(
    f => f.id === 'fac-22' || f.nameEn.toLowerCase() === 'continental'
  );
  if (!continentalFac) {
    continentalFac = {
      id: 'fac-22',
      nameEn: 'Continental',
      nameBn: 'কন্টিনেন্টাল',
      type: 'Hospital',
      division: '',
      district: '',
      area: '',
      addressEn: '',
      addressBn: '',
      latitude: null,
      longitude: null,
      locationVerified: false,
      phone: '',
      email: '',
      doctorCount: 0,
      descriptionEn: 'Specialist doctor chambers listed under Continental.',
      descriptionBn: 'কন্টিনেন্টাল-এর তালিকাভুক্ত বিশেষজ্ঞ ডাক্তারদের চেম্বার।'
    };
    dbData.facilities.push(continentalFac);
    facilitiesById.set(continentalFac.id, continentalFac);
    newFacilitiesAdded++;
  }

  let ibnSinaFac = dbData.facilities.find(
    f => f.id === 'fac-23' || f.nameEn.toLowerCase().includes('ibn sina diagnostic & imaging center, dhanmondi')
  );
  if (!ibnSinaFac) {
    ibnSinaFac = {
      id: 'fac-23',
      nameEn: 'Ibn Sina Diagnostic & Imaging Center, Dhanmondi',
      nameBn: 'ইবনে সিনা ডায়াগনস্টিক অ্যান্ড ইমেজিং সেন্টার, ধানমন্ডি',
      type: 'Diagnostic Center',
      division: 'dhaka',
      district: 'dhaka-city',
      area: 'Dhanmondi',
      addressEn: 'Dhanmondi, Dhaka',
      addressBn: 'ধানমন্ডি, ঢাকা',
      latitude: null,
      longitude: null,
      locationVerified: false,
      phone: '10615, +88 09610010615',
      email: '',
      doctorCount: 0,
      descriptionEn: 'Diagnostic, imaging, and specialist consultation services in Dhanmondi, Dhaka.',
      descriptionBn: 'ধানমন্ডি, ঢাকায় ডায়াগনস্টিক, ইমেজিং এবং বিশেষজ্ঞ ডাক্তারদের পরামর্শ সেবা।'
    };
    dbData.facilities.push(ibnSinaFac);
    facilitiesById.set(ibnSinaFac.id, ibnSinaFac);
    newFacilitiesAdded++;
  }

  // Index existing doctors by normalized core name for fast safe lookup
  const coreNameIndex = new Map();
  function indexDoctor(doc) {
    const core = normalizeCoreName(doc.nameEn, doc.department);
    if (!core) return;
    if (!coreNameIndex.has(core)) coreNameIndex.set(core, []);
    const arr = coreNameIndex.get(core);
    if (!arr.includes(doc)) arr.push(doc);
  }
  for (const d of dbData.doctors) {
    indexDoctor(d);
  }

  // Determine next counters for newly created IDs (never touching existing IDs)
  let maxPopCleanNum = 0;
  let maxContNum = 0;
  let maxIbnSinaNum = 0;
  for (const d of dbData.doctors) {
    let m;
    if ((m = d.id.match(/^doc-pop-(\d+)$/))) {
      maxPopCleanNum = Math.max(maxPopCleanNum, parseInt(m[1], 10));
    } else if ((m = d.id.match(/^doc-cont-(\d+)$/))) {
      maxContNum = Math.max(maxContNum, parseInt(m[1], 10));
    } else if ((m = d.id.match(/^doc-ibnsina-(\d+)$/))) {
      maxIbnSinaNum = Math.max(maxIbnSinaNum, parseInt(m[1], 10));
    }
  }

  const report = {
    beforeStats,
    newFacilitiesAdded,
    perFile: {},
    ambiguousRecords: [],
    corruptedScheduleRows: [],
    cleaningCounts: {}
  };

  function recordCleaning(issue) {
    report.cleaningCounts[issue] = (report.cleaningCounts[issue] || 0) + 1;
  }

  function findBestMatch(cleanName, dept, facility, sourceFilename) {
    const core = normalizeCoreName(cleanName, dept);
    const candidates = coreNameIndex.get(core) || [];
    if (candidates.length === 0) return { match: null, reason: 'none' };

    const incomingSpecs = getSpecialtyBuckets(dept);
    const incomingNickname = extractNickname(cleanName);
    const incomingMilitary = hasMilitaryRank(cleanName);
    const incomingDiv = (facility.division || '').toLowerCase();

    // Priority 1: Same doctor already linked to THIS exact facility
    const sameFacilityCandidate = candidates.find(d => {
      if (facility.id === continentalFac.id && d.id.startsWith('doc-cont-')) return true;
      return (d.chambers || []).some(c => c.facilityId === facility.id);
    });
    if (sameFacilityCandidate) {
      return { match: sameFacilityCandidate, reason: 'same_facility' };
    }

    // Priority 2: Cross-facility match (must have overlapping specialty + compatible region + no nickname/rank contradiction)
    for (const cand of candidates) {
      const candSpecs = getSpecialtyBuckets(cand.department, cand.specialties);
      const specOverlap = specialtiesOverlap(incomingSpecs, candSpecs);

      if (!specOverlap) {
        report.ambiguousRecords.push({
          type: 'same_name_different_specialty',
          source: sourceFilename,
          incomingName: cleanName,
          incomingDept: dept,
          incomingFacility: facility.nameEn,
          existingDoctorId: cand.id,
          existingName: cand.nameEn,
          existingDept: cand.department,
          action: 'kept_separate'
        });
        continue;
      }

      const candNickname = extractNickname(cand.nameEn);
      if (incomingNickname && candNickname && incomingNickname !== candNickname) {
        report.ambiguousRecords.push({
          type: 'different_nickname',
          source: sourceFilename,
          incomingName: cleanName,
          incomingDept: dept,
          incomingFacility: facility.nameEn,
          existingDoctorId: cand.id,
          existingName: cand.nameEn,
          existingDept: cand.department,
          action: 'kept_separate'
        });
        continue;
      }

      const candDivs = getDoctorDivisions(cand);
      const regionCompatible =
        !incomingDiv ||
        candDivs.size === 0 ||
        candDivs.has(incomingDiv);

      if (!regionCompatible) {
        report.ambiguousRecords.push({
          type: 'same_name_same_specialty_different_region',
          source: sourceFilename,
          incomingName: cleanName,
          incomingDept: dept,
          incomingFacility: facility.nameEn,
          existingDoctorId: cand.id,
          existingName: cand.nameEn,
          existingDept: cand.department,
          existingRegions: Array.from(candDivs),
          action: 'kept_separate'
        });
        continue;
      }

      // Guard military-rank mismatch across different facilities if rank is completely different
      const candMilitary = hasMilitaryRank(cand.nameEn);
      if (incomingMilitary !== candMilitary && sourceFilename === CSV_SOURCES.ibnSina.filename && candDivs.size > 0 && !candDivs.has('dhaka')) {
        report.ambiguousRecords.push({
          type: 'military_rank_mismatch',
          source: sourceFilename,
          incomingName: cleanName,
          incomingDept: dept,
          incomingFacility: facility.nameEn,
          existingDoctorId: cand.id,
          existingName: cand.nameEn,
          existingDept: cand.department,
          action: 'kept_separate'
        });
        continue;
      }

      return { match: cand, reason: 'cross_facility_match' };
    }

    return { match: null, reason: 'no_safe_match' };
  }

  function appendChamberToDoctor(doctor, facility, chamberParams) {
    if (!Array.isArray(doctor.chambers)) doctor.chambers = [];
    const existingChamber = doctor.chambers.find(c => c.facilityId === facility.id);

    if (existingChamber) {
      let chamberUpdated = false;
      // Merge shift note or sitting time if chamber currently has none or missing a shift
      if (chamberParams.sittingTimeText) {
        if (!existingChamber.sittingTimeText) {
          existingChamber.sittingTimeText = chamberParams.sittingTimeText;
          chamberUpdated = true;
        } else if (!existingChamber.sittingTimeText.toLowerCase().includes(chamberParams.sittingTimeText.toLowerCase())) {
          existingChamber.sittingTimeText = `${existingChamber.sittingTimeText}; ${chamberParams.sittingTimeText}`;
          chamberUpdated = true;
        }
      }
      if (chamberParams.daysAvailableText && !existingChamber.daysAvailableText) {
        existingChamber.daysAvailableText = chamberParams.daysAvailableText;
        chamberUpdated = true;
      }
      if (chamberParams.offDayText && !existingChamber.offDayText) {
        existingChamber.offDayText = chamberParams.offDayText;
        chamberUpdated = true;
      }
      if (chamberParams.appointmentInfo && !existingChamber.appointmentInfo) {
        existingChamber.appointmentInfo = chamberParams.appointmentInfo;
        if (!existingChamber.bookingPhone) existingChamber.bookingPhone = chamberParams.appointmentInfo;
        chamberUpdated = true;
      }
      if (chamberParams.scheduleNotice && !existingChamber.scheduleNotice) {
        existingChamber.scheduleNotice = chamberParams.scheduleNotice;
        chamberUpdated = true;
      }
      if ((!existingChamber.schedules || existingChamber.schedules.length === 0) && chamberParams.schedules && chamberParams.schedules.length > 0) {
        existingChamber.schedules = chamberParams.schedules.map((s, idx) => ({
          ...s,
          id: `${existingChamber.id}-sch-${idx}`,
          chamberId: existingChamber.id
        }));
        chamberUpdated = true;
      }
      return { added: false, updated: chamberUpdated };
    }

    const nextIdx = doctor.chambers.length + 1;
    const chamberId = `ch-${doctor.id}-${nextIdx}`;
    const schedules = (chamberParams.schedules || []).map((s, idx) => ({
      ...s,
      id: `${chamberId}-sch-${idx}`,
      chamberId
    }));

    const newChamber = buildChamberForFacility({
      chamberId,
      doctorId: doctor.id,
      facility,
      sittingTimeText: chamberParams.sittingTimeText || null,
      daysAvailableText: chamberParams.daysAvailableText || null,
      offDayText: chamberParams.offDayText || null,
      appointmentInfo: chamberParams.appointmentInfo || null,
      scheduleNotice: chamberParams.scheduleNotice || null,
      schedules,
      source: chamberParams.source
    });

    doctor.chambers.push(newChamber);
    return { added: true, updated: false };
  }

  // =========================================================================
  // DATASET 1: continental_doctors.csv
  // Process first so existing doc-cont-* records get their Continental chamber
  // attached before cross-facility linking with Popular / Ibn Sina!
  // =========================================================================
  {
    const src = CSV_SOURCES.continental;
    const csvPath = resolveCsvPath(src);
    const stats = {
      filename: src.filename,
      rawRows: 0,
      skippedBlankRows: 0,
      newDoctorsAdded: 0,
      existingDoctorsMatched: 0,
      chambersAdded: 0,
      departmentsConsolidated: 0
    };

    if (csvPath) {
      const rows = parseCsv(fs.readFileSync(csvPath, 'utf-8')).slice(1);
      stats.rawRows = rows.length;

      for (const row of rows) {
        const rawName = (row[0] || '').trim();
        const dept = (row[1] || '').trim();
        const sittingTime = (row[3] || '').trim() || null;
        const daysAvail = (row[4] || '').trim() || null;
        const onLeave = (row[5] || '').trim();

        if (!rawName) {
          stats.skippedBlankRows++;
          continue;
        }

        const { cleanName, shiftNote, dayNote, issues } = cleanDoctorName(rawName, dept);
        for (const iss of issues) recordCleaning(iss);

        const { match } = findBestMatch(cleanName, dept, continentalFac, src.filename);

        if (match) {
          stats.existingDoctorsMatched++;
          addSourceProvenance(match, src.filename);
          if (mergeDepartmentIfMissing(match, dept)) {
            stats.departmentsConsolidated++;
          }
          if (onLeave && onLeave.toLowerCase() !== 'no' && !match.onLeave) {
            match.onLeave = onLeave;
          }
          const chRes = appendChamberToDoctor(match, continentalFac, {
            sittingTimeText: sittingTime || shiftNote || null,
            daysAvailableText: daysAvail || dayNote || null,
            source: src.filename
          });
          if (chRes.added) stats.chambersAdded++;
        } else {
          maxContNum++;
          const newId = `doc-cont-${maxContNum}`;
          const specialtySlugs = mapDepartmentToSpecialty(dept);
          const { titleEn, titleBn } = deriveTitleFromName(cleanName);
          const chamber = buildChamberForFacility({
            chamberId: `ch-${newId}-1`,
            doctorId: newId,
            facility: continentalFac,
            sittingTimeText: sittingTime || shiftNote || null,
            daysAvailableText: daysAvail || dayNote || null,
            source: src.filename
          });

          const newDoc = {
            id: newId,
            nameEn: cleanName,
            nameBn: transliterateOrTranslateName(cleanName),
            titleEn,
            titleBn,
            degreesEn: '',
            degreesBn: '',
            currentWorkplaceEn: continentalFac.nameEn,
            currentWorkplaceBn: continentalFac.nameBn,
            bmdcRegNo: '',
            experienceYears: 0,
            verifiedStatus: 'unverified',
            bmdcVerified: false,
            scheduleVerified: false,
            lastVerifiedDate: new Date().toISOString().split('T')[0],
            avatarUrl: '',
            gender: 'other',
            onLeave: onLeave && onLeave.toLowerCase() !== 'no' ? onLeave : null,
            department: dept,
            specialties: specialtySlugs,
            specialtyIds: specialtySlugs,
            chambers: [chamber],
            source: src.filename,
            sources: [src.filename],
            createdAt: new Date().toISOString()
          };

          dbData.doctors.push(newDoc);
          indexDoctor(newDoc);
          stats.newDoctorsAdded++;
          stats.chambersAdded++;
        }
      }
    }
    report.perFile.continental = stats;
  }

  // =========================================================================
  // DATASET 2: doctors_clean.csv (999 rows across 21 Popular Diagnostic branches)
  // =========================================================================
  {
    const src = CSV_SOURCES.doctorsClean;
    const csvPath = resolveCsvPath(src);
    const stats = {
      filename: src.filename,
      rawRows: 0,
      skippedBlankRows: 0,
      newDoctorsAdded: 0,
      existingDoctorsMatched: 0,
      chambersAdded: 0,
      multiChamberLinksCreated: 0,
      departmentsConsolidated: 0
    };

    if (csvPath) {
      const rows = parseCsv(fs.readFileSync(csvPath, 'utf-8')).slice(1);
      stats.rawRows = rows.length;

      for (const row of rows) {
        const rawName = (row[0] || '').trim();
        const dept = (row[1] || '').trim();
        const hospitalStr = (row[2] || '').trim();
        const sittingTime = (row[3] || '').trim() || null;
        const daysAvail = (row[4] || '').trim() || null;
        const onLeave = (row[5] || '').trim();

        if (!rawName) {
          stats.skippedBlankRows++;
          continue;
        }

        const { cleanName, shiftNote, dayNote, issues } = cleanDoctorName(rawName, dept);
        for (const iss of issues) recordCleaning(iss);

        const facId = POPULAR_BRANCH_TO_FACILITY_ID[hospitalStr];
        const facility = (facId && facilitiesById.get(facId)) ||
          dbData.facilities.find(f => f.nameEn.toLowerCase().includes(hospitalStr.toLowerCase()));

        if (!facility) {
          report.ambiguousRecords.push({
            type: 'unknown_facility',
            source: src.filename,
            incomingName: cleanName,
            incomingHospital: hospitalStr,
            action: 'skipped'
          });
          continue;
        }

        const { match, reason } = findBestMatch(cleanName, dept, facility, src.filename);

        if (match) {
          stats.existingDoctorsMatched++;
          addSourceProvenance(match, src.filename);
          if (mergeDepartmentIfMissing(match, dept)) {
            stats.departmentsConsolidated++;
          }
          if (onLeave && onLeave.toLowerCase() !== 'no' && !match.onLeave) {
            match.onLeave = onLeave;
          }
          const chRes = appendChamberToDoctor(match, facility, {
            sittingTimeText: sittingTime || shiftNote || null,
            daysAvailableText: daysAvail || dayNote || null,
            source: src.filename
          });
          if (chRes.added) {
            stats.chambersAdded++;
            if (reason === 'cross_facility_match' || match.chambers.length > 1) {
              stats.multiChamberLinksCreated++;
            }
          }
        } else {
          maxPopCleanNum++;
          const newId = `doc-pop-${maxPopCleanNum}`;
          const specialtySlugs = mapDepartmentToSpecialty(dept);
          const { titleEn, titleBn } = deriveTitleFromName(cleanName);
          const chamber = buildChamberForFacility({
            chamberId: `ch-${newId}-1`,
            doctorId: newId,
            facility,
            sittingTimeText: sittingTime || shiftNote || null,
            daysAvailableText: daysAvail || dayNote || null,
            source: src.filename
          });

          const newDoc = {
            id: newId,
            nameEn: cleanName,
            nameBn: transliterateOrTranslateName(cleanName),
            titleEn,
            titleBn,
            degreesEn: '',
            degreesBn: '',
            currentWorkplaceEn: facility.nameEn,
            currentWorkplaceBn: facility.nameBn,
            bmdcRegNo: '',
            experienceYears: 0,
            verifiedStatus: 'unverified',
            bmdcVerified: false,
            scheduleVerified: false,
            lastVerifiedDate: new Date().toISOString().split('T')[0],
            avatarUrl: '',
            gender: 'other',
            onLeave: onLeave && onLeave.toLowerCase() !== 'no' ? onLeave : null,
            department: dept,
            specialties: specialtySlugs,
            specialtyIds: specialtySlugs,
            chambers: [chamber],
            source: src.filename,
            sources: [src.filename],
            createdAt: new Date().toISOString()
          };

          dbData.doctors.push(newDoc);
          indexDoctor(newDoc);
          stats.newDoctorsAdded++;
          stats.chambersAdded++;
        }
      }
    }
    report.perFile.doctorsClean = stats;
  }

  // =========================================================================
  // DATASET 3: Ibn Sina Diagnostic & Imaging Center, Dhanmondi_.csv
  // =========================================================================
  {
    const src = CSV_SOURCES.ibnSina;
    const csvPath = resolveCsvPath(src);
    const stats = {
      filename: src.filename,
      rawRows: 0,
      skippedBlankHeaderRows: 0,
      populatedRows: 0,
      newDoctorsAdded: 0,
      existingDoctorsMatched: 0,
      chambersAdded: 0,
      multiChamberLinksCreated: 0,
      structuredSchedulesCreated: 0,
      corruptedScheduleRows: 0
    };

    if (csvPath) {
      const rows = parseCsv(fs.readFileSync(csvPath, 'utf-8')).slice(1);
      stats.rawRows = rows.length;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const colDoctor = (row[0] || '').trim();
        const colName = (row[1] || '').trim();
        const dept = (row[2] || '').trim();
        const rawHospital = (row[3] || '').trim();
        const rawTime = (row[4] || '').trim();
        const rawDaysAvail = (row[5] || '').trim();
        const rawOffDay = (row[6] || '').trim();
        const rawAppointment = (row[7] || '').trim();

        // Skip leading blank header-repeat rows (Doctor & Name populated, all detail columns empty)
        if (!dept && !rawHospital && !rawTime && !rawDaysAvail && !rawOffDay && !rawAppointment) {
          stats.skippedBlankHeaderRows++;
          continue;
        }

        stats.populatedRows++;
        const rawName = colName || colDoctor;
        if (!rawName) continue;

        const { cleanName, issues } = cleanDoctorName(rawName, dept);
        for (const iss of issues) recordCleaning(iss);

        const { scheduleNotice } = splitIbnSinaHospitalAndNotice(rawHospital);
        const appointmentInfo = formatAppointmentPhone(rawAppointment);
        const tempChamberId = `ch-ibnsina-tmp-${i}`;
        const parsedSched = parseIbnSinaSchedule(tempChamberId, rawTime, rawDaysAvail, rawOffDay);

        if (parsedSched.corruptedTime || parsedSched.corruptedOffDay) {
          stats.corruptedScheduleRows++;
          report.corruptedScheduleRows.push({
            source: src.filename,
            doctorName: cleanName,
            rawSittingTime: rawTime,
            rawOffDay: rawOffDay,
            action: 'set_null_to_avoid_garbage'
          });
        }
        if (parsedSched.anomalousRange) {
          report.ambiguousRecords.push({
            type: 'anomalous_time_range',
            source: src.filename,
            incomingName: cleanName,
            rawSittingTime: rawTime,
            rawOffDay: rawOffDay,
            action: 'preserved_raw_text_without_structured_slots'
          });
        }

        const { match, reason } = findBestMatch(cleanName, dept, ibnSinaFac, src.filename);

        if (match) {
          stats.existingDoctorsMatched++;
          addSourceProvenance(match, src.filename);
          mergeDepartmentIfMissing(match, dept);

          const chRes = appendChamberToDoctor(match, ibnSinaFac, {
            sittingTimeText: parsedSched.sittingTimeText,
            daysAvailableText: parsedSched.daysAvailableText,
            offDayText: parsedSched.offDayText,
            appointmentInfo,
            scheduleNotice,
            schedules: parsedSched.schedules,
            source: src.filename
          });
          if (chRes.added) {
            stats.chambersAdded++;
            if (parsedSched.schedules.length > 0) stats.structuredSchedulesCreated++;
            if (reason === 'cross_facility_match' || match.chambers.length > 1) {
              stats.multiChamberLinksCreated++;
            }
          }
        } else {
          maxIbnSinaNum++;
          const newId = `doc-ibnsina-${maxIbnSinaNum}`;
          const chamberId = `ch-${newId}-1`;
          const specialtySlugs = mapDepartmentToSpecialty(dept);
          const { titleEn, titleBn } = deriveTitleFromName(cleanName);

          const schedules = parsedSched.schedules.map((s, idx) => ({
            ...s,
            id: `${chamberId}-sch-${idx}`,
            chamberId
          }));
          if (schedules.length > 0) stats.structuredSchedulesCreated++;

          const chamber = buildChamberForFacility({
            chamberId,
            doctorId: newId,
            facility: ibnSinaFac,
            sittingTimeText: parsedSched.sittingTimeText,
            daysAvailableText: parsedSched.daysAvailableText,
            offDayText: parsedSched.offDayText,
            appointmentInfo,
            scheduleNotice,
            schedules,
            source: src.filename
          });

          const newDoc = {
            id: newId,
            nameEn: cleanName,
            nameBn: transliterateOrTranslateName(cleanName),
            titleEn,
            titleBn,
            degreesEn: '',
            degreesBn: '',
            currentWorkplaceEn: ibnSinaFac.nameEn,
            currentWorkplaceBn: ibnSinaFac.nameBn,
            bmdcRegNo: '',
            experienceYears: 0,
            verifiedStatus: 'unverified',
            bmdcVerified: false,
            scheduleVerified: false,
            lastVerifiedDate: new Date().toISOString().split('T')[0],
            avatarUrl: '',
            gender: 'other',
            onLeave: null,
            department: dept,
            specialties: specialtySlugs,
            specialtyIds: specialtySlugs,
            chambers: [chamber],
            source: src.filename,
            sources: [src.filename],
            createdAt: new Date().toISOString()
          };

          dbData.doctors.push(newDoc);
          indexDoctor(newDoc);
          stats.newDoctorsAdded++;
          stats.chambersAdded++;
        }
      }
    }
    report.perFile.ibnSina = stats;
  }

  // Recalculate doctorCount on all facilities and specialties accurately
  for (const fac of dbData.facilities) {
    fac.doctorCount = dbData.doctors.filter(d =>
      (d.chambers || []).some(c => c.facilityId === fac.id)
    ).length;
  }

  for (const spec of dbData.specialties) {
    spec.doctorCount = dbData.doctors.filter(d =>
      (d.specialties || []).includes(spec.id) || (d.specialties || []).includes(spec.slug)
    ).length;
  }

  const afterStats = {
    doctors: dbData.doctors.length,
    facilities: dbData.facilities.length,
    chambers: dbData.doctors.reduce((acc, d) => acc + (d.chambers ? d.chambers.length : 0), 0),
    multiChamberDoctors: dbData.doctors.filter(d => (d.chambers || []).length > 1).length,
    users: (dbData.users || []).length,
    appointments: (dbData.appointments || []).length
  };
  report.afterStats = afterStats;

  if (!dryRun) {
    fs.writeFileSync(DB_FILE, JSON.stringify(dbData, null, 2), 'utf-8');

    if (!fs.existsSync(PUBLIC_DATA_DIR)) {
      fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });
    }

    const publicCatalog = {
      generatedAt: new Date().toISOString(),
      totalDoctors: dbData.doctors.length,
      totalFacilities: dbData.facilities.length,
      totalSpecialties: dbData.specialties.length,
      doctors: dbData.doctors,
      facilities: dbData.facilities,
      specialties: dbData.specialties
    };

    fs.writeFileSync(CATALOG_FILE, JSON.stringify(publicCatalog, null, 2), 'utf-8');

    if (fs.existsSync(PUBLIC_DB_FILE)) {
      fs.unlinkSync(PUBLIC_DB_FILE);
    }
  }

  return report;
}

if (process.argv[1] && process.argv[1].endsWith('import-csv-datasets.js')) {
  const dryRun = process.argv.includes('--dry-run');
  const report = runUnifiedCsvImport({ dryRun });
  console.log(JSON.stringify(report, null, 2));
}
