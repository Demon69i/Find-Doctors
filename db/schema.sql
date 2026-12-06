-- Find Doctor Bangladesh (ডাক্তার খুঁজুন) — PostgreSQL Production Schema
-- Safe, normalized relational design mirroring the existing JSON catalog & runtime collections.
-- Supports strict double-booking prevention, BMDC verification auditability, and verified patient reviews.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users (Patients authenticate strictly via mobile_number + password_hash)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  mobile_number VARCHAR(20) UNIQUE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('patient', 'doctor', 'admin')),
  password_hash TEXT,
  assigned_doctor_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile_number);

-- 2. patients (Extended patient profile metadata linked 1:1 with users)
CREATE TABLE IF NOT EXISTS patients (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  mobile_number VARCHAR(20) NOT NULL UNIQUE,
  gender VARCHAR(16),
  age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 130)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. facilities (Hospitals, Diagnostic Centres, Private Clinics)
CREATE TABLE IF NOT EXISTS facilities (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  type VARCHAR(64) NOT NULL,
  division VARCHAR(64),
  district VARCHAR(64),
  area VARCHAR(128),
  address_en TEXT,
  address_bn TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  location_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone VARCHAR(64),
  email TEXT,
  website TEXT,
  image_url TEXT,
  description_en TEXT,
  description_bn TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facilities_location ON facilities(division, district);
CREATE INDEX IF NOT EXISTS idx_facilities_coords ON facilities(latitude, longitude);

-- 4. doctors (Preserves all verified fields without fabricating missing data)
CREATE TABLE IF NOT EXISTS doctors (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  title_en TEXT,
  title_bn TEXT,
  degrees_en TEXT,
  degrees_bn TEXT,
  current_workplace_en TEXT,
  current_workplace_bn TEXT,
  department TEXT,
  specialties TEXT[] NOT NULL DEFAULT '{}',
  bmdc_reg_no VARCHAR(64),
  experience_years INTEGER NOT NULL DEFAULT 0,
  gender VARCHAR(16),
  verified_status VARCHAR(24) NOT NULL DEFAULT 'unverified'
    CHECK (verified_status IN ('verified', 'pending_review', 'unverified', 'rejected', 'suspended')),
  bmdc_verified BOOLEAN NOT NULL DEFAULT FALSE,
  schedule_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  verified_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  verification_source TEXT,
  last_verified_date DATE,
  on_leave TEXT,
  bio_en TEXT,
  bio_bn TEXT,
  profile_url TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doctors_verified_status ON doctors(verified_status);
CREATE INDEX IF NOT EXISTS idx_doctors_specialties ON doctors USING GIN (specialties);
CREATE INDEX IF NOT EXISTS idx_doctors_department ON doctors(department);

-- 5. doctor_facilities (Chambers / Practice locations connecting doctors and facilities)
CREATE TABLE IF NOT EXISTS doctor_facilities (
  id TEXT PRIMARY KEY,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  facility_id TEXT REFERENCES facilities(id) ON DELETE SET NULL,
  chamber_name_en TEXT NOT NULL,
  chamber_name_bn TEXT NOT NULL,
  facility_name_en TEXT,
  facility_name_bn TEXT,
  division VARCHAR(64),
  district VARCHAR(64),
  area VARCHAR(128),
  address_en TEXT,
  address_bn TEXT,
  room_no VARCHAR(64),
  consultation_fee INTEGER,
  follow_up_fee INTEGER,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  location_verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_verified_date DATE,
  booking_phone VARCHAR(64),
  sitting_time_text TEXT,
  off_day_text TEXT,
  appointment_info TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doctor_facilities_doctor ON doctor_facilities(doctor_id);
CREATE INDEX IF NOT EXISTS idx_doctor_facilities_facility ON doctor_facilities(facility_id);
CREATE INDEX IF NOT EXISTS idx_doctor_facilities_geo ON doctor_facilities(division, district);

-- 6. doctor_schedules (Recurring weekly consultation windows per chamber)
CREATE TABLE IF NOT EXISTS doctor_schedules (
  id TEXT PRIMARY KEY,
  chamber_id TEXT NOT NULL REFERENCES doctor_facilities(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  day_of_week_bn VARCHAR(32),
  start_time VARCHAR(16) NOT NULL,
  end_time VARCHAR(16) NOT NULL,
  max_patients_per_session INTEGER NOT NULL DEFAULT 20,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 30,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_doctor_schedules_chamber ON doctor_schedules(chamber_id, day_of_week);

-- 7. appointment_slots (Materialized date-specific slot inventory for high-concurrency booking)
CREATE TABLE IF NOT EXISTS appointment_slots (
  id TEXT PRIMARY KEY,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  chamber_id TEXT NOT NULL REFERENCES doctor_facilities(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL,
  slot_time VARCHAR(32) NOT NULL,
  is_booked BOOLEAN NOT NULL DEFAULT FALSE,
  booked_appointment_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (doctor_id, chamber_id, slot_date, slot_time)
);

-- 8. appointments (Full lifecycle + partial unique index preventing active slot double-booking)
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  appointment_number VARCHAR(64) NOT NULL UNIQUE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
  chamber_id TEXT NOT NULL REFERENCES doctor_facilities(id) ON DELETE RESTRICT,
  patient_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL,
  patient_phone VARCHAR(24) NOT NULL,
  patient_email TEXT,
  patient_gender VARCHAR(16),
  patient_age INTEGER,
  appointment_date DATE NOT NULL,
  slot_time VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Confirmed', 'Rescheduled', 'Cancelled', 'Completed', 'No-show')),
  notes TEXT,
  cancel_reason TEXT,
  reschedule_reason TEXT,
  consultation_fee INTEGER,
  time_zone VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Strict database-level double-booking prevention:
-- No two active (Pending, Confirmed, Rescheduled) appointments may occupy the same doctor+chamber+date+slot.
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_unique_active_slot
  ON appointments (doctor_id, chamber_id, appointment_date, slot_time)
  WHERE status IN ('Pending', 'Confirmed', 'Rescheduled');

CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_user_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments(doctor_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);

-- 9. reviews (Verified Patient Reviews strictly tied 1:1 to a Completed appointment)
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL,
  appointment_id TEXT NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
  overall_rating SMALLINT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  behavior_rating SMALLINT CHECK (behavior_rating IS NULL OR behavior_rating BETWEEN 1 AND 5),
  waiting_time_rating SMALLINT CHECK (waiting_time_rating IS NULL OR waiting_time_rating BETWEEN 1 AND 5),
  comment TEXT,
  verified_patient BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(24) NOT NULL DEFAULT 'published'
    CHECK (status IN ('published', 'hidden', 'removed')),
  moderation_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_doctor_status ON reviews(doctor_id, status);

-- 10. verification_records (Historical audit trail for BMDC and schedule checks)
CREATE TABLE IF NOT EXISTS verification_records (
  id TEXT PRIMARY KEY,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  bmdc_reg_no VARCHAR(64),
  verification_type VARCHAR(32) NOT NULL,
  verified_by_admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('approved', 'rejected', 'pending', 'suspended')),
  evidence_details TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_records_doctor ON verification_records(doctor_id, verified_at DESC);

-- 11. audit_logs (Security, moderation, verification, and operational traceability — never stores secrets)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT NOT NULL,
  metadata JSONB,
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
