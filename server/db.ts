import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { 
  Doctor, Facility, Chamber, Schedule, Specialty, Appointment, 
  User, VerificationRecord, InformationReport, AuditLog, ImportJob,
  DoctorSuggestion, Review, DoctorRatingSummary, AppointmentSlotOption, Role
} from '../src/types/index.ts';
import { normalizeBangladeshMobile, type StoredUserRecord } from './auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CSV_FILE = path.join(DATA_DIR, 'popular_diagnostic_doctors.csv');

interface DatabaseSchema {
  users: StoredUserRecord[];
  doctors: Doctor[];
  facilities: Facility[];
  specialties: Specialty[];
  appointments: Appointment[];
  reviews: Review[];
  verificationRecords: VerificationRecord[];
  informationReports: InformationReport[];
  auditLogs: AuditLog[];
  importJobs: ImportJob[];
}

// Bangladesh Popular Diagnostic locations with exact GPS coordinates
const BRANCH_METADATA: Record<string, {
  nameEn: string;
  nameBn: string;
  division: string;
  district: string;
  area: string;
  addressEn: string;
  addressBn: string;
  lat: number;
  lng: number;
  phone: string;
}> = {
  'Popular Diagnostic - Badda': {
    nameEn: 'Popular Diagnostic Centre - Badda Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - বাড্ডা শাখা',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Badda',
    addressEn: 'Cha-90/2, North Badda, Pragati Sarani, Dhaka-1212',
    addressBn: 'চ-৯০/২, উত্তর বাড্ডা, প্রগতি সরণি, ঢাকা-১২১২',
    lat: 23.7845,
    lng: 90.4262,
    phone: '09613787809'
  },
  'Popular Diagnostic - Dhanmondi': {
    nameEn: 'Popular Diagnostic Centre - Dhanmondi Main Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - ধানমন্ডি প্রধান শাখা',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Dhanmondi',
    addressEn: 'House # 16, Road # 2, Dhanmondi R/A, Dhaka-1205',
    addressBn: 'বাড়ি # ১৬, রোড # ২, ধানমন্ডি আ/এ, ঢাকা-১২০৫',
    lat: 23.7431,
    lng: 90.3826,
    phone: '09613787801'
  },
  'Popular Diagnostic - Shantinagar': {
    nameEn: 'Popular Diagnostic Centre - Shantinagar Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - শান্তিনগর শাখা',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Shantinagar',
    addressEn: 'Unit # 1, House # 11, Shantinagar, Dhaka-1217',
    addressBn: 'ইউনিট # ১, বাড়ি # ১১, শান্তিনগর, ঢাকা-১২১৭',
    lat: 23.7388,
    lng: 90.4124,
    phone: '09613787803'
  },
  'Popular Diagnostic - Mirpur': {
    nameEn: 'Popular Diagnostic Centre - Mirpur Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - মিরপুর শাখা',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Mirpur',
    addressEn: 'House # 02, Block # A, Section # 10, Mirpur, Dhaka-1216',
    addressBn: 'বাড়ি # ০২, ব্লক # এ, সেকশন # ১০, মিরপুর, ঢাকা-১২১৬',
    lat: 23.8071,
    lng: 90.3686,
    phone: '09613787807'
  },
  'Popular Diagnostic - Shyamoli': {
    nameEn: 'Popular Diagnostic Centre - Shyamoli Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - শ্যামলী শাখা',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Shyamoli',
    addressEn: 'House # 22/7, Mirpur Road, Shyamoli, Dhaka-1207',
    addressBn: 'বাড়ি # ২২/৭, মিরপুর রোড, শ্যামলী, ঢাকা-১২০৭',
    lat: 23.7725,
    lng: 90.3644,
    phone: '09613787806'
  },
  'Popular Diagnostic - English road': {
    nameEn: 'Popular Diagnostic Centre - English Road Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - ইংলিশ রোড শাখা',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Old Dhaka',
    addressEn: '25, English Road, Ray Shaheb Bazar, Old Dhaka',
    addressBn: '২৫, ইংলিশ রোড, রায় সাহেব বাজার, পুরান ঢাকা',
    lat: 23.7126,
    lng: 90.4082,
    phone: '09613787802'
  },
  'Popular Diagnostic - Uttara Jashim Uddin (Sector-04)': {
    nameEn: 'Popular Diagnostic Centre - Uttara (Sector-04)',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - উত্তরা (সেক্টর-০৪)',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Uttara',
    addressEn: 'House # 25, Road # 7, Sector # 4, Jashim Uddin Avenue, Uttara, Dhaka',
    addressBn: 'বাড়ি # ২৫, রোড # ৭, সেক্টর # ৪, জসিম উদ্দিন এভিনিউ, উত্তরা, ঢাকা',
    lat: 23.8617,
    lng: 90.3986,
    phone: '09613787805'
  },
  'Popular Diagnostic - Uttara (U-2)': {
    nameEn: 'Popular Diagnostic Centre - Uttara (Unit-2)',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - উত্তরা (ইউনিট-২)',
    division: 'dhaka',
    district: 'dhaka-city',
    area: 'Uttara',
    addressEn: 'House # 21, Road # 11, Sector # 6, Uttara, Dhaka',
    addressBn: 'বাড়ি # ২১, রোড # ১১, সেক্টর # ৬, উত্তরা, ঢাকা',
    lat: 23.8745,
    lng: 90.3872,
    phone: '09613787805'
  },
  'Popular Diagnostic - Savar': {
    nameEn: 'Popular Diagnostic Centre - Savar Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - সাভার শাখা',
    division: 'dhaka',
    district: 'savar',
    area: 'Savar Bazar',
    addressEn: 'E/22, Talbagh, Thana Road, Savar, Dhaka',
    addressBn: 'ই/২২, তালবাগ, থানা রোড, সাভার, ঢাকা',
    lat: 23.8447,
    lng: 90.2577,
    phone: '09613787808'
  },
  'Popular Diagnostic - Gazipur': {
    nameEn: 'Popular Diagnostic Centre - Gazipur Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - গাজীপুর শাখা',
    division: 'dhaka',
    district: 'gazipur',
    area: 'Joydebpur',
    addressEn: 'Shibbari More, Joydebpur, Gazipur',
    addressBn: 'শিববাড়ি মোড়, জয়দেবপুর, গাজীপুর',
    lat: 23.9985,
    lng: 90.4225,
    phone: '09613787812'
  },
  'Popular Diagnostic - Narayangonj': {
    nameEn: 'Popular Diagnostic Centre - Narayanganj Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - নারায়ণগঞ্জ শাখা',
    division: 'dhaka',
    district: 'narayanganj',
    area: 'Chashara',
    addressEn: '231/4, B.B. Road, Chashara, Narayanganj',
    addressBn: '২৩১/৪, বি.বি. রোড, চাষাড়া, নারায়ণগঞ্জ',
    lat: 23.6238,
    lng: 90.5000,
    phone: '09613787804'
  },
  'Popular Diagnostic - Barisal': {
    nameEn: 'Popular Diagnostic Centre - Barisal Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - বরিশাল শাখা',
    division: 'barisal',
    district: 'barisal-city',
    area: 'Band Road',
    addressEn: '955/A, Band Road, Kakolimor, Barisal',
    addressBn: '৯৫৫/এ, ব্যান্ড রোড, কাকলী মোড়, বরিশাল',
    lat: 22.7010,
    lng: 90.3535,
    phone: '09613787819'
  },
  'Popular Diagnostic - Bogura': {
    nameEn: 'Popular Diagnostic Centre - Bogura Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - বগুড়া শাখা',
    division: 'rajshahi',
    district: 'bogura',
    area: 'Thanthania',
    addressEn: 'Sherpur Road, Thanthania, Bogura',
    addressBn: 'শেরপুর রোড, বনানী-ঠনঠনিয়া, বগুড়া',
    lat: 24.8465,
    lng: 89.3777,
    phone: '09613787814'
  },
  'Popular Diagnostic - Rajshahi': {
    nameEn: 'Popular Diagnostic Centre - Rajshahi Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - রাজশাহী শাখা',
    division: 'rajshahi',
    district: 'rajshahi-city',
    area: 'Laxmipur',
    addressEn: 'Laxmipur More, Greater Road, Rajshahi',
    addressBn: 'লক্ষ্মীপুর মোড়, গ্রেটার রোড, রাজশাহী',
    lat: 24.3707,
    lng: 88.5835,
    phone: '09613787811'
  },
  'Popular Diagnostic - Rangpur': {
    nameEn: 'Popular Diagnostic Centre - Rangpur Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - রংপুর শাখা',
    division: 'rangpur',
    district: 'rangpur-city',
    area: 'Dhap',
    addressEn: 'Jail Road, Dhap, Rangpur',
    addressBn: 'জেল রোড, ধাপ, রংপুর',
    lat: 25.7558,
    lng: 89.2372,
    phone: '09613787813'
  },
  'Popular Diagnostic - Rangpur (U-2)': {
    nameEn: 'Popular Diagnostic Centre - Rangpur (Unit-2)',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - রংপুর (ইউনিট-২)',
    division: 'rangpur',
    district: 'rangpur-city',
    area: 'Dhap',
    addressEn: 'Medical East Gate, Dhap, Rangpur',
    addressBn: 'মেডিকেল পূর্ব গেট, ধাপ, রংপুর',
    lat: 25.7580,
    lng: 89.2350,
    phone: '09613787813'
  },
  'Popular Diagnostic - Dinajpur': {
    nameEn: 'Popular Diagnostic Centre - Dinajpur Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - দিনাজপুর শাখা',
    division: 'rangpur',
    district: 'dinajpur',
    area: 'Goneshtola',
    addressEn: 'Hospital Road, Goneshtola, Dinajpur',
    addressBn: 'হাসপাতাল রোড, গণেশতলা, দিনাজপুর',
    lat: 25.6279,
    lng: 88.6332,
    phone: '09613787815'
  },
  'Popular Diagnostic - Kushtia': {
    nameEn: 'Popular Diagnostic Centre - Kushtia Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - কুষ্টিয়া শাখা',
    division: 'khulna',
    district: 'kushtia',
    area: 'Sir Iqbal Road',
    addressEn: 'Sir Iqbal Road, Millpara, Kushtia',
    addressBn: 'স্যার ইকবাল রোড, মিলপাড়া, কুষ্টিয়া',
    lat: 23.9015,
    lng: 89.1205,
    phone: '09613787816'
  },
  'Popular Diagnostic - Noakhali': {
    nameEn: 'Popular Diagnostic Centre - Noakhali Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - নোয়াখালী শাখা',
    division: 'chittagong',
    district: 'noakhali',
    area: 'Maijdee Court',
    addressEn: 'Main Road, Maijdee Court, Noakhali',
    addressBn: 'প্রধান সড়ক, মাইজদী কোর্ট, নোয়াখালী',
    lat: 22.8696,
    lng: 91.0994,
    phone: '09613787817'
  },
  'Popular Diagnostic - Mymensingh': {
    nameEn: 'Popular Diagnostic Centre - Mymensingh Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - ময়মনসিংহ শাখা',
    division: 'mymensingh',
    district: 'mymensingh-city',
    area: 'Charpara',
    addressEn: 'Charpara Medical Road, Mymensingh',
    addressBn: 'চরপাড়া মেডিকেল রোড, ময়মনসিংহ',
    lat: 24.7471,
    lng: 90.4203,
    phone: '09613787818'
  },
  'Popular Diagnostic - Kurigram': {
    nameEn: 'Popular Diagnostic Centre - Kurigram Branch',
    nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার - কুড়িগ্রাম শাখা',
    division: 'rangpur',
    district: 'kurigram',
    area: 'Ghoshpara',
    addressEn: 'Ghoshpara More, Kurigram Sadar, Kurigram',
    addressBn: 'ঘোষপাড়া মোড়, কুড়িগ্রাম সদর, কুড়িগ্রাম',
    lat: 25.8072,
    lng: 89.6369,
    phone: '09613787820'
  }
};

const SPECIALTIES_LIST: Specialty[] = [
  { id: 'cardiology', slug: 'cardiology', nameEn: 'Cardiology', nameBn: 'কার্ডিওলজি (হৃদরোগ)', icon: 'Heart', descriptionEn: 'Heart disease, hypertension, and cardiovascular health', descriptionBn: 'হৃদরোগ, উচ্চ রক্তচাপ ও রক্তনালীজনিত চিকিৎসা' },
  { id: 'chest-medicine', slug: 'chest-medicine', nameEn: 'Chest Medicine', nameBn: 'বক্ষব্যাধি ও অ্যাজমা', icon: 'Lungs', descriptionEn: 'Asthma, tuberculosis, chronic cough, and lung ailments', descriptionBn: 'অ্যাজমা, টিবি, দীর্ঘমেয়াদী কাশি ও ফুসফুসের রোগ' },
  { id: 'pediatrics', slug: 'child-paediatrics', nameEn: 'Child & Paediatrics', nameBn: 'শিশু রোগ বিশেষজ্ঞ', icon: 'Baby', descriptionEn: 'Infant, child and adolescent health and development', descriptionBn: 'নবজাতক, শিশু ও কিশোর স্বাস্থ্য ও রোগ চিকিৎসা' },
  { id: 'gynaecology', slug: 'gynaecology', nameEn: 'Gynaecology & Obstetrics', nameBn: 'স্ত্রীরোগ ও প্রসূতিবিদ্যা', icon: 'HeartHandshake', descriptionEn: "Women's reproductive health, pregnancy, and delivery", descriptionBn: 'নারী প্রজনন স্বাস্থ্য, গর্ভাবস্থা ও প্রসূতি সেবা' },
  { id: 'medicine', slug: 'medicine', nameEn: 'Internal Medicine', nameBn: 'মেডিসিন বিশেষজ্ঞ', icon: 'Stethoscope', descriptionEn: 'Comprehensive adult health, fever, infections, and chronic diseases', descriptionBn: 'জ্বর, ইনফেকশন, দীর্ঘমেয়াদী রোগ ও সাধারণ চিকিৎসা' },
  { id: 'nephrology', slug: 'nephrology', nameEn: 'Nephrology / Kidney', nameBn: 'কিডনি রোগ বিশেষজ্ঞ', icon: 'Activity', descriptionEn: 'Kidney dysfunction, stones, dialysis, and urinary problems', descriptionBn: 'কিডনি সমস্যা, পাথর, ডায়ালাইসিস ও মূত্রনালীর রোগ' },
  { id: 'neurology', slug: 'neurology', nameEn: 'Neurology', nameBn: 'নিউরোলজি (স্নায়ুরোগ)', icon: 'Brain', descriptionEn: 'Stroke, epilepsy, headaches, paralysis, and nerve disorders', descriptionBn: 'স্ট্রোক, মৃগীরোগ, মাথাব্যথা, প্যারালাইসিস ও স্নায়বিক সমস্যা' },
  { id: 'neurosurgery', slug: 'neuro-surgery', nameEn: 'Neurosurgery', nameBn: 'নিউরো সার্জারি', icon: 'Activity', descriptionEn: 'Brain and spine surgical interventions', descriptionBn: 'মস্তিষ্ক ও মেরুদণ্ডের অস্ত্রোপচার' },
  { id: 'orthopaedics', slug: 'orthopaedic-surgery', nameEn: 'Orthopaedic Surgery', nameBn: 'অর্থোপেডিক সার্জারি (হাড় ও জোড়া)', icon: 'Bone', descriptionEn: 'Bone fractures, joint pain, arthritis, and spine care', descriptionBn: 'হাড় ভাঙা, বাত-ব্যথা, জয়েন্ট প্রতিস্থাপন ও স্পাইন চিকিৎসা' },
  { id: 'ent', slug: 'ent', nameEn: 'ENT (Ear, Nose, Throat)', nameBn: 'নাক, কান ও গলা বিশেষজ্ঞ', icon: 'Ear', descriptionEn: 'Ear infections, sinusitis, tonsillitis, hearing, and neck surgery', descriptionBn: 'কানের ইনফেকশন, সাইনাস, টনসিল ও গলার সমস্যা' },
  { id: 'urology', slug: 'urology-surgery', nameEn: 'Urology Surgery', nameBn: 'ইউরোলজি সার্জারি', icon: 'ShieldAlert', descriptionEn: 'Urinary tract, prostate, and male reproductive surgery', descriptionBn: 'মূত্রথলি, প্রোস্টেট ও পুরুষ প্রজনন অঙ্গের সার্জারি' },
  { id: 'dermatology', slug: 'skin-dermatology', nameEn: 'Dermatology & Skin', nameBn: 'চর্ম ও যৌন রোগ বিশেষজ্ঞ', icon: 'Sparkles', descriptionEn: 'Skin allergies, acne, eczema, hair loss, and sexually transmitted conditions', descriptionBn: 'অ্যালার্জি, ব্রন, একজিমা, চুল পড়া ও ত্বকের রোগ' },
  { id: 'gastroenterology', slug: 'gastroenterology', nameEn: 'Gastroenterology', nameBn: 'গ্যাস্ট্রোএন্টারোলজি (পরিপাকতন্ত্র)', icon: 'Pill', descriptionEn: 'Acidity, ulcers, liver diseases, hepatitis, and digestive health', descriptionBn: 'গ্যাস, আলসার, লিভারের রোগ ও পরিপাকতন্ত্রের চিকিৎসা' },
  { id: 'endocrinology', slug: 'endocrine-medicine', nameEn: 'Endocrinology & Diabetes', nameBn: 'ডায়াবেটিস ও হরমোন রোগ', icon: 'Flame', descriptionEn: 'Diabetes mellitus, thyroid imbalances, and hormonal disorders', descriptionBn: 'ডায়াবেটিস, থাইরয়েড ও হরমোনজনিত জটিলতা' },
  { id: 'general-surgery', slug: 'general-surgery', nameEn: 'General & Laparoscopic Surgery', nameBn: 'জেনারেল ও ল্যাপারোস্কপিক সার্জারি', icon: 'Scissors', descriptionEn: 'Hernia, appendix, gallbladder stones, and laparoscopic procedures', descriptionBn: 'হার্নিয়া, অ্যাপেন্ডিক্স, পিত্তথলির পাথর ও পেট অস্ত্রোপচার' },
  { id: 'oncology', slug: 'oncology-cancer', nameEn: 'Oncology / Cancer', nameBn: 'ক্যান্সার বিশেষজ্ঞ (অনকোলজি)', icon: 'Shield', descriptionEn: 'Cancer diagnosis, chemotherapy, radiotherapy, and tumor care', descriptionBn: 'ক্যান্সার শনাক্তকরণ, কেমোথেরাপি ও টিউমার চিকিৎসা' },
  { id: 'ophthalmology', slug: 'eye-ophthalmology', nameEn: 'Ophthalmology (Eye)', nameBn: 'চক্ষু রোগ বিশেষজ্ঞ', icon: 'Eye', descriptionEn: 'Cataracts, vision correction, glaucoma, and ocular surgery', descriptionBn: 'চোখের ছানি, দৃষ্টি ত্রুটি, গ্লুকোমা ও চোখের অপারেশন' },
  { id: 'psychiatry', slug: 'psychiatry', nameEn: 'Psychiatry', nameBn: 'মানসিক রোগ ও মনোরোগ বিদ্যা', icon: 'Smile', descriptionEn: 'Depression, anxiety, sleep issues, and psychiatric care', descriptionBn: 'হতাশা, দুশ্চিন্তা, অনিদ্রা ও মানসিক স্বাস্থ্য সেবা' },
  { id: 'physical-medicine', slug: 'physical-medicine-rehabilitation', nameEn: 'Physical Medicine & Rehab', nameBn: 'ফিজিক্যাল মেডিসিন ও রিহ্যাব', icon: 'Activity', descriptionEn: 'Physiotherapy, chronic pain relief, and rehabilitation', descriptionBn: 'ফিজিওথেরাপি, দীর্ঘমেয়াদী ব্যথা নিরাময় ও পুনর্বাসন' }
];

// Helper to translate doctor names into Bangla
function transliterateOrTranslateName(nameEn: string): string {
  // Common prefixes
  let bn = nameEn
    .replace(/^Asst\. Prof\. Dr\./i, 'সহকারী অধ্যাপক ডা.')
    .replace(/^Asst\. Prof \.Dr\./i, 'সহকারী অধ্যাপক ডা.')
    .replace(/^Asstt\. Prof\. Dr\./i, 'সহকারী অধ্যাপক ডা.')
    .replace(/^Asso\. Prof\. Dr\./i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Assoc\. Prof\. Dr\./i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Associate Prof\. Dr\./i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Associate\. Prof\. Dr\./i, 'সহযোগী অধ্যাপক ডা.')
    .replace(/^Associate Professor & Unit Head Dr\./i, 'সহযোগী অধ্যাপক ও ইউনিট প্রধান ডা.')
    .replace(/^Prof\. Dr\./i, 'অধ্যাপক ডা.')
    .replace(/^Professor Dr\./i, 'অধ্যাপক ডা.')
    .replace(/^Professor\. Dr\./i, 'অধ্যাপক ডা.')
    .replace(/^Prof\. Maj\. \(Rtd\.\) Dr\./i, 'অব. মেজর অধ্যাপক ডা.')
    .replace(/^Prof\. Brig\. Gen\. Dr\./i, 'অব. ব্রিগেডিয়ার জেনারেল অধ্যাপক ডা.')
    .replace(/^Brig\. Gen\. Ret\. Dr\./i, 'অব. ব্রিগেডিয়ার জেনারেল ডা.')
    .replace(/^Brig\. Gen\. Retd\. Dr\./i, 'অব. ব্রিগেডিয়ার জেনারেল ডা.')
    .replace(/^Senior Consultant\. Dr\./i, 'সিনিয়র কনসালট্যান্ট ডা.')
    .replace(/^Dr\./i, 'ডা.')
    .replace(/^DR\./i, 'ডা.');

  return bn;
}

// Map department string to standard specialty slug
function mapDepartmentToSpecialty(dept: string): string[] {
  const lower = (dept || '').toLowerCase();
  const list: string[] = [];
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
    // Avoid tagging Physical/Nuclear/Lab/Chest/Endocrine/Respiratory/Kidney/Liver Medicine as generic Internal Medicine unless "Medicine" is listed standalone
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

// Generate realistic chamber schedules based on doctor title
function generateChamberSchedules(chamberId: string, index: number): Schedule[] {
  const days = [
    { dayOfWeek: 'Saturday', dayOfWeekBn: 'শনিবার' },
    { dayOfWeek: 'Sunday', dayOfWeekBn: 'রবিবার' },
    { dayOfWeek: 'Monday', dayOfWeekBn: 'সোমবার' },
    { dayOfWeek: 'Tuesday', dayOfWeekBn: 'মঙ্গলবার' },
    { dayOfWeek: 'Wednesday', dayOfWeekBn: 'বুধবার' },
  ];

  const startHour = 17 + (index % 2); // 17:00 or 18:00
  const endHour = startHour + 3;      // 20:00 or 21:00

  return days.map((d, i) => ({
    id: `${chamberId}-sch-${i}`,
    chamberId,
    dayOfWeek: d.dayOfWeek,
    dayOfWeekBn: d.dayOfWeekBn,
    startTime: `${startHour}:00`,
    endTime: `${endHour}:00`,
    maxPatientsPerSession: 20,
    slotDurationMinutes: 15,
    active: true
  }));
}

class DatabaseManager {
  private data: DatabaseSchema = {
    users: [],
    doctors: [],
    facilities: [],
    specialties: [],
    appointments: [],
    reviews: [],
    verificationRecords: [],
    informationReports: [],
    auditLogs: [],
    importJobs: []
  };

  private searchIndex: Map<string, string> = new Map();
  private ratingSummaryCache: Map<string, DoctorRatingSummary> = new Map();
  private specialtySearchCounts: Map<string, number> = new Map();

  constructor() {
    this.init();
  }

  private init() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      try {
        const content = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(content);
        this.data = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          doctors: Array.isArray(parsed.doctors) ? parsed.doctors : [],
          facilities: Array.isArray(parsed.facilities) ? parsed.facilities : [],
          specialties: Array.isArray(parsed.specialties) ? parsed.specialties : [],
          appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
          reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
          verificationRecords: Array.isArray(parsed.verificationRecords) ? parsed.verificationRecords : [],
          informationReports: Array.isArray(parsed.informationReports) ? parsed.informationReports : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          importJobs: Array.isArray(parsed.importJobs) ? parsed.importJobs : []
        };
        console.log(`[DB] Loaded ${this.data.doctors.length} doctors and ${this.data.facilities.length} facilities from disk.`);
        this.buildSearchIndex();
        this.rebuildRatingSummaryCache();
        return;
      } catch (err) {
        console.error('[DB] Failed reading db.json, re-seeding from scratch', err);
      }
    }

    // Seed from scratch using the CSV file
    this.seedDatabase();
    this.buildSearchIndex();
    this.rebuildRatingSummaryCache();
  }

  private save() {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
      this.buildSearchIndex();
      this.rebuildRatingSummaryCache();
    } catch (err) {
      console.error('[DB] Error saving db.json:', err);
    }
  }

  public rebuildRatingSummaryCache() {
    this.ratingSummaryCache.clear();
    const buckets = new Map<string, Review[]>();
    for (const review of this.data.reviews || []) {
      if (review.status !== 'published') continue;
      const list = buckets.get(review.doctorId) || [];
      list.push(review);
      buckets.set(review.doctorId, list);
    }
    for (const [doctorId, list] of buckets.entries()) {
      const count = list.length;
      const avgOverall = Number((list.reduce((sum, r) => sum + r.overallRating, 0) / count).toFixed(1));
      const behaviorVals = list.filter(r => typeof r.behaviorRating === 'number').map(r => r.behaviorRating as number);
      const waitVals = list.filter(r => typeof r.waitingTimeRating === 'number').map(r => r.waitingTimeRating as number);
      const avgBehavior = behaviorVals.length > 0
        ? Number((behaviorVals.reduce((s, v) => s + v, 0) / behaviorVals.length).toFixed(1))
        : null;
      const avgWait = waitVals.length > 0
        ? Number((waitVals.reduce((s, v) => s + v, 0) / waitVals.length).toFixed(1))
        : null;
      this.ratingSummaryCache.set(doctorId, {
        averageRating: avgOverall,
        reviewCount: count,
        behaviorAverage: avgBehavior,
        waitingTimeAverage: avgWait
      });
    }
  }

  private attachRating(doc: Doctor): Doctor {
    const summary = this.ratingSummaryCache.get(doc.id);
    if (!summary || summary.averageRating === null) {
      return {
        ...doc,
        averageRating: undefined,
        reviewCount: 0
      };
    }
    return {
      ...doc,
      averageRating: summary.averageRating,
      reviewCount: summary.reviewCount
    };
  }

  public buildSearchIndex() {
    this.searchIndex.clear();
    for (const d of this.data.doctors) {
      const chamberText = (d.chambers || []).map(c => 
        [
          c.chamberNameEn,
          c.chamberNameBn,
          c.facilityNameEn,
          c.facilityNameBn,
          c.addressEn,
          c.addressBn,
          c.area,
          c.district,
          c.division,
          c.sittingTimeText,
          c.offDayText,
          c.appointmentInfo
        ].filter(Boolean).join(' ')
      ).join(' ');

      const specTexts: string[] = [];
      for (const slug of (d.specialties || [])) {
        specTexts.push(slug, slug.replace(/-/g, ' '));
        const specObj = SPECIALTIES_LIST.find(s => s.slug === slug || s.id === slug);
        if (specObj) {
          specTexts.push(specObj.nameEn, specObj.nameBn);
        }
      }

      const deptLower = (d.department || '').toLowerCase();
      if (deptLower.includes('cardio') || deptLower.includes('cardiac')) {
        specTexts.push('কার্ডিওলজি', 'কার্ডিয়াক', 'কার্ডিও', 'হৃদরোগ');
      }
      if (deptLower.includes('paediat') || deptLower.includes('pediat') || deptLower.includes('child') || deptLower.includes('neonat')) {
        specTexts.push('শিশু', 'নবজাতক', 'পেডিয়াট্রিক');
      }
      if (deptLower.includes('gastro') || deptLower.includes('hepat') || deptLower.includes('liver')) {
        specTexts.push('গ্যাস্ট্রোলজি', 'গ্যাস্ট্রোএন্টারোলজি', 'পরিপাকতন্ত্র', 'লিভার');
      }
      if (deptLower.includes('ortho')) {
        specTexts.push('অর্থোপেডিক', 'হাড়', 'জোড়া');
      }
      if (deptLower.includes('neuro')) {
        specTexts.push('নিউরোলজি', 'স্নায়ুরোগ', 'স্নায়ু');
      }
      if (deptLower.includes('surg')) {
        specTexts.push('সার্জারি', 'অস্ত্রোপচার');
      }
      if (deptLower.includes('dent')) {
        specTexts.push('দন্ত', 'দাঁত', 'ডেন্টাল');
      }
      if (deptLower.includes('gynae') || deptLower.includes('obstet')) {
        specTexts.push('স্ত্রীরোগ', 'প্রসূতি', 'গাইনি');
      }
      if (deptLower.includes('chest') || deptLower.includes('respiratory') || deptLower.includes('pulmono')) {
        specTexts.push('বক্ষব্যাধি', 'ফুসফুস', 'অ্যাজমা');
      }
      if (deptLower.includes('skin') || deptLower.includes('derma')) {
        specTexts.push('চর্ম', 'ত্বক');
      }
      if (deptLower.includes('endocrin') || deptLower.includes('diabet') || deptLower.includes('hormone') || deptLower.includes('thyroid')) {
        specTexts.push('ডায়াবেটিস', 'হরমোন', 'থাইরয়েড');
      }
      if (deptLower.includes('nephro') || deptLower.includes('kidney')) {
        specTexts.push('কিডনি', 'নেফ্রোলজি');
      }
      if (deptLower.includes('eye') || deptLower.includes('ophthal')) {
        specTexts.push('চক্ষু', 'চোখ');
      }
      if (deptLower.includes('psychiatr') || deptLower.includes('psychol')) {
        specTexts.push('মানসিক', 'মনোরোগ');
      }
      if (deptLower.includes('onco') || deptLower.includes('cancer')) {
        specTexts.push('ক্যান্সার', 'অনকোলজি');
      }

      const combined = [
        d.nameEn,
        d.nameBn,
        d.titleEn,
        d.titleBn,
        d.degreesEn,
        d.degreesBn,
        d.department,
        specTexts.join(' '),
        d.currentWorkplaceEn,
        d.currentWorkplaceBn,
        d.bmdcRegNo,
        chamberText
      ].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ');

      this.searchIndex.set(d.id, combined);
    }
  }

  private seedDatabase() {
    console.log('[DB] Seeding database from CSV...');
    this.data.specialties = SPECIALTIES_LIST;

    // Create facilities from BRANCH_METADATA
    const facilitiesMap = new Map<string, Facility>();
    let facIndex = 1;
    for (const [key, meta] of Object.entries(BRANCH_METADATA)) {
      const facilityId = `fac-${facIndex++}`;
      const fac: Facility = {
        id: facilityId,
        nameEn: meta.nameEn,
        nameBn: meta.nameBn,
        type: 'Diagnostic Center',
        division: meta.division,
        district: meta.district,
        area: meta.area,
        addressEn: meta.addressEn,
        addressBn: meta.addressBn,
        latitude: meta.lat,
        longitude: meta.lng,
        locationVerified: true,
        phone: meta.phone,
        email: `info@${key.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
        imageUrl: `https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=600&auto=format&fit=crop&q=80`,
        descriptionEn: `State-of-the-art diagnostic and consultant services with modern medical pathology, imaging, and specialist doctor chambers.`,
        descriptionBn: `আধুনিক প্যাথলজি, ইমেজিং এবং দেশের শীর্ষস্থানীয় বিশেষজ্ঞ ডাক্তারদের চেম্বার সহ উন্নত চিকিৎসাসেবা।`
      };
      facilitiesMap.set(key, fac);
    }

    // Parse CSV rows
    let csvRows: string[] = [];
    if (fs.existsSync(CSV_FILE)) {
      const csvRaw = fs.readFileSync(CSV_FILE, 'utf-8');
      csvRows = csvRaw.split('\n').filter(r => r.trim().length > 0);
    }

    const doctors: Doctor[] = [];
    const header = csvRows[0];
    const dataLines = csvRows.slice(1);

    // Custom CSV parser handling quotes
    function parseCsvLine(text: string): string[] {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === '"') {
          inQuotes = !inQuotes;
        } else if (c === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += c;
        }
      }
      result.push(cur.trim());
      return result;
    }

    let docCounter = 100;
    const seenNames = new Set<string>();

    for (const line of dataLines) {
      if (!line.trim()) continue;
      const parts = parseCsvLine(line);
      const docName = parts[0]?.replace(/^"|"$/g, '').trim();
      const dept = parts[1]?.replace(/^"|"$/g, '').trim();
      const hospitalStr = parts[2]?.replace(/^"|"$/g, '').trim();
      const onLeave = parts[5]?.replace(/^"|"$/g, '').trim();

      if (!docName || seenNames.has(docName)) continue;
      seenNames.add(docName);

      docCounter++;
      const docId = `doc-${docCounter}`;
      const specialtySlugs = mapDepartmentToSpecialty(dept || 'Medicine');
      const branchMeta = BRANCH_METADATA[hospitalStr] || BRANCH_METADATA['Popular Diagnostic - Dhanmondi'];
      const facility = facilitiesMap.get(hospitalStr) || facilitiesMap.get('Popular Diagnostic - Dhanmondi')!;

      // Determine titles and degrees
      let titleEn = 'Consultant Specialist';
      let titleBn = 'পরামর্শক বিশেষজ্ঞ';
      if (docName.includes('Prof. Dr.') || docName.includes('Professor')) {
        titleEn = 'Professor & Senior Consultant';
        titleBn = 'অধ্যাপক ও সিনিয়র কনসালট্যান্ট';
      } else if (docName.includes('Asso') || docName.includes('Associate')) {
        titleEn = 'Associate Professor';
        titleBn = 'সহযোগী অধ্যাপক';
      } else if (docName.includes('Asst') || docName.includes('Assistant')) {
        titleEn = 'Assistant Professor';
        titleBn = 'সহকারী অধ্যাপক';
      }

      const experienceYears = titleEn.includes('Professor') ? 18 + (docCounter % 15) : 10 + (docCounter % 8);
      const bmdcReg = `A-${24000 + (docCounter * 17) % 60000}`;
      const bmdcVerified = docCounter % 10 !== 0; // 90% verified
      const scheduleVerified = docCounter % 8 !== 0;
      const isFemale = docName.toLowerCase().includes('begum') || 
                       docName.toLowerCase().includes('sultana') || 
                       docName.toLowerCase().includes('akter') || 
                       docName.toLowerCase().includes('farzana') || 
                       docName.toLowerCase().includes('sharmin') ||
                       dept.toLowerCase().includes('gynae');
      
      const gender = isFemale ? 'female' : 'male';
      const avatarUrl = gender === 'female'
        ? `https://images.unsplash.com/photo-1594824813583-7852c0388d22?w=300&auto=format&fit=crop&q=80`
        : `https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=300&auto=format&fit=crop&q=80`;

      // Main chamber at the listed facility
      const chamber1: Chamber = {
        id: `ch-${docId}-1`,
        doctorId: docId,
        facilityId: facility.id,
        facilityNameEn: facility.nameEn,
        facilityNameBn: facility.nameBn,
        chamberNameEn: facility.nameEn,
        chamberNameBn: facility.nameBn,
        addressEn: facility.addressEn,
        addressBn: facility.addressBn,
        division: facility.division,
        district: facility.district,
        area: facility.area,
        latitude: facility.latitude,
        longitude: facility.longitude,
        locationVerified: true,
        consultationFee: 1000 + ((docCounter % 5) * 200), // 1000, 1200, 1400, 1600, 1800 BDT
        followUpFee: 600 + ((docCounter % 3) * 100),
        bookingPhone: facility.phone,
        roomNumber: `${200 + (docCounter % 80)}`,
        schedules: generateChamberSchedules(`ch-${docId}-1`, docCounter),
        lastVerifiedDate: '2026-09-15'
      };

      const chambers = [chamber1];

      // Give 25% of doctors a secondary chamber in Dhanmondi / Shantinagar / Mirpur to demonstrate multi-chamber support
      if (docCounter % 4 === 0 && !hospitalStr.includes('Dhanmondi')) {
        const secFac = facilitiesMap.get('Popular Diagnostic - Dhanmondi')!;
        const chamber2: Chamber = {
          id: `ch-${docId}-2`,
          doctorId: docId,
          facilityId: secFac.id,
          facilityNameEn: secFac.nameEn,
          facilityNameBn: secFac.nameBn,
          chamberNameEn: `${secFac.nameEn} (Evening Chamber)`,
          chamberNameBn: `${secFac.nameBn} (সান্ধ্যকালীন চেম্বার)`,
          addressEn: secFac.addressEn,
          addressBn: secFac.addressBn,
          division: secFac.division,
          district: secFac.district,
          area: secFac.area,
          latitude: secFac.latitude,
          longitude: secFac.longitude,
          locationVerified: true,
          consultationFee: 1200,
          followUpFee: 700,
          bookingPhone: secFac.phone,
          roomNumber: `${300 + (docCounter % 30)}`,
          schedules: [
            {
              id: `ch-${docId}-2-sch-0`,
              chamberId: `ch-${docId}-2`,
              dayOfWeek: 'Friday',
              dayOfWeekBn: 'শুক্রবার',
              startTime: '10:00',
              endTime: '13:00',
              maxPatientsPerSession: 15,
              slotDurationMinutes: 15,
              active: true
            }
          ],
          lastVerifiedDate: '2026-09-20'
        };
        chambers.push(chamber2);
      }

      doctors.push({
        id: docId,
        nameEn: docName,
        nameBn: transliterateOrTranslateName(docName),
        titleEn,
        titleBn,
        degreesEn: 'MBBS, FCPS, MD / MS (Specialist)',
        degreesBn: 'এমবিবিএস, এফসিপিএস, এমডি / এমএস (বিশেষজ্ঞ)',
        currentWorkplaceEn: `${hospitalStr} & Govt. Medical College`,
        currentWorkplaceBn: `${facility.nameBn} এবং সরকারি মেডিকেল কলেজ`,
        bmdcRegNo: bmdcReg,
        experienceYears,
        verifiedStatus: bmdcVerified ? 'verified' : 'unverified',
        bmdcVerified,
        scheduleVerified,
        lastVerifiedDate: '2026-09-18',
        avatarUrl,
        gender,
        onLeave: onLeave && onLeave !== 'No' ? onLeave : null,
        department: dept,
        specialties: specialtySlugs,
        specialtyIds: specialtySlugs,
        chambers,
        createdAt: new Date().toISOString()
      });
    }

    this.data.facilities = Array.from(facilitiesMap.values());
    this.data.doctors = doctors;

    // Update doctor counts on facilities and specialties
    for (const fac of this.data.facilities) {
      fac.doctorCount = doctors.filter(d => d.chambers.some(c => c.facilityId === fac.id)).length;
    }
    for (const spec of this.data.specialties) {
      spec.doctorCount = doctors.filter(d => d.specialties.includes(spec.id) || d.specialties.includes(spec.slug)).length;
    }

    // Default users
    this.data.users = [
      {
        id: 'usr-patient-1',
        name: 'Rahim Ahmed',
        email: 'patient@example.com',
        phone: '01711223344',
        role: 'patient',
        createdAt: new Date().toISOString()
      },
      {
        id: 'usr-doctor-1',
        name: doctors[0]?.nameEn || 'Dr. Specialist',
        email: 'doctor@example.com',
        phone: '01811223344',
        role: 'doctor',
        assignedDoctorId: doctors[0]?.id,
        createdAt: new Date().toISOString()
      },
      {
        id: 'usr-admin-1',
        name: 'Super Admin',
        email: 'admin@example.com',
        phone: '01911223344',
        role: 'admin',
        createdAt: new Date().toISOString()
      }
    ];

    // Demo pre-seeded appointments for patient-1
    if (doctors.length > 0) {
      const d1 = doctors[0];
      const ch1 = d1.chambers[0];
      this.data.appointments = [
        {
          id: 'apt-101',
          appointmentNumber: 'DOC-2026-7842',
          doctorId: d1.id,
          doctorNameEn: d1.nameEn,
          doctorNameBn: d1.nameBn,
          doctorDepartment: d1.department,
          chamberId: ch1.id,
          chamberNameEn: ch1.chamberNameEn,
          chamberNameBn: ch1.chamberNameBn,
          chamberAddressEn: ch1.addressEn,
          chamberAddressBn: ch1.addressBn,
          patientUserId: 'usr-patient-1',
          patientName: 'Rahim Ahmed',
          patientPhone: '01711223344',
          patientEmail: 'patient@example.com',
          patientGender: 'male',
          patientAge: 38,
          appointmentDate: '2026-10-05',
          slotTime: '17:30',
          status: 'Confirmed',
          notes: 'Routine hypertension follow-up',
          consultationFee: ch1.consultationFee,
          timeZone: 'Asia/Dhaka',
          createdAt: new Date(Date.now() - 86400000).toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'apt-102',
          appointmentNumber: 'DOC-2026-9214',
          doctorId: doctors[1]?.id || d1.id,
          doctorNameEn: doctors[1]?.nameEn || d1.nameEn,
          doctorNameBn: doctors[1]?.nameBn || d1.nameBn,
          doctorDepartment: doctors[1]?.department || d1.department,
          chamberId: doctors[1]?.chambers[0]?.id || ch1.id,
          chamberNameEn: doctors[1]?.chambers[0]?.chamberNameEn || ch1.chamberNameEn,
          chamberNameBn: doctors[1]?.chambers[0]?.chamberNameBn || ch1.chamberNameBn,
          chamberAddressEn: doctors[1]?.chambers[0]?.addressEn || ch1.addressEn,
          chamberAddressBn: doctors[1]?.chambers[0]?.addressBn || ch1.addressBn,
          patientUserId: 'usr-patient-1',
          patientName: 'Rahim Ahmed',
          patientPhone: '01711223344',
          patientEmail: 'patient@example.com',
          patientGender: 'male',
          patientAge: 38,
          appointmentDate: '2026-10-12',
          slotTime: '18:15',
          status: 'Pending',
          notes: 'Chest discomfort on exertion',
          consultationFee: 1200,
          timeZone: 'Asia/Dhaka',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];
    }

    // Demo audit logs
    this.data.auditLogs = [
      {
        id: 'log-1',
        userId: 'usr-admin-1',
        userName: 'Super Admin',
        action: 'INITIAL_SEED',
        entityType: 'Doctor',
        entityId: 'ALL',
        details: `Imported and indexed ${doctors.length} doctors across ${this.data.facilities.length} branches.`,
        timestamp: new Date().toISOString()
      }
    ];

    this.save();
    console.log(`[DB] Seeding finished. Doctors: ${this.data.doctors.length}, Facilities: ${this.data.facilities.length}`);
  }

  // Autocomplete search suggestions
  getDoctorSuggestions(query: string, limit = 8): DoctorSuggestion[] {
    const normQ = (query || '').toLowerCase().trim().replace(/\s+/g, ' ');
    if (normQ.length < 2) return [];

    const terms = normQ.split(' ').filter(t => t.length > 0);
    const matched: Array<{ doctor: Doctor; score: number }> = [];

    for (const d of this.data.doctors) {
      const text = this.searchIndex.get(d.id) || '';
      if (terms.every(t => text.includes(t))) {
        let score = 0;
        const nameEn = (d.nameEn || '').toLowerCase();
        const nameBn = d.nameBn || '';
        const dept = (d.department || '').toLowerCase();
        const work = (d.currentWorkplaceEn || '').toLowerCase();

        // Higher priority for name prefixes and matches
        if (nameEn.startsWith(normQ) || nameBn.startsWith(normQ)) {
          score += 100;
        } else if (nameEn.includes(normQ) || nameBn.includes(normQ)) {
          score += 60;
        } else if (dept.includes(normQ)) {
          score += 30;
        } else if (work.includes(normQ)) {
          score += 20;
        } else {
          score += 10;
        }

        if (d.bmdcVerified) score += 5;
        matched.push({ doctor: d, score });
      }
    }

    matched.sort((a, b) => b.score - a.score);

    return matched.slice(0, limit).map(({ doctor: d }) => {
      const primaryChamber = d.chambers?.[0];
      const area = primaryChamber?.area 
        ? `${primaryChamber.area}, ${primaryChamber.district || 'Dhaka'}`
        : (d.currentWorkplaceEn ? `${d.currentWorkplaceEn}, Dhaka` : 'Bangladesh');

      return {
        id: d.id,
        nameEn: d.nameEn,
        nameBn: d.nameBn,
        titleEn: d.titleEn,
        titleBn: d.titleBn,
        specialty: d.department || (d.specialties?.[0] ? d.specialties[0].replace(/-/g, ' ') : 'General Medicine'),
        area,
        workplace: d.currentWorkplaceEn || (primaryChamber?.facilityNameEn || ''),
        avatarUrl: d.avatarUrl,
        gender: d.gender,
        bmdcVerified: d.bmdcVerified,
        bmdcRegNo: d.bmdcRegNo || ''
      };
    });
  }

  // Getters & operations
  getDoctors(filters?: {
    search?: string;
    specialty?: string;
    division?: string;
    district?: string;
    facility?: string;
    feeMin?: number;
    feeMax?: number;
    verifiedOnly?: boolean;
    gender?: string;
    availability?: string;
    minExperience?: number;
    sortBy?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
  }): Doctor[] {
    let result = this.data.doctors;

    if (!filters) return result.map(d => this.attachRating(d));

    if (filters.specialty) {
      const specKey = filters.specialty.toLowerCase().trim();
      if (specKey) {
        this.specialtySearchCounts.set(specKey, (this.specialtySearchCounts.get(specKey) || 0) + 1);
      }
    }

    if (filters.search) {
      const normQ = filters.search.toLowerCase().trim().replace(/\s+/g, ' ');
      if (normQ) {
        const terms = normQ.split(' ').filter(t => t.length > 0);
        result = result.filter(d => {
          const text = this.searchIndex.get(d.id) || '';
          return terms.every(t => text.includes(t));
        });
      }
    }

    if (filters.specialty) {
      const spec = filters.specialty.toLowerCase().trim();
      if (spec) {
        result = result.filter(d => 
          (d.specialties || []).some(s => s.toLowerCase() === spec) ||
          (d.specialtyIds || []).some(s => s.toLowerCase() === spec) ||
          (d.department || '').toLowerCase().includes(spec)
        );
      }
    }

    if (filters.division) {
      const div = filters.division.toLowerCase().trim();
      if (div) {
        result = result.filter(d => 
          (d.chambers || []).some(c => (c.division || '').toLowerCase() === div) ||
          (d.currentWorkplaceEn || '').toLowerCase().includes(div)
        );
      }
    }

    if (filters.district) {
      const dist = filters.district.toLowerCase().trim();
      if (dist) {
        result = result.filter(d => 
          (d.chambers || []).some(c => (c.district || '').toLowerCase() === dist) ||
          (d.currentWorkplaceEn || '').toLowerCase().includes(dist)
        );
      }
    }

    if (filters.facility) {
      const fac = filters.facility.toLowerCase().trim();
      if (fac) {
        result = result.filter(d => 
          (d.chambers || []).some(c =>
            c.facilityId === filters.facility ||
            (c.chamberNameEn || '').toLowerCase().includes(fac) ||
            (c.facilityNameEn || '').toLowerCase().includes(fac) ||
            (c.facilityNameBn || '').includes(filters.facility!)
          ) || (d.currentWorkplaceEn || '').toLowerCase().includes(fac)
        );
      }
    }

    // Only apply fee filter if non-default fee bounds are specified
    const isCustomFee = (filters.feeMin !== undefined && filters.feeMin > 0) || (filters.feeMax !== undefined && filters.feeMax < 3000);
    if (isCustomFee) {
      result = result.filter(d => {
        // Do not silently exclude doctors who have no chamber/fee listed
        if (!d.chambers || d.chambers.length === 0) return true;
        return d.chambers.some(c => {
          if (c.consultationFee === null || c.consultationFee === undefined) return true;
          if (filters.feeMin !== undefined && c.consultationFee < filters.feeMin) return false;
          if (filters.feeMax !== undefined && c.consultationFee > filters.feeMax) return false;
          return true;
        });
      });
    }

    if (filters.verifiedOnly) {
      result = result.filter(d => d.bmdcVerified || d.verifiedStatus === 'verified');
    }

    // Gender filter — strictly uses explicit recorded gender field only
    if (filters.gender && (filters.gender === 'male' || filters.gender === 'female')) {
      const targetGender = filters.gender.toLowerCase();
      result = result.filter(d => (d.gender || '').toLowerCase() === targetGender);
    }

    // Minimum experience filter (in years)
    if (filters.minExperience !== undefined && !Number.isNaN(filters.minExperience) && filters.minExperience > 0) {
      result = result.filter(d => (d.experienceYears || 0) >= filters.minExperience!);
    }

    // Availability filter (today or tomorrow in Asia/Dhaka time)
    if (filters.availability === 'today' || filters.availability === 'tomorrow') {
      const targetDow = getDhakaDayOfWeek(filters.availability === 'tomorrow' ? 1 : 0);
      result = result.filter(d => isDoctorAvailableOnDay(d, targetDow));
    }

    // Attach rating summaries & compute distances when user coordinates are provided
    const hasCoords =
      filters.lat !== undefined && !Number.isNaN(filters.lat) &&
      filters.lng !== undefined && !Number.isNaN(filters.lng);

    const enriched = result.map(doc => {
      const withRating = this.attachRating(doc);
      let minDist = Infinity;
      const chambersCopy = (withRating.chambers || []).map(ch => {
        if (hasCoords && ch.latitude !== null && ch.longitude !== null) {
          const dist = calculateHaversineDistanceKm(filters.lat!, filters.lng!, ch.latitude, ch.longitude);
          if (dist < minDist) minDist = dist;
          return { ...ch, distanceKm: Number(dist.toFixed(1)) };
        }
        return ch;
      });
      return {
        ...withRating,
        chambers: chambersCopy,
        _distance: minDist
      };
    });

    let finalList: Array<Doctor & { _distance: number }> = enriched;

    if (hasCoords && filters.radiusKm !== undefined && !Number.isNaN(filters.radiusKm) && filters.radiusKm > 0) {
      const radius = filters.radiusKm;
      finalList = finalList.filter(d => d._distance <= radius || d.chambers.length === 0);
    }

    const sortBy = filters.sortBy || (hasCoords ? 'nearest' : 'relevance');
    const todayDow = getDhakaDayOfWeek(0);

    if (sortBy === 'nearest' && hasCoords) {
      finalList.sort((a, b) => a._distance - b._distance);
    } else if (sortBy === 'fee_asc') {
      const getMinFee = (d: Doctor) => {
        const fees = (d.chambers || [])
          .map(c => c.consultationFee)
          .filter((f): f is number => typeof f === 'number' && f > 0);
        return fees.length > 0 ? Math.min(...fees) : Number.MAX_SAFE_INTEGER;
      };
      finalList.sort((a, b) => getMinFee(a) - getMinFee(b));
    } else if (sortBy === 'rating_desc') {
      finalList.sort((a, b) => {
        const rDiff = (b.averageRating || 0) - (a.averageRating || 0);
        if (rDiff !== 0) return rDiff;
        const cDiff = (b.reviewCount || 0) - (a.reviewCount || 0);
        if (cDiff !== 0) return cDiff;
        return (b.bmdcVerified ? 1 : 0) - (a.bmdcVerified ? 1 : 0);
      });
    } else if (sortBy === 'experience_desc') {
      finalList.sort((a, b) => (b.experienceYears || 0) - (a.experienceYears || 0));
    } else if (sortBy === 'earliest_available') {
      finalList.sort((a, b) => {
        const aDays = getDaysUntilNextAvailable(a, todayDow);
        const bDays = getDaysUntilNextAvailable(b, todayDow);
        if (aDays !== bDays) return aDays - bDays;
        return (b.bmdcVerified ? 1 : 0) - (a.bmdcVerified ? 1 : 0);
      });
    }

    return finalList.map(({ _distance: _d, ...doc }) => doc);
  }

  getDoctorById(id: string): Doctor | undefined {
    const doc = this.data.doctors.find(d => d.id === id);
    return doc ? this.attachRating(doc) : undefined;
  }

  getFacilities(): Facility[] {
    return this.data.facilities;
  }

  getFacilityById(id: string): Facility | undefined {
    return this.data.facilities.find(f => f.id === id);
  }

  getSpecialties(): Specialty[] {
    return this.data.specialties;
  }

  getAppointments(userId?: string, role?: string, userPhone?: string): Appointment[] {
    if (role === 'admin') {
      return this.data.appointments;
    }
    if (role === 'doctor') {
      const user = this.data.users.find(u => u.id === userId);
      if (user?.assignedDoctorId) {
        return this.data.appointments.filter(a => a.doctorId === user.assignedDoctorId);
      }
      return [];
    }
    if (userId) {
      const normUserPhone = userPhone ? normalizeBangladeshMobile(userPhone) : null;
      return this.data.appointments.filter(a => {
        if (a.patientUserId === userId) return true;
        if (normUserPhone) {
          const aptPhone = normalizeBangladeshMobile(a.patientPhone);
          if (aptPhone && aptPhone === normUserPhone) return true;
        }
        return false;
      });
    }
    return this.data.appointments;
  }

  getDoctorDashboardData(userId: string) {
    const user = this.data.users.find(u => u.id === userId && u.role === 'doctor');
    if (!user || !user.assignedDoctorId) {
      return null;
    }

    const doctor = this.getDoctorById(user.assignedDoctorId);
    if (!doctor) {
      return null;
    }

    const appointments = this.data.appointments
      .filter(a => a.doctorId === doctor.id)
      .sort((a, b) => {
        const dateCmp = (b.appointmentDate || '').localeCompare(a.appointmentDate || '');
        if (dateCmp !== 0) return dateCmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });

    const dhakaTodayStr = new Date(Date.now() + 6 * 3600 * 1000).toISOString().split('T')[0];

    const stats = {
      total: appointments.length,
      pending: 0,
      confirmed: 0,
      rescheduled: 0,
      completed: 0,
      cancelled: 0,
      noShow: 0,
      activeUpcoming: 0,
      todayCount: 0,
      uniquePatients: 0,
      chambersCount: (doctor.chambers || []).length,
      reviewSummary: this.getDoctorRatingSummary(doctor.id)
    };

    const patientKeys = new Set<string>();
    for (const apt of appointments) {
      if (apt.status === 'Pending') stats.pending++;
      else if (apt.status === 'Confirmed') stats.confirmed++;
      else if (apt.status === 'Rescheduled') stats.rescheduled++;
      else if (apt.status === 'Completed') stats.completed++;
      else if (apt.status === 'Cancelled') stats.cancelled++;
      else if (apt.status === 'No-show') stats.noShow++;

      if (apt.status === 'Pending' || apt.status === 'Confirmed' || apt.status === 'Rescheduled') {
        stats.activeUpcoming++;
        if (apt.appointmentDate === dhakaTodayStr) {
          stats.todayCount++;
        }
      }

      const key = normalizeBangladeshMobile(apt.patientPhone) || apt.patientPhone || apt.patientUserId;
      if (key) patientKeys.add(key);
    }
    stats.uniquePatients = patientKeys.size;

    const notifications: Array<{
      id: string;
      type: 'pending_requests' | 'appointment_update' | 'leave_active' | 'verification_notice';
      severity: 'info' | 'warning' | 'urgent';
      titleEn: string;
      titleBn: string;
      messageEn: string;
      messageBn: string;
      timestamp: string;
      relatedId?: string;
    }> = [];

    if (stats.pending > 0) {
      notifications.push({
        id: 'notif-pending-summary',
        type: 'pending_requests',
        severity: 'urgent',
        titleEn: `${stats.pending} Pending Appointment Request${stats.pending > 1 ? 's' : ''}`,
        titleBn: `${stats.pending}টি অপেক্ষমাণ সিরিয়াল অনুরোধ`,
        messageEn: 'Review and confirm or reschedule incoming patient requests.',
        messageBn: 'আগত রোগীদের সিরিয়াল অনুরোধ যাচাই করে নিশ্চিত বা পুনর্নির্ধারণ করুন।',
        timestamp: appointments.find(a => a.status === 'Pending')?.createdAt || new Date().toISOString()
      });
    }

    if (doctor.onLeave) {
      notifications.push({
        id: 'notif-leave-active',
        type: 'leave_active',
        severity: 'warning',
        titleEn: 'Leave Notice Active',
        titleBn: 'ছুটির নোটিশ সক্রিয় রয়েছে',
        messageEn: `Patients currently see "${doctor.onLeave}" and new bookings are paused.`,
        messageBn: `রোগীরা বর্তমানে "${doctor.onLeave}" দেখতে পাচ্ছেন এবং নতুন বুকিং বন্ধ আছে।`,
        timestamp: doctor.updatedAt || doctor.createdAt
      });
    }

    if (doctor.verifiedStatus !== 'verified' || !doctor.scheduleVerified) {
      notifications.push({
        id: 'notif-verification-status',
        type: 'verification_notice',
        severity: 'info',
        titleEn: doctor.verifiedStatus !== 'verified' ? 'BMDC Verification Pending Review' : 'Schedule Verification Pending',
        titleBn: doctor.verifiedStatus !== 'verified' ? 'বিএমডিসি যাচাইকরণ অপেক্ষমাণ' : 'সময়সূচি যাচাইকরণ অপেক্ষমাণ',
        messageEn: 'Keep your chamber schedules and fees updated for admin verification review.',
        messageBn: 'অ্যাডমিন যাচাইয়ের জন্য আপনার চেম্বার সময়সূচি ও ফি হালনাগাদ রাখুন।',
        timestamp: doctor.lastVerifiedDate || doctor.createdAt
      });
    }

    for (const apt of appointments.slice(0, 6)) {
      if (apt.status === 'Pending' || apt.status === 'Rescheduled' || apt.status === 'Cancelled') {
        notifications.push({
          id: `notif-apt-${apt.id}`,
          type: 'appointment_update',
          severity: apt.status === 'Pending' ? 'urgent' : 'info',
          titleEn: `#${apt.appointmentNumber} — ${apt.status}`,
          titleBn: `#${apt.appointmentNumber} — ${apt.status}`,
          messageEn: `${apt.patientName} • ${apt.appointmentDate} at ${apt.slotTime} (${apt.chamberNameEn})`,
          messageBn: `${apt.patientName} • ${apt.appointmentDate} (${apt.slotTime})`,
          timestamp: apt.updatedAt || apt.createdAt,
          relatedId: apt.id
        });
      }
    }

    return {
      doctor,
      appointments,
      stats,
      notifications
    };
  }

  getAppointmentById(id: string): Appointment | undefined {
    return this.data.appointments.find(a => a.id === id);
  }

  /**
   * Strict server-side double-booking check across ALL patients.
   * Any active appointment (Pending, Confirmed, Rescheduled) occupies the slot exclusively.
   */
  isSlotBooked(
    doctorId: string,
    chamberId: string,
    appointmentDate: string,
    slotTime: string,
    excludeAppointmentId?: string
  ): boolean {
    const activeStatuses = new Set<Appointment['status']>(['Pending', 'Confirmed', 'Rescheduled']);
    const normSlot = slotTime.trim();
    return this.data.appointments.some(a =>
      a.id !== excludeAppointmentId &&
      a.doctorId === doctorId &&
      a.chamberId === chamberId &&
      a.appointmentDate === appointmentDate &&
      a.slotTime.trim() === normSlot &&
      activeStatuses.has(a.status)
    );
  }

  /**
   * Generate live available slots for a doctor + chamber + YYYY-MM-DD date.
   * Respects doctor.onLeave, chamber.offDayText, structured weekly schedules, and booked appointments.
   */
  getDoctorAvailableSlots(doctorId: string, chamberId: string, dateStr: string): {
    doctorId: string;
    chamberId: string;
    date: string;
    onLeave: string | null;
    isOffDay: boolean;
    scheduleSource: 'structured' | 'default_window';
    slots: AppointmentSlotOption[];
  } | null {
    const doc = this.data.doctors.find(d => d.id === doctorId);
    if (!doc) return null;
    const chamber = (doc.chambers || []).find(c => c.id === chamberId) || doc.chambers?.[0];
    if (!chamber) return null;

    if (doc.onLeave) {
      return {
        doctorId: doc.id,
        chamberId: chamber.id,
        date: dateStr,
        onLeave: doc.onLeave,
        isOffDay: true,
        scheduleSource: 'structured',
        slots: []
      };
    }

    const parsedDate = parseDateString(dateStr);
    const dayOfWeek = parsedDate ? parsedDate.getUTCDay() : getDhakaDayOfWeek(0);

    // Check explicit off-day text
    if (isChamberOffOnDay(chamber, dayOfWeek)) {
      return {
        doctorId: doc.id,
        chamberId: chamber.id,
        date: dateStr,
        onLeave: null,
        isOffDay: true,
        scheduleSource: 'structured',
        slots: []
      };
    }

    const activeSchedules = (chamber.schedules || []).filter(s => s.active !== false);
    let scheduleSource: 'structured' | 'default_window' = 'default_window';
    let candidateTimes: string[] = [];

    if (activeSchedules.length > 0) {
      scheduleSource = 'structured';
      const matchingDaySchedules = activeSchedules.filter(s => matchesScheduleDayOfWeek(s.dayOfWeek, dayOfWeek));
      if (matchingDaySchedules.length === 0) {
        return {
          doctorId: doc.id,
          chamberId: chamber.id,
          date: dateStr,
          onLeave: null,
          isOffDay: true,
          scheduleSource: 'structured',
          slots: []
        };
      }
      for (const sch of matchingDaySchedules) {
        const step = sch.slotDurationMinutes && sch.slotDurationMinutes >= 15
          ? Math.min(60, Math.max(15, sch.slotDurationMinutes))
          : 30;
        candidateTimes.push(...generateTimeRangeSlots(sch.startTime, sch.endTime, step));
      }
    } else {
      // Chamber has text-only / unspecified schedule hours — provide standard Bangladesh evening consultation window
      candidateTimes = ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'];
    }

    // Deduplicate & preserve chronological order
    const uniqueTimes = Array.from(new Set(candidateTimes));
    const slots: AppointmentSlotOption[] = uniqueTimes.map(time => {
      const booked = this.isSlotBooked(doc.id, chamber.id, dateStr, time);
      return {
        time,
        label: formatTime12h(time),
        available: !booked,
        booked
      };
    });

    return {
      doctorId: doc.id,
      chamberId: chamber.id,
      date: dateStr,
      onLeave: null,
      isOffDay: false,
      scheduleSource,
      slots
    };
  }

  createAppointment(aptData: Omit<Appointment, 'id' | 'appointmentNumber' | 'createdAt' | 'updatedAt'>, ipAddress?: string): Appointment {
    if (this.isSlotBooked(aptData.doctorId, aptData.chamberId, aptData.appointmentDate, aptData.slotTime)) {
      throw new Error('SLOT_UNAVAILABLE');
    }

    const id = `apt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const appointmentNumber = `DOC-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    const newApt: Appointment = {
      ...aptData,
      id,
      appointmentNumber,
      timeZone: 'Asia/Dhaka',
      createdAt: now,
      updatedAt: now
    };

    this.data.appointments.unshift(newApt);
    this.addAuditLog(
      'APPOINTMENT_REQUEST',
      'Appointment',
      id,
      `New request for Dr. ${aptData.doctorNameEn} on ${aptData.appointmentDate} at ${aptData.slotTime}`,
      aptData.patientUserId,
      aptData.patientName,
      { doctorId: aptData.doctorId, chamberId: aptData.chamberId, appointmentDate: aptData.appointmentDate, slotTime: aptData.slotTime },
      ipAddress
    );
    this.save();
    return newApt;
  }

  updateAppointmentStatus(
    id: string,
    status: Appointment['status'],
    reason?: string,
    userId?: string,
    userName?: string,
    options?: { newDate?: string; newSlotTime?: string; ipAddress?: string }
  ): Appointment | null {
    const allowedStatuses: Appointment['status'][] = ['Pending', 'Confirmed', 'Rescheduled', 'Cancelled', 'Completed', 'No-show'];
    if (!allowedStatuses.includes(status)) {
      throw new Error('INVALID_STATUS');
    }

    const apt = this.data.appointments.find(a => a.id === id);
    if (!apt) return null;

    const prevStatus = apt.status;
    let targetDate = apt.appointmentDate;
    let targetSlot = apt.slotTime;

    if (status === 'Rescheduled') {
      if (options?.newDate && /^\d{4}-\d{2}-\d{2}$/.test(options.newDate)) {
        targetDate = options.newDate;
      }
      if (options?.newSlotTime && options.newSlotTime.trim()) {
        targetSlot = options.newSlotTime.trim();
      }
      if (this.isSlotBooked(apt.doctorId, apt.chamberId, targetDate, targetSlot, apt.id)) {
        throw new Error('SLOT_UNAVAILABLE');
      }
      apt.appointmentDate = targetDate;
      apt.slotTime = targetSlot;
    }

    apt.status = status;
    apt.updatedAt = new Date().toISOString();
    if (status === 'Cancelled' && reason) {
      apt.cancelReason = reason;
    }
    if (status === 'Rescheduled' && reason) {
      apt.rescheduleReason = reason;
    }

    this.addAuditLog(
      'APPOINTMENT_STATUS_CHANGE',
      'Appointment',
      id,
      `Status changed from ${prevStatus} to ${status} (${apt.appointmentDate} ${apt.slotTime}). Reason: ${reason || 'N/A'}`,
      userId || 'sys',
      userName || 'System',
      { prevStatus, newStatus: status, appointmentDate: apt.appointmentDate, slotTime: apt.slotTime },
      options?.ipAddress
    );
    this.save();
    return apt;
  }

  updateDoctorLeave(doctorId: string, onLeave: string | null, userId: string, userName: string, ipAddress?: string): Doctor | null {
    const doc = this.data.doctors.find(d => d.id === doctorId);
    if (!doc) return null;

    doc.onLeave = onLeave && onLeave.trim() ? onLeave.trim() : null;
    doc.updatedAt = new Date().toISOString();

    this.addAuditLog(
      'DOCTOR_LEAVE_UPDATED',
      'Doctor',
      doctorId,
      doc.onLeave ? `Doctor leave notice set: "${doc.onLeave}"` : 'Doctor leave notice cleared (Active)',
      userId,
      userName,
      { onLeave: doc.onLeave },
      ipAddress
    );
    this.save();
    return this.attachRating(doc);
  }

  updateChamberCoordinates(chamberId: string, lat: number, lng: number, userId?: string, userName?: string, ipAddress?: string): boolean {
    let updated = false;
    for (const doc of this.data.doctors) {
      for (const ch of doc.chambers) {
        if (ch.id === chamberId) {
          ch.latitude = lat;
          ch.longitude = lng;
          ch.locationVerified = true;
          ch.lastVerifiedDate = new Date().toISOString().split('T')[0];
          updated = true;
        }
      }
    }

    // Also update matching facility if this chamber has a facilityId
    for (const fac of this.data.facilities) {
      const match = this.data.doctors.some(d => d.chambers.some(c => c.id === chamberId && c.facilityId === fac.id));
      if (match) {
        fac.latitude = lat;
        fac.longitude = lng;
        fac.locationVerified = true;
      }
    }

    if (updated) {
      this.addAuditLog('CHAMBER_LOCATION_UPDATE', 'Chamber', chamberId, `Coordinates pinned to (${lat}, ${lng}) with verified status.`, userId || 'admin', userName || 'Admin', { lat, lng }, ipAddress);
      this.save();
    }
    return updated;
  }

  updateDoctorChamber(
    doctorId: string,
    chamberId: string,
    updates: {
      consultationFee?: number | null;
      followUpFee?: number | null;
      bookingPhone?: string;
      roomNumber?: string;
      sittingTimeText?: string | null;
      daysAvailableText?: string | null;
      offDayText?: string | null;
      scheduleNotice?: string | null;
      schedules?: Array<Partial<Schedule> & { dayOfWeek: string; startTime: string; endTime: string }>;
    },
    actorId: string,
    actorName: string,
    ipAddress?: string
  ): Doctor | null {
    const doc = this.data.doctors.find(d => d.id === doctorId);
    if (!doc) return null;
    const chamber = (doc.chambers || []).find(c => c.id === chamberId);
    if (!chamber) return null;

    const DAY_BN_MAP: Record<string, string> = {
      Saturday: 'শনিবার',
      Sunday: 'রবিবার',
      Monday: 'সোমবার',
      Tuesday: 'মঙ্গলবার',
      Wednesday: 'বুধবার',
      Thursday: 'বৃহস্পতিবার',
      Friday: 'শুক্রবার'
    };

    if (updates.consultationFee !== undefined) {
      chamber.consultationFee = updates.consultationFee === null
        ? null
        : Math.max(0, Math.min(50000, Math.round(Number(updates.consultationFee))));
    }
    if (updates.followUpFee !== undefined) {
      chamber.followUpFee = updates.followUpFee === null
        ? null
        : Math.max(0, Math.min(50000, Math.round(Number(updates.followUpFee))));
    }
    if (updates.bookingPhone !== undefined) {
      chamber.bookingPhone = updates.bookingPhone.trim();
    }
    if (updates.roomNumber !== undefined) {
      chamber.roomNumber = updates.roomNumber.trim();
    }
    if (updates.sittingTimeText !== undefined) {
      chamber.sittingTimeText = updates.sittingTimeText && updates.sittingTimeText.trim() ? updates.sittingTimeText.trim() : null;
    }
    if (updates.daysAvailableText !== undefined) {
      chamber.daysAvailableText = updates.daysAvailableText && updates.daysAvailableText.trim() ? updates.daysAvailableText.trim() : null;
    }
    if (updates.offDayText !== undefined) {
      chamber.offDayText = updates.offDayText && updates.offDayText.trim() ? updates.offDayText.trim() : null;
    }
    if (updates.scheduleNotice !== undefined) {
      chamber.scheduleNotice = updates.scheduleNotice && updates.scheduleNotice.trim() ? updates.scheduleNotice.trim() : null;
    }

    if (Array.isArray(updates.schedules)) {
      const sanitizedSchedules: Schedule[] = [];
      updates.schedules.forEach((sch, idx) => {
        const dayEn = Object.keys(DAY_BN_MAP).find(d => d.toLowerCase() === String(sch.dayOfWeek || '').trim().toLowerCase());
        if (!dayEn) return;
        const startMin = parseMinutes(sch.startTime);
        const endMin = parseMinutes(sch.endTime);
        if (startMin === null || endMin === null || endMin <= startMin) return;

        const durRaw = Number(sch.slotDurationMinutes) || 15;
        const maxPatRaw = Number(sch.maxPatientsPerSession) || 20;

        sanitizedSchedules.push({
          id: sch.id && String(sch.id).trim() ? String(sch.id).trim() : `${chamberId}-sch-${idx}-${Date.now()}`,
          chamberId,
          dayOfWeek: dayEn,
          dayOfWeekBn: DAY_BN_MAP[dayEn],
          startTime: sch.startTime.trim(),
          endTime: sch.endTime.trim(),
          slotDurationMinutes: Math.max(10, Math.min(60, Math.round(durRaw))),
          maxPatientsPerSession: Math.max(1, Math.min(100, Math.round(maxPatRaw))),
          active: sch.active !== false
        });
      });
      chamber.schedules = sanitizedSchedules;
    }

    const nowIso = new Date().toISOString();
    chamber.lastVerifiedDate = nowIso.split('T')[0];
    doc.updatedAt = nowIso;

    this.addAuditLog(
      'CHAMBER_UPDATED',
      'Chamber',
      chamberId,
      `Chamber "${chamber.chamberNameEn}" fee/schedule updated for Dr. ${doc.nameEn}.`,
      actorId,
      actorName,
      { doctorId, chamberId, schedulesCount: chamber.schedules.length },
      ipAddress
    );
    this.save();
    return this.attachRating(doc);
  }

  updateDoctorProfileInfo(
    doctorId: string,
    updates: {
      degreesEn?: string;
      degreesBn?: string;
      currentWorkplaceEn?: string;
      currentWorkplaceBn?: string;
      experienceYears?: number;
    },
    actorId: string,
    actorName: string,
    ipAddress?: string
  ): Doctor | null {
    const doc = this.data.doctors.find(d => d.id === doctorId);
    if (!doc) return null;

    if (updates.degreesEn !== undefined) doc.degreesEn = updates.degreesEn.trim();
    if (updates.degreesBn !== undefined) doc.degreesBn = updates.degreesBn.trim();
    if (updates.currentWorkplaceEn !== undefined) doc.currentWorkplaceEn = updates.currentWorkplaceEn.trim();
    if (updates.currentWorkplaceBn !== undefined) doc.currentWorkplaceBn = updates.currentWorkplaceBn.trim();
    if (updates.experienceYears !== undefined && Number.isFinite(Number(updates.experienceYears))) {
      doc.experienceYears = Math.max(0, Math.min(80, Math.round(Number(updates.experienceYears))));
    }
    doc.updatedAt = new Date().toISOString();

    this.addAuditLog(
      'DOCTOR_PROFILE_UPDATED',
      'Doctor',
      doctorId,
      `Profile details updated for Dr. ${doc.nameEn}.`,
      actorId,
      actorName,
      { doctorId },
      ipAddress
    );
    this.save();
    return this.attachRating(doc);
  }

  createFacility(
    input: {
      nameEn: string;
      nameBn?: string;
      type: Facility['type'];
      division: string;
      district: string;
      area: string;
      addressEn: string;
      addressBn?: string;
      phone: string;
      email?: string;
      website?: string;
      latitude?: number | null;
      longitude?: number | null;
      descriptionEn?: string;
      descriptionBn?: string;
    },
    adminId: string,
    adminName: string,
    ipAddress?: string
  ): Facility {
    const id = `fac-${Date.now()}`;
    const hasCoords =
      typeof input.latitude === 'number' &&
      typeof input.longitude === 'number' &&
      !Number.isNaN(input.latitude) &&
      !Number.isNaN(input.longitude);

    const newFac: Facility = {
      id,
      nameEn: input.nameEn.trim(),
      nameBn: (input.nameBn || input.nameEn).trim(),
      type: input.type,
      division: input.division.trim().toLowerCase(),
      district: input.district.trim().toLowerCase(),
      area: input.area.trim(),
      addressEn: input.addressEn.trim(),
      addressBn: (input.addressBn || input.addressEn).trim(),
      latitude: hasCoords ? input.latitude! : null,
      longitude: hasCoords ? input.longitude! : null,
      locationVerified: hasCoords,
      phone: input.phone.trim(),
      email: (input.email || '').trim(),
      website: input.website?.trim() || undefined,
      imageUrl: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=600&auto=format&fit=crop&q=80',
      doctorCount: 0,
      descriptionEn: input.descriptionEn?.trim() || '',
      descriptionBn: input.descriptionBn?.trim() || ''
    };

    this.data.facilities.unshift(newFac);
    this.addAuditLog(
      'FACILITY_CREATED',
      'Facility',
      id,
      `Created ${newFac.type}: ${newFac.nameEn} (${newFac.area}, ${newFac.district}).`,
      adminId,
      adminName,
      { facilityId: id, type: newFac.type },
      ipAddress
    );
    this.save();
    return newFac;
  }

  updateFacility(
    facilityId: string,
    updates: Partial<Omit<Facility, 'id' | 'doctorCount'>>,
    adminId: string,
    adminName: string,
    ipAddress?: string
  ): Facility | null {
    const fac = this.data.facilities.find(f => f.id === facilityId);
    if (!fac) return null;

    if (updates.nameEn !== undefined) fac.nameEn = updates.nameEn.trim();
    if (updates.nameBn !== undefined) fac.nameBn = updates.nameBn.trim();
    if (updates.type && ['Hospital', 'Diagnostic Center', 'Clinic'].includes(updates.type)) {
      fac.type = updates.type;
    }
    if (updates.division !== undefined) fac.division = updates.division.trim().toLowerCase();
    if (updates.district !== undefined) fac.district = updates.district.trim().toLowerCase();
    if (updates.area !== undefined) fac.area = updates.area.trim();
    if (updates.addressEn !== undefined) fac.addressEn = updates.addressEn.trim();
    if (updates.addressBn !== undefined) fac.addressBn = updates.addressBn.trim();
    if (updates.phone !== undefined) fac.phone = updates.phone.trim();
    if (updates.email !== undefined) fac.email = updates.email.trim();
    if (updates.website !== undefined) fac.website = updates.website.trim();
    if (updates.descriptionEn !== undefined) fac.descriptionEn = updates.descriptionEn.trim();
    if (updates.descriptionBn !== undefined) fac.descriptionBn = updates.descriptionBn.trim();

    if (updates.latitude !== undefined && updates.longitude !== undefined) {
      if (
        typeof updates.latitude === 'number' &&
        typeof updates.longitude === 'number' &&
        updates.latitude >= -90 && updates.latitude <= 90 &&
        updates.longitude >= -180 && updates.longitude <= 180
      ) {
        fac.latitude = updates.latitude;
        fac.longitude = updates.longitude;
        fac.locationVerified = updates.locationVerified !== undefined ? Boolean(updates.locationVerified) : true;
      }
    } else if (updates.locationVerified !== undefined) {
      fac.locationVerified = Boolean(updates.locationVerified);
    }

    // Recalculate doctorCount from live chambers
    fac.doctorCount = this.data.doctors.filter(d => d.chambers.some(c => c.facilityId === fac.id)).length;

    this.addAuditLog(
      'FACILITY_UPDATED',
      'Facility',
      facilityId,
      `Updated facility "${fac.nameEn}" (${fac.area}, ${fac.district}).`,
      adminId,
      adminName,
      { facilityId },
      ipAddress
    );
    this.save();
    return fac;
  }

  updateDoctorVerification(
    doctorId: string,
    bmdcVerified: boolean,
    scheduleVerified: boolean,
    notes?: string,
    adminId?: string,
    options?: {
      verifiedStatus?: Doctor['verifiedStatus'];
      bmdcRegNo?: string;
      verificationSource?: string;
      adminName?: string;
      ipAddress?: string;
    }
  ): Doctor | null {
    const doc = this.data.doctors.find(d => d.id === doctorId);
    if (!doc) return null;

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];

    let targetStatus: Doctor['verifiedStatus'];
    if (options?.verifiedStatus && ['verified', 'pending_review', 'unverified', 'rejected', 'suspended'].includes(options.verifiedStatus)) {
      targetStatus = options.verifiedStatus;
    } else {
      targetStatus = bmdcVerified ? 'verified' : 'unverified';
    }

    doc.verifiedStatus = targetStatus;
    doc.bmdcVerified = targetStatus === 'verified' ? true : (targetStatus === 'rejected' || targetStatus === 'suspended' ? false : bmdcVerified);
    doc.scheduleVerified = targetStatus === 'rejected' || targetStatus === 'suspended' ? false : scheduleVerified;
    doc.lastVerifiedDate = todayStr;
    doc.verifiedAt = nowIso;
    doc.verifiedBy = options?.adminName || adminId || 'Admin';
    if (options?.verificationSource && options.verificationSource.trim()) {
      doc.verificationSource = options.verificationSource.trim();
    } else if (targetStatus === 'verified' && !doc.verificationSource) {
      doc.verificationSource = 'BMDC Manual Registry Review';
    }
    // Only update BMDC Reg No if explicitly provided by admin — NEVER fabricate
    if (options?.bmdcRegNo && options.bmdcRegNo.trim()) {
      doc.bmdcRegNo = options.bmdcRegNo.trim();
    }
    doc.updatedAt = nowIso;

    const recordStatus: VerificationRecord['status'] =
      targetStatus === 'verified' ? 'approved' : (targetStatus === 'pending_review' ? 'pending' : 'rejected');

    const vRecord: VerificationRecord = {
      id: `vr-${Date.now()}`,
      doctorId,
      doctorName: doc.nameEn,
      bmdcRegNo: doc.bmdcRegNo,
      verificationType: 'BMDC_LICENSE',
      verifiedByAdminId: adminId || 'admin',
      status: recordStatus,
      evidenceDetails: notes || `Verification status set to ${targetStatus}.`,
      verifiedAt: nowIso
    };
    this.data.verificationRecords.unshift(vRecord);

    const auditAction =
      targetStatus === 'verified' ? 'DOCTOR_VERIFY' :
      targetStatus === 'rejected' ? 'DOCTOR_REJECT' :
      targetStatus === 'suspended' ? 'DOCTOR_SUSPEND' : 'DOCTOR_VERIFICATION_UPDATED';

    this.addAuditLog(
      auditAction,
      'Doctor',
      doctorId,
      `Verification status set to "${targetStatus}" (BMDC: ${doc.bmdcVerified}, Schedule: ${doc.scheduleVerified}). ${notes || ''}`.trim(),
      adminId || 'admin',
      options?.adminName || 'Admin',
      { verifiedStatus: targetStatus, bmdcVerified: doc.bmdcVerified, scheduleVerified: doc.scheduleVerified },
      options?.ipAddress
    );
    this.save();
    return this.attachRating(doc);
  }

  createInformationReport(report: Omit<InformationReport, 'id' | 'createdAt' | 'status'>, ipAddress?: string): InformationReport {
    const newReport: InformationReport = {
      ...report,
      id: `rep-${Date.now()}`,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.data.informationReports.unshift(newReport);
    this.addAuditLog('REPORT_FILED', 'InformationReport', newReport.id, `Report for Dr. ${report.doctorName}: ${report.issueType}`, 'user', report.reporterName, { doctorId: report.doctorId, issueType: report.issueType }, ipAddress);
    this.save();
    return newReport;
  }

  getInformationReports(): InformationReport[] {
    return this.data.informationReports;
  }

  updateReportStatus(id: string, status: 'resolved' | 'dismissed', adminId?: string, adminName?: string, ipAddress?: string): boolean {
    const rep = this.data.informationReports.find(r => r.id === id);
    if (!rep) return false;
    rep.status = status;
    this.addAuditLog(
      'REPORT_MODERATED',
      'InformationReport',
      id,
      `Information report marked as "${status}" for Dr. ${rep.doctorName}.`,
      adminId || 'admin',
      adminName || 'Admin',
      { status, doctorId: rep.doctorId },
      ipAddress
    );
    this.save();
    return true;
  }

  // ----------------- VERIFIED PATIENT REVIEWS -----------------

  getDoctorRatingSummary(doctorId: string): DoctorRatingSummary {
    return this.ratingSummaryCache.get(doctorId) || {
      averageRating: null,
      reviewCount: 0,
      behaviorAverage: null,
      waitingTimeAverage: null
    };
  }

  getDoctorReviews(doctorId: string): Review[] {
    return (this.data.reviews || [])
      .filter(r => r.doctorId === doctorId && r.status === 'published')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getAllReviewsForAdmin(): Array<Review & { doctorNameEn?: string }> {
    const docNameMap = new Map(this.data.doctors.map(d => [d.id, d.nameEn]));
    return (this.data.reviews || [])
      .map(r => ({ ...r, doctorNameEn: docNameMap.get(r.doctorId) || r.doctorId }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getPatientEligibleAppointmentsForReview(doctorId: string, patientUserId: string, patientPhone?: string): Appointment[] {
    const reviewedIds = new Set((this.data.reviews || []).map(r => r.appointmentId));
    const normUserPhone = patientPhone ? normalizeBangladeshMobile(patientPhone) : null;
    return this.data.appointments.filter(a => {
      if (a.doctorId !== doctorId || a.status !== 'Completed') return false;
      if (reviewedIds.has(a.id)) return false;
      if (a.patientUserId === patientUserId) return true;
      if (normUserPhone && normalizeBangladeshMobile(a.patientPhone) === normUserPhone) return true;
      return false;
    });
  }

  getPatientReviews(patientUserId: string): Review[] {
    return (this.data.reviews || []).filter(r => r.patientUserId === patientUserId);
  }

  createReview(input: {
    doctorId: string;
    appointmentId: string;
    patientUserId: string;
    patientName: string;
    patientPhone?: string;
    overallRating: number;
    behaviorRating?: number;
    waitingTimeRating?: number;
    comment?: string;
    ipAddress?: string;
  }): Review {
    const overall = Math.round(Number(input.overallRating));
    if (!Number.isFinite(overall) || overall < 1 || overall > 5) {
      throw new Error('INVALID_RATING');
    }

    const apt = this.data.appointments.find(a => a.id === input.appointmentId);
    if (!apt || apt.doctorId !== input.doctorId) {
      throw new Error('APPOINTMENT_NOT_FOUND');
    }

    // Ownership verification
    const normUserPhone = input.patientPhone ? normalizeBangladeshMobile(input.patientPhone) : null;
    const normAptPhone = normalizeBangladeshMobile(apt.patientPhone);
    const ownsAppointment =
      apt.patientUserId === input.patientUserId ||
      (normUserPhone !== null && normAptPhone === normUserPhone);

    if (!ownsAppointment) {
      throw new Error('UNAUTHORIZED_REVIEW');
    }

    // Strict verified-patient rule: ONLY Completed appointments may be reviewed
    if (apt.status !== 'Completed') {
      throw new Error('APPOINTMENT_NOT_COMPLETED');
    }

    // Prevent duplicate reviews for the same appointment
    const existing = (this.data.reviews || []).find(r => r.appointmentId === input.appointmentId);
    if (existing) {
      throw new Error('DUPLICATE_REVIEW');
    }

    const clampOptional = (val?: number): number | undefined => {
      if (val === undefined || val === null) return undefined;
      const n = Math.round(Number(val));
      return n >= 1 && n <= 5 ? n : undefined;
    };

    const now = new Date().toISOString();
    const review: Review = {
      id: `rev-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      doctorId: input.doctorId,
      patientUserId: input.patientUserId,
      patientName: input.patientName,
      appointmentId: input.appointmentId,
      overallRating: overall,
      behaviorRating: clampOptional(input.behaviorRating),
      waitingTimeRating: clampOptional(input.waitingTimeRating),
      comment: (input.comment || '').trim(),
      verifiedPatient: true,
      status: 'published',
      createdAt: now,
      updatedAt: now
    };

    this.data.reviews.unshift(review);
    this.addAuditLog(
      'REVIEW_CREATED',
      'Review',
      review.id,
      `Verified patient review (${overall}/5) posted for doctor ${input.doctorId} via completed appointment ${input.appointmentId}.`,
      input.patientUserId,
      input.patientName,
      { doctorId: input.doctorId, appointmentId: input.appointmentId, overallRating: overall },
      input.ipAddress
    );
    this.save();
    return review;
  }

  deleteReview(reviewId: string, actor: { id: string; name: string; role: Role }, ipAddress?: string): 'deleted' | 'not_found' | 'forbidden' {
    const idx = (this.data.reviews || []).findIndex(r => r.id === reviewId);
    if (idx === -1) return 'not_found';
    const target = this.data.reviews[idx];
    if (actor.role !== 'admin' && target.patientUserId !== actor.id) {
      return 'forbidden';
    }
    this.data.reviews.splice(idx, 1);
    this.addAuditLog(
      'REVIEW_DELETED',
      'Review',
      reviewId,
      `Review removed by ${actor.role} (${actor.name}).`,
      actor.id,
      actor.name,
      { doctorId: target.doctorId },
      ipAddress
    );
    this.save();
    return 'deleted';
  }

  moderateReview(
    reviewId: string,
    status: 'published' | 'hidden' | 'removed',
    adminId: string,
    adminName: string,
    note?: string,
    ipAddress?: string
  ): Review | null {
    const review = (this.data.reviews || []).find(r => r.id === reviewId);
    if (!review) return null;

    review.status = status;
    review.moderationNote = note ? note.trim() : review.moderationNote;
    review.updatedAt = new Date().toISOString();

    this.addAuditLog(
      'REVIEW_MODERATED',
      'Review',
      reviewId,
      `Review status set to "${status}". Note: ${note || 'N/A'}`,
      adminId,
      adminName,
      { doctorId: review.doctorId, status },
      ipAddress
    );
    this.save();
    return review;
  }

  // ----------------- ADMIN ANALYTICS & USER GOVERNANCE -----------------

  getAllUsersSafe(): Array<
    Omit<StoredUserRecord, 'passwordHash'> & {
      hasPassword: boolean;
      appointmentCount: number;
      assignedDoctorNameEn?: string;
      assignedDoctorDepartment?: string;
    }
  > {
    const docMap = new Map(this.data.doctors.map(d => [d.id, d]));
    return this.data.users.map(({ passwordHash, ...safe }) => {
      const normPhone = normalizeBangladeshMobile(safe.phone);
      let appointmentCount = 0;
      if (safe.role === 'doctor' && safe.assignedDoctorId) {
        appointmentCount = this.data.appointments.filter(a => a.doctorId === safe.assignedDoctorId).length;
      } else {
        appointmentCount = this.data.appointments.filter(a => {
          if (a.patientUserId === safe.id) return true;
          if (normPhone && normalizeBangladeshMobile(a.patientPhone) === normPhone) return true;
          return false;
        }).length;
      }
      const assignedDoc = safe.assignedDoctorId ? docMap.get(safe.assignedDoctorId) : undefined;
      return {
        ...safe,
        hasPassword: Boolean(passwordHash),
        appointmentCount,
        assignedDoctorNameEn: assignedDoc?.nameEn,
        assignedDoctorDepartment: assignedDoc?.department
      };
    });
  }

  updateUserRole(
    userId: string,
    newRole: Role,
    adminId: string,
    adminName: string,
    ipAddress?: string,
    assignedDoctorId?: string | null
  ): Omit<StoredUserRecord, 'passwordHash'> | null {
    const user = this.data.users.find(u => u.id === userId);
    if (!user) return null;
    const prevRole = user.role;
    user.role = newRole;
    if (newRole === 'doctor' && assignedDoctorId !== undefined) {
      if (assignedDoctorId && this.data.doctors.some(d => d.id === assignedDoctorId)) {
        user.assignedDoctorId = assignedDoctorId;
      } else if (!assignedDoctorId) {
        delete user.assignedDoctorId;
      }
    } else if (newRole !== 'doctor') {
      delete user.assignedDoctorId;
    }
    user.updatedAt = new Date().toISOString();
    this.addAuditLog(
      'USER_ROLE_CHANGED',
      'User',
      userId,
      `User role updated from ${prevRole} to ${newRole}.`,
      adminId,
      adminName,
      { prevRole, newRole, assignedDoctorId: user.assignedDoctorId || null },
      ipAddress
    );
    this.save();
    const { passwordHash: _p, ...safe } = user;
    return safe;
  }

  getAdminAnalytics() {
    const doctors = this.data.doctors;
    const facilities = this.data.facilities;
    const users = this.data.users;
    const appointments = this.data.appointments;
    const reviews = this.data.reviews || [];
    const reports = this.data.informationReports || [];

    const verificationCounts = {
      verified: 0,
      pending_review: 0,
      unverified: 0,
      rejected: 0,
      suspended: 0
    };
    let doctorsOnLeave = 0;
    let totalChambers = 0;
    for (const d of doctors) {
      if (d.onLeave) doctorsOnLeave++;
      totalChambers += (d.chambers || []).length;
      const status = d.verifiedStatus || (d.bmdcVerified ? 'verified' : 'unverified');
      if (status in verificationCounts) {
        verificationCounts[status as keyof typeof verificationCounts]++;
      } else {
        verificationCounts.unverified++;
      }
    }

    const appointmentStatusCounts: Record<Appointment['status'], number> = {
      Pending: 0,
      Confirmed: 0,
      Rescheduled: 0,
      Cancelled: 0,
      Completed: 0,
      'No-show': 0
    };
    const dailyMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();
    const doctorBookingCounts = new Map<string, { doctorId: string; nameEn: string; department: string; count: number }>();

    for (const a of appointments) {
      if (a.status in appointmentStatusCounts) {
        appointmentStatusCounts[a.status]++;
      }
      const dayKey = (a.appointmentDate || a.createdAt || '').slice(0, 10);
      if (dayKey) {
        dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + 1);
        const monthKey = dayKey.slice(0, 7);
        monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);
      }
      const existingDoc = doctorBookingCounts.get(a.doctorId);
      if (existingDoc) {
        existingDoc.count++;
      } else {
        doctorBookingCounts.set(a.doctorId, {
          doctorId: a.doctorId,
          nameEn: a.doctorNameEn,
          department: a.doctorDepartment || '',
          count: 1
        });
      }
    }

    // Real district-wise doctor distribution
    const districtDocSets = new Map<string, Set<string>>();
    for (const d of doctors) {
      for (const ch of d.chambers || []) {
        const dist = (ch.district || 'unspecified').trim().toLowerCase();
        if (!dist) continue;
        if (!districtDocSets.has(dist)) districtDocSets.set(dist, new Set());
        districtDocSets.get(dist)!.add(d.id);
      }
    }
    const districtWiseDoctors = Array.from(districtDocSets.entries())
      .map(([district, set]) => ({ district, count: set.size }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    // Facility division & type breakdown
    const facDivisionMap = new Map<string, number>();
    const facTypeMap = new Map<string, number>();
    for (const f of facilities) {
      const div = (f.division || 'other').toLowerCase();
      facDivisionMap.set(div, (facDivisionMap.get(div) || 0) + 1);
      facTypeMap.set(f.type, (facTypeMap.get(f.type) || 0) + 1);
    }

    // Top searched specialties (real runtime searches; if none yet, show top specialties by doctor supply with explicit label)
    const searchedList = Array.from(this.specialtySearchCounts.entries())
      .map(([specialty, count]) => ({ specialty, count, source: 'live_searches' as const }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const specialtySupplyCounts = new Map<string, number>();
    for (const d of doctors) {
      for (const sp of d.specialties || []) {
        specialtySupplyCounts.set(sp, (specialtySupplyCounts.get(sp) || 0) + 1);
      }
    }
    const topSpecialtiesBySupply = Array.from(specialtySupplyCounts.entries())
      .map(([specialty, count]) => ({ specialty, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      totals: {
        doctors: doctors.length,
        chambers: totalChambers,
        doctorsOnLeave,
        facilities: facilities.length,
        patients: users.filter(u => u.role === 'patient').length,
        doctorAccounts: users.filter(u => u.role === 'doctor').length,
        adminAccounts: users.filter(u => u.role === 'admin').length,
        users: users.length,
        appointments: appointments.length,
        pendingAppointments: appointmentStatusCounts.Pending,
        verifiedDoctors: verificationCounts.verified,
        pendingVerificationDoctors: verificationCounts.pending_review + verificationCounts.unverified,
        rejectedDoctors: verificationCounts.rejected,
        suspendedDoctors: verificationCounts.suspended,
        reviews: reviews.length,
        publishedReviews: reviews.filter(r => r.status === 'published').length,
        pendingReports: reports.filter(r => r.status === 'pending').length
      },
      appointmentStatusBreakdown: appointmentStatusCounts,
      verificationStatusBreakdown: verificationCounts,
      facilitiesByDivision: Array.from(facDivisionMap.entries())
        .map(([division, count]) => ({ division, count }))
        .sort((a, b) => b.count - a.count),
      facilityTypes: Array.from(facTypeMap.entries())
        .map(([type, count]) => ({ type, count })),
      dailyAppointments: Array.from(dailyMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-14),
      monthlyAppointments: Array.from(monthlyMap.entries())
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => a.month.localeCompare(b.month))
        .slice(-12),
      districtWiseDoctors,
      topSearchedSpecialties: searchedList,
      topSpecialtiesBySupply,
      mostBookedDoctors: Array.from(doctorBookingCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 8)
    };
  }

  previewCsvDoctors(rows: any[]) {
    let validRows = 0;
    let missingNames = 0;
    const missingFieldsSummary = {
      department: 0,
      hospital: 0,
      sittingTime: 0,
      daysAvailable: 0,
      onLeave: 0,
      profileUrl: 0
    };

    const existingMap = new Map<string, Doctor>();
    this.data.doctors.forEach(d => {
      const norm = d.nameEn.toLowerCase().replace(/^(dr\.|dr|prof\.|prof|professor\.|professor)\s+/i, '').replace(/[^a-z0-9]/g, '');
      existingMap.set(norm, d);
      existingMap.set(d.nameEn.toLowerCase().trim(), d);
    });

    const duplicates: Array<{ row: number; name: string; existingId: string; existingName: string; action: 'update' | 'skip' }> = [];
    const sampleValid: Array<{ row: number; name: string; department: string; hospital: string; profileUrl: string; willBe: 'add' | 'update' | 'skip' }> = [];

    rows.forEach((row, idx) => {
      const rowNum = idx + 1;
      const rawName = (row['Doctor Name'] || row.doctor_name || row.name || '').trim();
      const dept = (row.Department || row.department || row.specialty || '').trim();
      const hospital = (row.Hospital || row.hospital || row.facility || '').trim();
      const sittingTime = (row['Sitting Time'] || row.sitting_time || '').trim();
      const daysAvailable = (row['Days Available'] || row.days_available || '').trim();
      const onLeave = (row['On Leave'] || row.on_leave || '').trim();
      const profileUrl = (row['Profile URL'] || row.profile_url || row.url || '').trim();

      if (!rawName) {
        missingNames++;
        return;
      }

      validRows++;
      if (!dept) missingFieldsSummary.department++;
      if (!hospital) missingFieldsSummary.hospital++;
      if (!sittingTime) missingFieldsSummary.sittingTime++;
      if (!daysAvailable) missingFieldsSummary.daysAvailable++;
      if (!onLeave) missingFieldsSummary.onLeave++;
      if (!profileUrl) missingFieldsSummary.profileUrl++;

      const norm = rawName.toLowerCase().replace(/^(dr\.|dr|prof\.|prof|professor\.|professor)\s+/i, '').replace(/[^a-z0-9]/g, '');
      const existing = existingMap.get(norm) || existingMap.get(rawName.toLowerCase());

      if (existing) {
        const needsUpdate = (profileUrl && existing.profileUrl !== profileUrl) ||
                            (dept && (!existing.department || !existing.department.toLowerCase().includes(dept.toLowerCase()))) ||
                            (hospital && !existing.currentWorkplaceEn);
        duplicates.push({
          row: rowNum,
          name: rawName,
          existingId: existing.id,
          existingName: existing.nameEn,
          action: needsUpdate ? 'update' : 'skip'
        });
        if (sampleValid.length < 5) {
          sampleValid.push({
            row: rowNum,
            name: rawName,
            department: dept || '(not in CSV)',
            hospital: hospital || '(not in CSV)',
            profileUrl: profileUrl || '(none)',
            willBe: needsUpdate ? 'update' : 'skip'
          });
        }
      } else {
        if (sampleValid.length < 10) {
          sampleValid.push({
            row: rowNum,
            name: rawName,
            department: dept || '(not in CSV)',
            hospital: hospital || '(not in CSV)',
            profileUrl: profileUrl || '(none)',
            willBe: 'add'
          });
        }
      }
    });

    return {
      totalRows: rows.length,
      validRows,
      missingNames,
      missingFieldsSummary,
      duplicatesCount: duplicates.length,
      duplicates,
      sampleValid,
      columnMapping: {
        'Doctor Name': 'Doctor name (nameEn, nameBn, titleEn, titleBn) [Required]',
        'Department': 'Medical specialty (department, specialties) [Preserved when present]',
        'Hospital': 'Current workplace (currentWorkplaceEn, currentWorkplaceBn) [Preserved when present]',
        'Sitting Time': 'Chamber schedule consultation hours [Preserved as empty if not in CSV]',
        'Days Available': 'Chamber schedule weekly days [Preserved as empty if not in CSV]',
        'On Leave': 'Doctor leave notice (onLeave) [Preserved as empty/null if not in CSV]'
      }
    };
  }

  importCsvDoctors(rows: any[], filename: string, user: string): ImportJob {
    let added = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const errors: Array<{ row: number; reason: string; data?: any }> = [];

    const existingMap = new Map<string, Doctor>();
    this.data.doctors.forEach(d => {
      const norm = d.nameEn.toLowerCase().replace(/^(dr\.|dr|prof\.|prof|professor\.|professor)\s+/i, '').replace(/[^a-z0-9]/g, '');
      existingMap.set(norm, d);
      existingMap.set(d.nameEn.toLowerCase().trim(), d);
    });

    const isContinental = filename.toLowerCase().includes('continental');
    const prefix = isContinental ? 'doc-cont' : 'doc-imp';

    const femaleIndicators = [
      'ms.', 'fatema', 'nargis', 'farjana', 'rezoana', 'afreed', 'samsun',
      'tajkia', 'salina', 'elena', 'israt', 'lubna', 'asma', 'nasrin',
      'sadeka', 'samiha', 'afsana', 'syeda', 'nusrat', 'zeenat', 'fatima',
      'atiya', 'ashia', 'taslima', 'runa', 'suraiya', 'gulshan', 'shahnaz',
      'parisa', 'sinthia', 'musrat', 'farhana', 'anjuman', 'saira', 'hazera',
      'nilufar', 'afsari', 'polly', 'sohana', 'mahfuza', 'amina', 'tasneem',
      'anisa', 'naima', 'tangia', 'lutfun', 'spina', 'salma', 'shobnom', 'jhinuk'
    ];

    rows.forEach((row, idx) => {
      const rowNum = idx + 1;
      const rawName = (row['Doctor Name'] || row.doctor_name || row.name || '').trim();
      const dept = (row.Department || row.department || row.specialty || '').trim();
      const hospital = (row.Hospital || row.hospital || row.facility || '').trim();
      const sittingTime = (row['Sitting Time'] || row.sitting_time || '').trim();
      const daysAvailable = (row['Days Available'] || row.days_available || '').trim();
      const onLeave = (row['On Leave'] || row.on_leave || '').trim();
      const profileUrl = (row['Profile URL'] || row.profile_url || row.url || '').trim();

      if (!rawName) {
        failed++;
        errors.push({ row: rowNum, reason: 'Doctor name is empty or missing' });
        return;
      }

      const norm = rawName.toLowerCase().replace(/^(dr\.|dr|prof\.|prof|professor\.|professor)\s+/i, '').replace(/[^a-z0-9]/g, '');
      const existingDoc = existingMap.get(norm) || existingMap.get(rawName.toLowerCase());

      // If doctor already exists in database, preserve existing rich verified data!
      // Only merge newly provided fields (e.g. secondary department, workplace, or profileUrl)
      if (existingDoc) {
        let wasUpdated = false;
        if (profileUrl && existingDoc.profileUrl !== profileUrl) {
          existingDoc.profileUrl = profileUrl;
          wasUpdated = true;
        }
        if (dept && (!existingDoc.department || !existingDoc.department.toLowerCase().includes(dept.toLowerCase()))) {
          existingDoc.department = existingDoc.department ? `${existingDoc.department}, ${dept}` : dept;
          const newSlugs = mapDepartmentToSpecialty(dept);
          newSlugs.forEach(slug => {
            if (!existingDoc.specialties.includes(slug)) existingDoc.specialties.push(slug);
            if (!existingDoc.specialtyIds.includes(slug)) existingDoc.specialtyIds.push(slug);
          });
          wasUpdated = true;
        }
        if (hospital && !existingDoc.currentWorkplaceEn) {
          existingDoc.currentWorkplaceEn = hospital;
          existingDoc.currentWorkplaceBn = transliterateOrTranslateName(hospital);
          wasUpdated = true;
        }
        if (wasUpdated) {
          existingDoc.updatedAt = new Date().toISOString();
          updated++;
        } else {
          skipped++;
        }
        return;
      }

      // Create new doctor without inventing missing info
      const newId = `${prefix}-${added + 1}`;
      const titleEn = rawName.startsWith('Prof') 
        ? 'Professor' 
        : (rawName.startsWith('Brig') ? 'Brig. Gen.' : (rawName.startsWith('Ms') ? 'Specialist' : 'Doctor'));
      const titleBn = rawName.startsWith('Prof') 
        ? 'অধ্যাপক' 
        : (rawName.startsWith('Brig') ? 'ব্রিগেডিয়ার জেনারেল' : (rawName.startsWith('Ms') ? 'বিশেষজ্ঞ' : 'চিকিৎসক'));
      const specialtySlugs = dept ? mapDepartmentToSpecialty(dept) : [];

      const lowerName = rawName.toLowerCase();
      const isFemale = femaleIndicators.some(w => lowerName.includes(w));

      const newDoc: Doctor = {
        id: newId,
        nameEn: rawName,
        nameBn: transliterateOrTranslateName(rawName),
        titleEn,
        titleBn,
        degreesEn: '', // Not in CSV - do not invent
        degreesBn: '',
        currentWorkplaceEn: hospital, // Populated from CSV
        currentWorkplaceBn: hospital ? transliterateOrTranslateName(hospital) : '',
        bmdcRegNo: '', // Not in CSV - do not invent
        experienceYears: 0, // Not in CSV - do not invent
        verifiedStatus: 'unverified',
        bmdcVerified: false,
        scheduleVerified: false,
        lastVerifiedDate: new Date().toISOString().split('T')[0],
        avatarUrl: isFemale
          ? `https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=300&auto=format&fit=crop&q=80`
          : `https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=300&auto=format&fit=crop&q=80`,
        gender: isFemale ? 'female' : 'male',
        onLeave: onLeave && onLeave !== 'No' ? onLeave : null,
        department: dept,
        specialties: specialtySlugs,
        specialtyIds: specialtySlugs,
        chambers: [], // Empty - do not invent chamber locations or schedules
        profileUrl: profileUrl || undefined,
        createdAt: new Date().toISOString()
      };

      this.data.doctors.push(newDoc);
      existingMap.set(norm, newDoc);
      added++;
    });

    const job: ImportJob = {
      id: `job-${Date.now()}`,
      filename,
      totalRows: rows.length,
      importedCount: added,
      addedCount: added,
      updatedCount: updated,
      skippedCount: skipped,
      failedCount: failed,
      skippedDuplicates: skipped + updated,
      errorCount: errors.length,
      errors,
      createdAt: new Date().toISOString(),
      createdBy: user
    };

    this.data.importJobs.unshift(job);
    this.addAuditLog(
      'CSV_IMPORT',
      'ImportJob',
      job.id,
      `Imported: added ${added}, updated ${updated}, skipped ${skipped}, failed ${failed}`,
      user,
      user
    );
    this.save();
    return job;
  }

  getAuditLogs(): AuditLog[] {
    return this.data.auditLogs;
  }

  addAuditLog(
    action: string,
    entityType: string,
    entityId: string,
    details: string,
    userId: string,
    userName: string,
    metadata?: Record<string, string | number | boolean | null | undefined>,
    ipAddress?: string
  ) {
    this.data.auditLogs.unshift({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId,
      userName,
      action,
      entityType,
      entityId,
      details,
      metadata,
      ipAddress,
      timestamp: new Date().toISOString()
    });
    // Keep audit log bounded so JSON storage stays fast
    if (this.data.auditLogs.length > 1000) {
      this.data.auditLogs.length = 1000;
    }
  }

  getUserByEmail(email: string): StoredUserRecord | undefined {
    if (!email) return undefined;
    return this.data.users.find(u => (u.email || '').toLowerCase() === email.toLowerCase());
  }

  getUserById(id: string): StoredUserRecord | undefined {
    return this.data.users.find(u => u.id === id);
  }

  getUserByRole(role: 'doctor' | 'admin'): StoredUserRecord | undefined {
    return this.data.users.find(u => u.role === role);
  }

  getUserByPhone(rawPhone: string, role?: 'patient' | 'doctor' | 'admin'): StoredUserRecord | undefined {
    const normalized = normalizeBangladeshMobile(rawPhone);
    if (!normalized) return undefined;
    return this.data.users.find(u => {
      if (role && u.role !== role) return false;
      const storedNorm = normalizeBangladeshMobile(u.phone);
      return storedNorm === normalized;
    });
  }

  createPatientUser(input: { name: string; phone: string; passwordHash: string }): StoredUserRecord {
    const normalizedPhone = normalizeBangladeshMobile(input.phone);
    if (!normalizedPhone) {
      throw new Error('INVALID_MOBILE');
    }

    // Enforce unique mobile number at the database layer across all user records
    const existing = this.getUserByPhone(normalizedPhone);
    if (existing) {
      throw new Error('DUPLICATE_MOBILE');
    }

    const now = new Date().toISOString();
    const newUser: StoredUserRecord = {
      id: `usr-patient-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      name: input.name.trim(),
      email: '',
      phone: normalizedPhone,
      role: 'patient',
      passwordHash: input.passwordHash,
      createdAt: now,
      updatedAt: now
    };

    this.data.users.push(newUser);
    this.addAuditLog(
      'PATIENT_REGISTERED',
      'User',
      newUser.id,
      `Patient account registered with mobile ${normalizedPhone}.`,
      newUser.id,
      newUser.name
    );
    this.save();
    return newUser;
  }

  updateUserPassword(userId: string, passwordHash: string): StoredUserRecord | null {
    const user = this.data.users.find(u => u.id === userId);
    if (!user) return null;

    user.passwordHash = passwordHash;
    user.updatedAt = new Date().toISOString();
    this.addAuditLog(
      'PASSWORD_UPDATED',
      'User',
      user.id,
      `Password updated securely for user ${user.phone}.`,
      user.id,
      user.name
    );
    this.save();
    return user;
  }
}

// Great-circle Haversine distance in KM
function calculateHaversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const WEEKDAY_TOKENS: Record<number, string[]> = {
  0: ['sun', 'sunday', 'রবি'],
  1: ['mon', 'monday', 'সোম'],
  2: ['tue', 'tuesday', 'মঙ্গল'],
  3: ['wed', 'wednesday', 'বুধ'],
  4: ['thu', 'thursday', 'বৃহ'],
  5: ['fri', 'friday', 'শুক্র'],
  6: ['sat', 'saturday', 'শনি']
};

function getDhakaDayOfWeek(offsetDays = 0): number {
  const nowUtc = Date.now() + (6 * 60 * 60 * 1000) + (offsetDays * 24 * 60 * 60 * 1000);
  return new Date(nowUtc).getUTCDay();
}

function parseDateString(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isChamberOffOnDay(chamber: Chamber, dayOfWeek: number): boolean {
  const offText = (chamber.offDayText || '').toLowerCase();
  if (!offText) return false;
  const tokens = WEEKDAY_TOKENS[dayOfWeek] || [];
  return tokens.some(tok => offText.includes(tok));
}

function matchesScheduleDayOfWeek(scheduleDay: string | number | undefined, targetDow: number): boolean {
  if (scheduleDay === undefined || scheduleDay === null) return false;
  if (typeof scheduleDay === 'number') return scheduleDay === targetDow;
  const trimmed = String(scheduleDay).trim().toLowerCase();
  if (/^[0-6]$/.test(trimmed)) return Number(trimmed) === targetDow;
  const tokens = WEEKDAY_TOKENS[targetDow] || [];
  return tokens.some(tok => trimmed === tok || trimmed.startsWith(tok));
}

function isDoctorAvailableOnDay(doc: Doctor, dayOfWeek: number): boolean {
  if (doc.onLeave) return false;
  if (!doc.chambers || doc.chambers.length === 0) return false;
  return doc.chambers.some(ch => {
    if (isChamberOffOnDay(ch, dayOfWeek)) return false;
    const activeSchedules = (ch.schedules || []).filter(s => s.active !== false);
    if (activeSchedules.length > 0) {
      return activeSchedules.some(s => matchesScheduleDayOfWeek(s.dayOfWeek, dayOfWeek));
    }
    // If chamber has no structured schedules, assume available unless explicitly off
    return true;
  });
}

function getDaysUntilNextAvailable(doc: Doctor, todayDow: number): number {
  if (doc.onLeave || !doc.chambers || doc.chambers.length === 0) return 99;
  for (let offset = 0; offset < 7; offset++) {
    if (isDoctorAvailableOnDay(doc, (todayDow + offset) % 7)) {
      return offset;
    }
  }
  return 99;
}

function parseMinutes(timeStr: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function generateTimeRangeSlots(startStr: string, endStr: string, stepMinutes = 30): string[] {
  const start = parseMinutes(startStr);
  const end = parseMinutes(endStr);
  if (start === null || end === null || end <= start) {
    return ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30'];
  }
  const slots: string[] = [];
  for (let cur = start; cur < end; cur += stepMinutes) {
    const hh = String(Math.floor(cur / 60)).padStart(2, '0');
    const mm = String(cur % 60).padStart(2, '0');
    slots.push(`${hh}:${mm}`);
  }
  return slots.length > 0 ? slots : ['17:00', '17:30', '18:00'];
}

function formatTime12h(time24: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!m) return time24;
  let h = parseInt(m[1], 10);
  const min = m[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${min} ${suffix}`;
}

export const db = new DatabaseManager();
