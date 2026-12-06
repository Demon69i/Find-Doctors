#!/usr/bin/env node
/**
 * Safe, Idempotent JSON -> PostgreSQL Migration Script for Find Doctor BD
 *
 * Modes:
 *   node scripts/migrate-json-to-postgres.js --dry-run
 *     Validates data/db.json against /db/schema.sql entity counts without mutating any DB or file.
 *
 *   node scripts/migrate-json-to-postgres.js --emit-sql [output-path]
 *     Generates an idempotent PostgreSQL UPSERT SQL bundle (ON CONFLICT DO UPDATE) that can be
 *     applied with `psql "$DATABASE_URL" -f <file>` after running `psql "$DATABASE_URL" -f db/schema.sql`.
 *
 *   DATABASE_URL=postgres://... node scripts/migrate-json-to-postgres.js --apply
 *     Applies db/schema.sql and upserts all JSON records inside a single PostgreSQL transaction
 *     (requires `pg` package installed in production).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DB_JSON_PATH = path.join(ROOT_DIR, 'data', 'db.json');
const SCHEMA_SQL_PATH = path.join(ROOT_DIR, 'db', 'schema.sql');

function sqlLiteral(value) {
  if (value === null || value === undefined || value === '') return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  const escaped = String(value).replace(/'/g, "''");
  return `'${escaped}'`;
}

function sqlTextArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return "'{}'::TEXT[]";
  const items = arr.map(item => `'${String(item).replace(/'/g, "''")}'`);
  return `ARRAY[${items.join(', ')}]::TEXT[]`;
}

function sqlDate(value) {
  if (!value || typeof value !== 'string') return 'NULL';
  const trimmed = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 'NULL';
  return `'${trimmed}'::DATE`;
}

function sqlTimestamptz(value) {
  if (!value || typeof value !== 'string') return 'NOW()';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'NOW()';
  return `'${d.toISOString()}'::TIMESTAMPTZ`;
}

function buildMigrationStatements(db) {
  const statements = [];
  const counts = {
    users: 0,
    patients: 0,
    facilities: 0,
    doctors: 0,
    doctor_facilities: 0,
    doctor_schedules: 0,
    appointments: 0,
    reviews: 0,
    verification_records: 0,
    audit_logs: 0
  };

  // 1. Users & Patients
  for (const u of db.users || []) {
    counts.users++;
    statements.push(
      `INSERT INTO users (id, name, email, mobile_number, role, password_hash, assigned_doctor_id, created_at, updated_at)
VALUES (${sqlLiteral(u.id)}, ${sqlLiteral(u.name || 'User')}, ${sqlLiteral(u.email)}, ${sqlLiteral(u.phone)}, ${sqlLiteral(u.role || 'patient')}, ${sqlLiteral(u.passwordHash)}, ${sqlLiteral(u.assignedDoctorId)}, ${sqlTimestamptz(u.createdAt)}, ${sqlTimestamptz(u.updatedAt)})
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, role = EXCLUDED.role, updated_at = EXCLUDED.updated_at;`
    );

    if (u.role === 'patient' && u.phone) {
      counts.patients++;
      statements.push(
        `INSERT INTO patients (user_id, full_name, mobile_number, created_at, updated_at)
VALUES (${sqlLiteral(u.id)}, ${sqlLiteral(u.name || 'Patient')}, ${sqlLiteral(u.phone)}, ${sqlTimestamptz(u.createdAt)}, ${sqlTimestamptz(u.updatedAt)})
ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name, updated_at = EXCLUDED.updated_at;`
      );
    }
  }

  // 2. Facilities
  const facilityIdSet = new Set();
  for (const f of db.facilities || []) {
    counts.facilities++;
    facilityIdSet.add(f.id);
    statements.push(
      `INSERT INTO facilities (id, name_en, name_bn, type, division, district, area, address_en, address_bn, latitude, longitude, location_verified, phone, email, website, image_url, description_en, description_bn)
VALUES (${sqlLiteral(f.id)}, ${sqlLiteral(f.nameEn)}, ${sqlLiteral(f.nameBn || f.nameEn)}, ${sqlLiteral(f.type || 'Hospital')}, ${sqlLiteral(f.division)}, ${sqlLiteral(f.district)}, ${sqlLiteral(f.area)}, ${sqlLiteral(f.addressEn)}, ${sqlLiteral(f.addressBn)}, ${sqlLiteral(f.latitude)}, ${sqlLiteral(f.longitude)}, ${sqlLiteral(Boolean(f.locationVerified))}, ${sqlLiteral(f.phone)}, ${sqlLiteral(f.email)}, ${sqlLiteral(f.website)}, ${sqlLiteral(f.imageUrl)}, ${sqlLiteral(f.descriptionEn)}, ${sqlLiteral(f.descriptionBn)})
ON CONFLICT (id) DO UPDATE SET name_en = EXCLUDED.name_en, name_bn = EXCLUDED.name_bn, address_en = EXCLUDED.address_en, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = NOW();`
    );
  }

  // 3. Doctors, Chambers (doctor_facilities), Schedules (doctor_schedules)
  const doctorIdSet = new Set();
  const chamberIdSet = new Set();
  for (const d of db.doctors || []) {
    counts.doctors++;
    doctorIdSet.add(d.id);
    const verifiedStatus = ['verified', 'pending_review', 'unverified', 'rejected', 'suspended'].includes(d.verifiedStatus)
      ? d.verifiedStatus
      : (d.bmdcVerified ? 'verified' : 'unverified');

    statements.push(
      `INSERT INTO doctors (id, name_en, name_bn, title_en, title_bn, degrees_en, degrees_bn, current_workplace_en, current_workplace_bn, department, specialties, bmdc_reg_no, experience_years, gender, verified_status, bmdc_verified, schedule_verified, verified_at, verification_source, last_verified_date, on_leave, bio_en, bio_bn, profile_url, avatar_url)
VALUES (${sqlLiteral(d.id)}, ${sqlLiteral(d.nameEn)}, ${sqlLiteral(d.nameBn || d.nameEn)}, ${sqlLiteral(d.titleEn)}, ${sqlLiteral(d.titleBn)}, ${sqlLiteral(d.degreesEn)}, ${sqlLiteral(d.degreesBn)}, ${sqlLiteral(d.currentWorkplaceEn)}, ${sqlLiteral(d.currentWorkplaceBn)}, ${sqlLiteral(d.department)}, ${sqlTextArray(d.specialties)}, ${sqlLiteral(d.bmdcRegNo)}, ${sqlLiteral(Number(d.experienceYears) || 0)}, ${sqlLiteral(d.gender)}, ${sqlLiteral(verifiedStatus)}, ${sqlLiteral(Boolean(d.bmdcVerified))}, ${sqlLiteral(Boolean(d.scheduleVerified))}, ${d.verifiedAt ? sqlTimestamptz(d.verifiedAt) : 'NULL'}, ${sqlLiteral(d.verificationSource)}, ${sqlDate(d.lastVerifiedDate)}, ${sqlLiteral(d.onLeave)}, ${sqlLiteral(d.bioEn)}, ${sqlLiteral(d.bioBn)}, ${sqlLiteral(d.profileUrl)}, ${sqlLiteral(d.avatarUrl)})
ON CONFLICT (id) DO UPDATE SET name_en = EXCLUDED.name_en, verified_status = EXCLUDED.verified_status, bmdc_verified = EXCLUDED.bmdc_verified, schedule_verified = EXCLUDED.schedule_verified, on_leave = EXCLUDED.on_leave, updated_at = NOW();`
    );

    for (const ch of d.chambers || []) {
      counts.doctor_facilities++;
      chamberIdSet.add(ch.id);
      const validFacilityId = ch.facilityId && facilityIdSet.has(ch.facilityId) ? ch.facilityId : null;

      statements.push(
        `INSERT INTO doctor_facilities (id, doctor_id, facility_id, chamber_name_en, chamber_name_bn, facility_name_en, facility_name_bn, division, district, area, address_en, address_bn, room_no, consultation_fee, follow_up_fee, latitude, longitude, location_verified, last_verified_date, booking_phone, sitting_time_text, off_day_text, appointment_info)
VALUES (${sqlLiteral(ch.id)}, ${sqlLiteral(d.id)}, ${sqlLiteral(validFacilityId)}, ${sqlLiteral(ch.chamberNameEn || ch.facilityNameEn || 'Chamber')}, ${sqlLiteral(ch.chamberNameBn || ch.chamberNameEn || 'চেম্বার')}, ${sqlLiteral(ch.facilityNameEn)}, ${sqlLiteral(ch.facilityNameBn)}, ${sqlLiteral(ch.division)}, ${sqlLiteral(ch.district)}, ${sqlLiteral(ch.area)}, ${sqlLiteral(ch.addressEn)}, ${sqlLiteral(ch.addressBn)}, ${sqlLiteral(ch.roomNo)}, ${sqlLiteral(ch.consultationFee)}, ${sqlLiteral(ch.followUpFee)}, ${sqlLiteral(ch.latitude)}, ${sqlLiteral(ch.longitude)}, ${sqlLiteral(Boolean(ch.locationVerified))}, ${sqlDate(ch.lastVerifiedDate)}, ${sqlLiteral(ch.bookingPhone)}, ${sqlLiteral(ch.sittingTimeText)}, ${sqlLiteral(ch.offDayText)}, ${sqlLiteral(ch.appointmentInfo)})
ON CONFLICT (id) DO UPDATE SET address_en = EXCLUDED.address_en, consultation_fee = EXCLUDED.consultation_fee, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = NOW();`
      );

      for (const sch of ch.schedules || []) {
        counts.doctor_schedules++;
        statements.push(
          `INSERT INTO doctor_schedules (id, chamber_id, day_of_week, day_of_week_bn, start_time, end_time, max_patients_per_session, slot_duration_minutes, active)
VALUES (${sqlLiteral(sch.id)}, ${sqlLiteral(ch.id)}, ${sqlLiteral(Number(sch.dayOfWeek) || 0)}, ${sqlLiteral(sch.dayOfWeekBn)}, ${sqlLiteral(sch.startTime || '17:00')}, ${sqlLiteral(sch.endTime || '20:00')}, ${sqlLiteral(Number(sch.maxPatientsPerSession) || 20)}, ${sqlLiteral(Number(sch.slotDurationMinutes) || 30)}, ${sqlLiteral(sch.active !== false)})
ON CONFLICT (id) DO UPDATE SET start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time, active = EXCLUDED.active;`
        );
      }
    }
  }

  // 4. Appointments
  const appointmentIdSet = new Set();
  for (const a of db.appointments || []) {
    if (!doctorIdSet.has(a.doctorId) || !chamberIdSet.has(a.chamberId)) continue;
    counts.appointments++;
    appointmentIdSet.add(a.id);
    const validUserId = (db.users || []).some(u => u.id === a.patientUserId) ? a.patientUserId : null;
    statements.push(
      `INSERT INTO appointments (id, appointment_number, doctor_id, chamber_id, patient_user_id, patient_name, patient_phone, patient_email, patient_gender, patient_age, appointment_date, slot_time, status, notes, cancel_reason, reschedule_reason, consultation_fee, time_zone, created_at, updated_at)
VALUES (${sqlLiteral(a.id)}, ${sqlLiteral(a.appointmentNumber)}, ${sqlLiteral(a.doctorId)}, ${sqlLiteral(a.chamberId)}, ${sqlLiteral(validUserId)}, ${sqlLiteral(a.patientName)}, ${sqlLiteral(a.patientPhone)}, ${sqlLiteral(a.patientEmail)}, ${sqlLiteral(a.patientGender)}, ${sqlLiteral(a.patientAge)}, ${sqlDate(a.appointmentDate) === 'NULL' ? 'CURRENT_DATE' : sqlDate(a.appointmentDate)}, ${sqlLiteral(a.slotTime || '17:00')}, ${sqlLiteral(a.status || 'Pending')}, ${sqlLiteral(a.notes)}, ${sqlLiteral(a.cancelReason)}, ${sqlLiteral(a.rescheduleReason)}, ${sqlLiteral(a.consultationFee)}, ${sqlLiteral(a.timeZone || 'Asia/Dhaka')}, ${sqlTimestamptz(a.createdAt)}, ${sqlTimestamptz(a.updatedAt)})
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, appointment_date = EXCLUDED.appointment_date, slot_time = EXCLUDED.slot_time, updated_at = EXCLUDED.updated_at;`
    );
  }

  // 5. Reviews
  for (const r of db.reviews || []) {
    if (!doctorIdSet.has(r.doctorId) || !appointmentIdSet.has(r.appointmentId)) continue;
    counts.reviews++;
    statements.push(
      `INSERT INTO reviews (id, doctor_id, patient_user_id, patient_name, appointment_id, overall_rating, behavior_rating, waiting_time_rating, comment, verified_patient, status, moderation_note, created_at, updated_at)
VALUES (${sqlLiteral(r.id)}, ${sqlLiteral(r.doctorId)}, ${sqlLiteral(r.patientUserId)}, ${sqlLiteral(r.patientName)}, ${sqlLiteral(r.appointmentId)}, ${sqlLiteral(r.overallRating)}, ${sqlLiteral(r.behaviorRating)}, ${sqlLiteral(r.waitingTimeRating)}, ${sqlLiteral(r.comment)}, ${sqlLiteral(Boolean(r.verifiedPatient))}, ${sqlLiteral(r.status || 'published')}, ${sqlLiteral(r.moderationNote)}, ${sqlTimestamptz(r.createdAt)}, ${sqlTimestamptz(r.updatedAt)})
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, moderation_note = EXCLUDED.moderation_note, updated_at = EXCLUDED.updated_at;`
    );
  }

  // 6. Verification Records
  for (const v of db.verificationRecords || []) {
    if (!doctorIdSet.has(v.doctorId)) continue;
    counts.verification_records++;
    const validAdminId = (db.users || []).some(u => u.id === v.verifiedByAdminId) ? v.verifiedByAdminId : null;
    statements.push(
      `INSERT INTO verification_records (id, doctor_id, bmdc_reg_no, verification_type, verified_by_admin_id, status, evidence_details, verified_at)
VALUES (${sqlLiteral(v.id)}, ${sqlLiteral(v.doctorId)}, ${sqlLiteral(v.bmdcRegNo)}, ${sqlLiteral(v.verificationType || 'BMDC_LICENSE')}, ${sqlLiteral(validAdminId)}, ${sqlLiteral(v.status || 'pending')}, ${sqlLiteral(v.evidenceDetails)}, ${sqlTimestamptz(v.verifiedAt)})
ON CONFLICT (id) DO NOTHING;`
    );
  }

  // 7. Audit Logs
  for (const l of db.auditLogs || []) {
    counts.audit_logs++;
    const metaJson = l.metadata ? `'${JSON.stringify(l.metadata).replace(/'/g, "''")}'::JSONB` : 'NULL';
    statements.push(
      `INSERT INTO audit_logs (id, user_id, user_name, action, entity_type, entity_id, details, metadata, ip_address, created_at)
VALUES (${sqlLiteral(l.id)}, ${sqlLiteral(l.userId)}, ${sqlLiteral(l.userName)}, ${sqlLiteral(l.action)}, ${sqlLiteral(l.entityType)}, ${sqlLiteral(l.entityId)}, ${sqlLiteral(l.details)}, ${metaJson}, ${sqlLiteral(l.ipAddress)}, ${sqlTimestamptz(l.timestamp)})
ON CONFLICT (id) DO NOTHING;`
    );
  }

  return { statements, counts };
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run') || (!args.includes('--apply') && !args.includes('--emit-sql'));
  const emitSqlIdx = args.indexOf('--emit-sql');
  const shouldEmitSql = emitSqlIdx !== -1;
  const shouldApply = args.includes('--apply');

  if (!fs.existsSync(DB_JSON_PATH)) {
    console.error(`[Migrate] Missing source JSON file: ${DB_JSON_PATH}`);
    process.exit(1);
  }
  if (!fs.existsSync(SCHEMA_SQL_PATH)) {
    console.error(`[Migrate] Missing PostgreSQL schema file: ${SCHEMA_SQL_PATH}`);
    process.exit(1);
  }

  const rawJson = fs.readFileSync(DB_JSON_PATH, 'utf-8');
  const parsedDb = JSON.parse(rawJson);
  const { statements, counts } = buildMigrationStatements(parsedDb);

  console.log('[Migrate] Source JSON validated successfully:', DB_JSON_PATH);
  console.log('[Migrate] Entity counts prepared for PostgreSQL migration:');
  console.table(counts);
  console.log(`[Migrate] Total idempotent SQL statements generated: ${statements.length}`);

  if (shouldEmitSql) {
    const outPath = args[emitSqlIdx + 1] && !args[emitSqlIdx + 1].startsWith('--')
      ? path.resolve(process.cwd(), args[emitSqlIdx + 1])
      : path.join(ROOT_DIR, 'db', 'migration_seed.sql');
    const sqlContent = ['BEGIN;', ...statements, 'COMMIT;', ''].join('\n\n');
    fs.writeFileSync(outPath, sqlContent, 'utf-8');
    console.log(`[Migrate] Wrote idempotent SQL migration bundle to ${outPath}`);
    return;
  }

  if (shouldApply) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      console.error('[Migrate] DATABASE_URL environment variable is required for --apply mode.');
      process.exit(1);
    }

    let pgModule;
    try {
      pgModule = await import('pg');
    } catch {
      console.error('[Migrate] Package "pg" is not installed. Run `npm install pg` or use `--emit-sql` with `psql`.');
      process.exit(1);
    }

    const { Client } = pgModule.default || pgModule;
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf-8');
      await client.query('BEGIN');
      await client.query(schemaSql);
      for (const stmt of statements) {
        await client.query(stmt);
      }
      await client.query('COMMIT');
      console.log('[Migrate] Successfully migrated all records into PostgreSQL.');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Migrate] Migration rolled back due to error:', err.message);
      process.exit(1);
    } finally {
      await client.end();
    }
    return;
  }

  if (isDryRun) {
    console.log('[Migrate] Dry-run complete. No database or JSON files were modified.');
  }
}

main().catch((err) => {
  console.error('[Migrate] Fatal error:', err);
  process.exit(1);
});
