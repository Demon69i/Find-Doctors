import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { db } from './server/db.ts';
import { smsService } from './server/sms.ts';
import {
  type AuthenticatedRequest,
  normalizeBangladeshMobile,
  validatePasswordStrength,
  hashPassword,
  verifyPassword,
  hashOtpCode,
  verifyOtpCodeHash,
  generateSecureToken,
  sanitizeUser,
  sanitizeText,
  getClientIp,
  securityHeadersMiddleware,
  csrfProtectionMiddleware,
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginFailures,
  checkSlidingRateLimit,
  createSession,
  revokeSession,
  revokeAllUserSessions,
  setSessionCookie,
  clearSessionCookie,
  createSessionMiddleware,
  requireAuth,
  requireRole
} from './server/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = parseInt(args[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = parseInt(args[i].split('=')[1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    }
  }

  const envPort = process.env.PORT;
  const nginxPort = process.env.NGINX_PORT;
  const defaultAppPort = process.env.DEFAULT_APP_PORT || '3000';

  if (envPort && envPort !== nginxPort) {
    const parsed = parseInt(envPort, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }

  return parseInt(defaultAppPort, 10) || 3000;
}

const app = express();
const PORT = resolvePort();
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(csrfProtectionMiddleware);

// Attach server-verified session user (never trusts client-supplied role headers)
app.use(createSessionMiddleware((id) => db.getUserById(id)));

// Server-side password reset OTP & single-use reset token stores (used ONLY when real SMS gateway is configured)
interface PasswordResetOtpRecord {
  userId: string;
  phone: string;
  codeHash: string;
  salt: string;
  attempts: number;
  expiresAt: number;
}
interface PasswordResetTokenRecord {
  userId: string;
  phone: string;
  expiresAt: number;
}
const passwordResetOtpStore = new Map<string, PasswordResetOtpRecord>();
const passwordResetTokenStore = new Map<string, PasswordResetTokenRecord>();

// In-memory cache for server-side geocoding adapter
const geocodeCache = new Map<string, { lat: number; lng: number; confidence: string }>();

// Seed common Bangladesh landmarks and areas for geocoding adapter
geocodeCache.set('dhanmondi', { lat: 23.7431, lng: 90.3826, confidence: 'high' });
geocodeCache.set('badda', { lat: 23.7845, lng: 90.4262, confidence: 'high' });
geocodeCache.set('shantinagar', { lat: 23.7388, lng: 90.4124, confidence: 'high' });
geocodeCache.set('mirpur', { lat: 23.8071, lng: 90.3686, confidence: 'high' });
geocodeCache.set('shyamoli', { lat: 23.7725, lng: 90.3644, confidence: 'high' });
geocodeCache.set('uttara', { lat: 23.8617, lng: 90.3986, confidence: 'high' });
geocodeCache.set('savar', { lat: 23.8447, lng: 90.2577, confidence: 'high' });
geocodeCache.set('gazipur', { lat: 23.9985, lng: 90.4225, confidence: 'high' });
geocodeCache.set('narayanganj', { lat: 23.6238, lng: 90.5000, confidence: 'high' });
geocodeCache.set('barisal', { lat: 22.7010, lng: 90.3535, confidence: 'high' });
geocodeCache.set('bogura', { lat: 24.8465, lng: 89.3777, confidence: 'high' });
geocodeCache.set('rajshahi', { lat: 24.3707, lng: 88.5835, confidence: 'high' });
geocodeCache.set('rangpur', { lat: 25.7558, lng: 89.2372, confidence: 'high' });
geocodeCache.set('dinajpur', { lat: 25.6279, lng: 88.6332, confidence: 'high' });
geocodeCache.set('kushtia', { lat: 23.9015, lng: 89.1205, confidence: 'high' });
geocodeCache.set('noakhali', { lat: 22.8696, lng: 91.0994, confidence: 'high' });
geocodeCache.set('mymensingh', { lat: 24.7471, lng: 90.4203, confidence: 'high' });
geocodeCache.set('kurigram', { lat: 25.8072, lng: 89.6369, confidence: 'high' });

// ----------------- API ROUTES -----------------

// Doctors list
app.get('/api/doctors', (req, res) => {
  try {
    const { 
      search, specialty, division, district, facility, 
      feeMin, feeMax, verifiedOnly, gender, availability, minExperience, sortBy,
      page = '1', limit = '12',
      lat, lng, radiusKm
    } = req.query;

    const parsedFeeMin = feeMin !== undefined && feeMin !== '' ? parseInt(feeMin as string, 10) : undefined;
    const parsedFeeMax = feeMax !== undefined && feeMax !== '' ? parseInt(feeMax as string, 10) : undefined;
    const parsedMinExp = minExperience !== undefined && minExperience !== '' ? parseInt(minExperience as string, 10) : undefined;
    const parsedLat = lat ? parseFloat(lat as string) : undefined;
    const parsedLng = lng ? parseFloat(lng as string) : undefined;
    const parsedRadius = radiusKm ? parseFloat(radiusKm as string) : undefined;

    const allFiltered = db.getDoctors({
      search: search as string,
      specialty: specialty as string,
      division: division as string,
      district: district as string,
      facility: facility as string,
      feeMin: parsedFeeMin,
      feeMax: parsedFeeMax,
      verifiedOnly: verifiedOnly === 'true',
      gender: gender as string,
      availability: availability as string,
      minExperience: parsedMinExp,
      sortBy: sortBy as string,
      lat: parsedLat,
      lng: parsedLng,
      radiusKm: parsedRadius
    });

    const isAll = limit === 'all' || limit === '0';
    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const pageSize = isAll ? allFiltered.length : Math.min(100, Math.max(1, parseInt(limit as string, 10) || 12));
    const startIndex = (pageNum - 1) * pageSize;
    const paginated = isAll ? allFiltered : allFiltered.slice(startIndex, startIndex + pageSize);

    res.json({
      data: paginated,
      total: allFiltered.length,
      page: pageNum,
      pageSize,
      totalPages: pageSize > 0 ? Math.ceil(allFiltered.length / pageSize) : 1,
      hasMore: !isAll && (startIndex + pageSize < allFiltered.length)
    });
  } catch {
    res.status(500).json({ error: 'Unable to fetch doctors right now. Please try again.' });
  }
});

// Doctor Autocomplete Search Suggestions
app.get('/api/doctors/suggestions', (req, res) => {
  try {
    const q = sanitizeText(req.query.q, 80);
    if (q.length < 2) {
      return res.json({ data: [] });
    }
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit as string, 10) || 8));
    const suggestions = db.getDoctorSuggestions(q, limit);
    res.json({ data: suggestions });
  } catch {
    res.status(500).json({ error: 'Unable to fetch search suggestions.' });
  }
});

// Live Available Appointment Slots for a Doctor + Chamber + Date
app.get('/api/doctors/:id/slots', (req, res) => {
  try {
    const doctorId = req.params.id;
    const chamberId = (req.query.chamberId as string) || '';
    const date = (req.query.date as string) || new Date(Date.now() + 6 * 3600 * 1000).toISOString().split('T')[0];

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.', code: 'INVALID_DATE' });
    }

    const result = db.getDoctorAvailableSlots(doctorId, chamberId, date);
    if (!result) {
      return res.status(404).json({ error: 'Doctor or chamber not found.', code: 'NOT_FOUND' });
    }

    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ error: 'Unable to load available time slots.' });
  }
});

// Single doctor
app.get('/api/doctors/:id', (req, res) => {
  const doc = db.getDoctorById(req.params.id);
  if (!doc) {
    return res.status(404).json({ error: 'Doctor not found' });
  }
  res.json({ data: doc });
});

// Doctor Leave Update (Doctor own profile or Admin)
app.patch('/api/doctors/:id/leave', requireRole('doctor', 'admin'), (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const doctorId = req.params.id;

    if (authUser.role === 'doctor' && (!authUser.assignedDoctorId || authUser.assignedDoctorId !== doctorId)) {
      return res.status(403).json({
        error: 'Doctors can only update leave status for their own profile.',
        code: 'FORBIDDEN'
      });
    }

    const rawLeave = req.body?.onLeave;
    const cleanLeave = rawLeave ? sanitizeText(rawLeave, 200) : null;
    const updated = db.updateDoctorLeave(doctorId, cleanLeave, authUser.id, authUser.name, getClientIp(req));
    if (!updated) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ error: 'Unable to update doctor leave status.' });
  }
});

// Doctor Chamber & Consultation Schedule Update (Doctor own profile or Admin)
app.patch('/api/doctors/:id/chambers/:chamberId', requireRole('doctor', 'admin'), (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const doctorId = req.params.id;
    const chamberId = req.params.chamberId;

    if (authUser.role === 'doctor' && (!authUser.assignedDoctorId || authUser.assignedDoctorId !== doctorId)) {
      return res.status(403).json({
        error: 'Doctors can only manage chambers for their own profile.',
        code: 'FORBIDDEN'
      });
    }

    const body = req.body || {};
    const updates: Record<string, any> = {};

    if (body.consultationFee !== undefined) {
      updates.consultationFee = body.consultationFee === null || body.consultationFee === '' ? null : Number(body.consultationFee);
      if (updates.consultationFee !== null && (!Number.isFinite(updates.consultationFee) || updates.consultationFee < 0)) {
        return res.status(400).json({ error: 'Invalid consultation fee amount.' });
      }
    }
    if (body.followUpFee !== undefined) {
      updates.followUpFee = body.followUpFee === null || body.followUpFee === '' ? null : Number(body.followUpFee);
      if (updates.followUpFee !== null && (!Number.isFinite(updates.followUpFee) || updates.followUpFee < 0)) {
        return res.status(400).json({ error: 'Invalid follow-up fee amount.' });
      }
    }
    if (body.bookingPhone !== undefined) updates.bookingPhone = sanitizeText(body.bookingPhone, 40);
    if (body.roomNumber !== undefined) updates.roomNumber = sanitizeText(body.roomNumber, 40);
    if (body.sittingTimeText !== undefined) updates.sittingTimeText = body.sittingTimeText ? sanitizeText(body.sittingTimeText, 200) : null;
    if (body.daysAvailableText !== undefined) updates.daysAvailableText = body.daysAvailableText ? sanitizeText(body.daysAvailableText, 200) : null;
    if (body.offDayText !== undefined) updates.offDayText = body.offDayText ? sanitizeText(body.offDayText, 120) : null;
    if (body.scheduleNotice !== undefined) updates.scheduleNotice = body.scheduleNotice ? sanitizeText(body.scheduleNotice, 250) : null;
    if (Array.isArray(body.schedules)) {
      updates.schedules = body.schedules.slice(0, 21).map((s: any) => ({
        id: typeof s?.id === 'string' ? sanitizeText(s.id, 80) : undefined,
        dayOfWeek: sanitizeText(s?.dayOfWeek, 20),
        startTime: sanitizeText(s?.startTime, 10),
        endTime: sanitizeText(s?.endTime, 10),
        slotDurationMinutes: Number(s?.slotDurationMinutes) || 15,
        maxPatientsPerSession: Number(s?.maxPatientsPerSession) || 20,
        active: s?.active !== false
      }));
    }

    const updated = db.updateDoctorChamber(doctorId, chamberId, updates, authUser.id, authUser.name, getClientIp(req));
    if (!updated) {
      return res.status(404).json({ error: 'Doctor or chamber not found.' });
    }

    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ error: 'Unable to update chamber information.' });
  }
});

// Doctor Profile Safe Info Update (Doctor own profile or Admin — never modifies verification status)
app.patch('/api/doctors/:id/profile', requireRole('doctor', 'admin'), (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const doctorId = req.params.id;

    if (authUser.role === 'doctor' && (!authUser.assignedDoctorId || authUser.assignedDoctorId !== doctorId)) {
      return res.status(403).json({
        error: 'Doctors can only update their own profile.',
        code: 'FORBIDDEN'
      });
    }

    const body = req.body || {};
    const updated = db.updateDoctorProfileInfo(
      doctorId,
      {
        degreesEn: body.degreesEn !== undefined ? sanitizeText(body.degreesEn, 240) : undefined,
        degreesBn: body.degreesBn !== undefined ? sanitizeText(body.degreesBn, 240) : undefined,
        currentWorkplaceEn: body.currentWorkplaceEn !== undefined ? sanitizeText(body.currentWorkplaceEn, 240) : undefined,
        currentWorkplaceBn: body.currentWorkplaceBn !== undefined ? sanitizeText(body.currentWorkplaceBn, 240) : undefined,
        experienceYears: body.experienceYears !== undefined ? Number(body.experienceYears) : undefined
      },
      authUser.id,
      authUser.name,
      getClientIp(req)
    );
    if (!updated) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ error: 'Unable to update doctor profile details.' });
  }
});

// Verified Patient Reviews — Public Listing & Patient Eligibility
app.get('/api/doctors/:id/reviews', (req: AuthenticatedRequest, res) => {
  const doctorId = req.params.id;
  const doc = db.getDoctorById(doctorId);
  if (!doc) {
    return res.status(404).json({ error: 'Doctor not found' });
  }

  const summary = db.getDoctorRatingSummary(doctorId);
  const reviews = db.getDoctorReviews(doctorId);
  const eligibleAppointments = req.authUser?.role === 'patient'
    ? db.getPatientEligibleAppointmentsForReview(doctorId, req.authUser.id, req.authUser.phone)
    : [];

  res.json({
    success: true,
    summary,
    data: reviews,
    eligibleAppointments: eligibleAppointments.map(a => ({
      id: a.id,
      appointmentNumber: a.appointmentNumber,
      appointmentDate: a.appointmentDate,
      chamberNameEn: a.chamberNameEn,
      chamberNameBn: a.chamberNameBn
    }))
  });
});

// Verified Patient Reviews — Create (Authenticated Patient with Completed Appointment ONLY)
app.post('/api/doctors/:id/reviews', requireRole('patient'), (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const doctorId = req.params.id;
    const { appointmentId, overallRating, behaviorRating, waitingTimeRating, comment } = req.body || {};

    if (!appointmentId || typeof appointmentId !== 'string') {
      return res.status(400).json({
        error: 'A completed appointment is required to submit a verified patient review.',
        code: 'APPOINTMENT_REQUIRED'
      });
    }

    const cleanComment = sanitizeText(comment, 1000);
    const review = db.createReview({
      doctorId,
      appointmentId: appointmentId.trim(),
      patientUserId: authUser.id,
      patientName: authUser.name,
      patientPhone: authUser.phone,
      overallRating: Number(overallRating),
      behaviorRating: behaviorRating !== undefined && behaviorRating !== '' ? Number(behaviorRating) : undefined,
      waitingTimeRating: waitingTimeRating !== undefined && waitingTimeRating !== '' ? Number(waitingTimeRating) : undefined,
      comment: cleanComment,
      ipAddress: getClientIp(req)
    });

    const summary = db.getDoctorRatingSummary(doctorId);
    res.status(201).json({
      success: true,
      message: 'Thank you for sharing your verified patient review.',
      data: review,
      summary
    });
  } catch (err: any) {
    const code = err?.message;
    if (code === 'INVALID_RATING') {
      return res.status(400).json({ error: 'Overall rating must be between 1 and 5 stars.', code });
    }
    if (code === 'APPOINTMENT_NOT_FOUND') {
      return res.status(404).json({ error: 'Matching appointment not found for this doctor.', code });
    }
    if (code === 'UNAUTHORIZED_REVIEW') {
      return res.status(403).json({ error: 'You can only review appointments that belong to your account.', code });
    }
    if (code === 'APPOINTMENT_NOT_COMPLETED') {
      return res.status(403).json({ error: 'Only completed appointments are eligible for verified patient reviews.', code });
    }
    if (code === 'DUPLICATE_REVIEW') {
      return res.status(409).json({ error: 'A review has already been submitted for this appointment.', code });
    }
    res.status(500).json({ error: 'Unable to submit review right now.' });
  }
});

// Delete Review (Review Author or Admin)
app.delete('/api/reviews/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const authUser = req.authUser!;
  const outcome = db.deleteReview(
    req.params.id,
    { id: authUser.id, name: authUser.name, role: authUser.role },
    getClientIp(req)
  );
  if (outcome === 'not_found') {
    return res.status(404).json({ error: 'Review not found.' });
  }
  if (outcome === 'forbidden') {
    return res.status(403).json({ error: 'You are not allowed to delete this review.' });
  }
  res.json({ success: true, message: 'Review removed successfully.' });
});

// Facilities list
app.get('/api/facilities', (req, res) => {
  const facilities = db.getFacilities();
  res.json({ data: facilities });
});

// Single facility
app.get('/api/facilities/:id', (req, res) => {
  const fac = db.getFacilityById(req.params.id);
  if (!fac) {
    return res.status(404).json({ error: 'Facility not found' });
  }
  const doctorsInFac = db.getDoctors().filter(d => 
    d.chambers.some(c => c.facilityId === fac.id)
  );
  res.json({ data: fac, doctors: doctorsInFac });
});

// Specialties list
app.get('/api/specialties', (req, res) => {
  res.json({ data: db.getSpecialties() });
});

// Protected Patient Dashboard Data
app.get('/api/patient/dashboard', requireRole('patient'), (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const appointments = db.getAppointments(user.id, 'patient', user.phone);
  const reviews = db.getPatientReviews(user.id);
  res.json({
    success: true,
    user,
    appointments,
    reviews
  });
});

// Protected Doctor Dashboard Data (strictly scoped to assignedDoctorId)
app.get('/api/doctor/dashboard', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const payload = db.getDoctorDashboardData(user.id);
  if (!payload) {
    return res.status(403).json({
      success: false,
      error: 'No verified doctor profile is linked to this account.',
      code: 'DOCTOR_PROFILE_UNASSIGNED'
    });
  }
  res.json({
    success: true,
    user,
    doctor: payload.doctor,
    stats: payload.stats,
    notifications: payload.notifications,
    appointments: payload.appointments
  });
});

// Protected Admin Dashboard Summary & Real Analytics
app.get('/api/admin/dashboard', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const analytics = db.getAdminAnalytics();
  res.json({
    success: true,
    user,
    metrics: {
      doctorsCount: analytics.totals.doctors,
      facilitiesCount: analytics.totals.facilities,
      appointmentsCount: analytics.totals.appointments
    },
    analytics
  });
});

app.get('/api/admin/analytics', requireRole('admin'), (_req: AuthenticatedRequest, res) => {
  res.json({
    success: true,
    data: db.getAdminAnalytics()
  });
});

app.get('/api/admin/appointments', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const statusFilter = (req.query.status as string) || '';
  let list = db.getAppointments(req.authUser!.id, 'admin');
  if (statusFilter) {
    list = list.filter(a => a.status === statusFilter);
  }
  res.json({ success: true, data: list });
});

app.get('/api/admin/reviews', requireRole('admin'), (_req: AuthenticatedRequest, res) => {
  res.json({ success: true, data: db.getAllReviewsForAdmin() });
});

app.patch('/api/admin/reviews/:id/moderate', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { status, note } = req.body || {};
  if (!['published', 'hidden', 'removed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid moderation status. Allowed: published, hidden, removed.' });
  }
  const updated = db.moderateReview(
    req.params.id,
    status,
    req.authUser!.id,
    req.authUser!.name,
    sanitizeText(note, 300),
    getClientIp(req)
  );
  if (!updated) {
    return res.status(404).json({ error: 'Review not found.' });
  }
  res.json({ success: true, data: updated });
});

app.get('/api/admin/users', requireRole('admin'), (_req: AuthenticatedRequest, res) => {
  res.json({ success: true, data: db.getAllUsersSafe() });
});

app.patch('/api/admin/users/:id/role', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { role, assignedDoctorId } = req.body || {};
  if (!['patient', 'doctor', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role specified.' });
  }
  if (req.params.id === req.authUser!.id && role !== 'admin') {
    return res.status(400).json({ error: 'Admins cannot remove their own administrator privileges.' });
  }
  const cleanDocId = assignedDoctorId === null
    ? null
    : (typeof assignedDoctorId === 'string' && assignedDoctorId.trim() ? sanitizeText(assignedDoctorId, 80) : undefined);

  const updated = db.updateUserRole(
    req.params.id,
    role,
    req.authUser!.id,
    req.authUser!.name,
    getClientIp(req),
    cleanDocId
  );
  if (!updated) {
    return res.status(404).json({ error: 'User not found.' });
  }
  res.json({ success: true, data: updated });
});

// Admin Facility / Diagnostic Center Management
app.post('/api/facilities', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const nameEn = sanitizeText(body.nameEn, 160);
    const area = sanitizeText(body.area, 100);
    const addressEn = sanitizeText(body.addressEn, 240);
    const phone = sanitizeText(body.phone, 40);
    const division = sanitizeText(body.division, 40);
    const district = sanitizeText(body.district, 60);
    const type = ['Hospital', 'Diagnostic Center', 'Clinic'].includes(body.type) ? body.type : 'Diagnostic Center';

    if (!nameEn || !area || !addressEn || !division || !district) {
      return res.status(400).json({ error: 'Facility name, type, division, district, area, and address are required.' });
    }

    const lat = body.latitude !== undefined && body.latitude !== null && body.latitude !== '' ? Number(body.latitude) : null;
    const lng = body.longitude !== undefined && body.longitude !== null && body.longitude !== '' ? Number(body.longitude) : null;

    const created = db.createFacility(
      {
        nameEn,
        nameBn: sanitizeText(body.nameBn, 160) || nameEn,
        type,
        division,
        district,
        area,
        addressEn,
        addressBn: sanitizeText(body.addressBn, 240) || addressEn,
        phone: phone || 'N/A',
        email: sanitizeText(body.email, 120),
        website: sanitizeText(body.website, 200),
        latitude: lat !== null && Number.isFinite(lat) ? lat : null,
        longitude: lng !== null && Number.isFinite(lng) ? lng : null,
        descriptionEn: sanitizeText(body.descriptionEn, 500),
        descriptionBn: sanitizeText(body.descriptionBn, 500)
      },
      req.authUser!.id,
      req.authUser!.name,
      getClientIp(req)
    );

    res.status(201).json({ success: true, data: created });
  } catch {
    res.status(500).json({ error: 'Unable to create facility right now.' });
  }
});

app.patch('/api/facilities/:id', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const updates: Record<string, any> = {};
    if (body.nameEn !== undefined) updates.nameEn = sanitizeText(body.nameEn, 160);
    if (body.nameBn !== undefined) updates.nameBn = sanitizeText(body.nameBn, 160);
    if (body.type !== undefined) updates.type = body.type;
    if (body.division !== undefined) updates.division = sanitizeText(body.division, 40);
    if (body.district !== undefined) updates.district = sanitizeText(body.district, 60);
    if (body.area !== undefined) updates.area = sanitizeText(body.area, 100);
    if (body.addressEn !== undefined) updates.addressEn = sanitizeText(body.addressEn, 240);
    if (body.addressBn !== undefined) updates.addressBn = sanitizeText(body.addressBn, 240);
    if (body.phone !== undefined) updates.phone = sanitizeText(body.phone, 40);
    if (body.email !== undefined) updates.email = sanitizeText(body.email, 120);
    if (body.website !== undefined) updates.website = sanitizeText(body.website, 200);
    if (body.descriptionEn !== undefined) updates.descriptionEn = sanitizeText(body.descriptionEn, 500);
    if (body.descriptionBn !== undefined) updates.descriptionBn = sanitizeText(body.descriptionBn, 500);

    if (body.latitude !== undefined && body.longitude !== undefined) {
      const lat = Number(body.latitude);
      const lng = Number(body.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        updates.latitude = lat;
        updates.longitude = lng;
      }
    }
    if (body.locationVerified !== undefined) {
      updates.locationVerified = Boolean(body.locationVerified);
    }

    const updated = db.updateFacility(req.params.id, updates, req.authUser!.id, req.authUser!.name, getClientIp(req));
    if (!updated) {
      return res.status(404).json({ error: 'Facility not found.' });
    }
    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ error: 'Unable to update facility.' });
  }
});

// Admin-only Whitelisted Preset CSV Datasets
app.get('/api/admin/preset-csv/:dataset', requireRole('admin'), (req, res) => {
  const ALLOWED_CSVS: Record<string, string> = {
    continental: 'continental_doctors.csv',
    attached: 'attached_doctors.csv',
    popular: 'popular_diagnostic_doctors.csv',
    clean: 'doctors_clean.csv'
  };
  const filename = ALLOWED_CSVS[req.params.dataset];
  if (!filename) {
    return res.status(404).json({ error: 'Unknown preset dataset.' });
  }
  const filePath = path.resolve(__dirname, 'data', filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Preset CSV file not found on server.' });
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.send(fs.readFileSync(filePath, 'utf-8'));
});

// Appointments list (strictly scoped to authenticated user's verified role)
app.get('/api/appointments', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const list = db.getAppointments(user.id, user.role, user.phone);
  res.json({ data: list });
});

// Request appointment
app.post('/api/appointments', async (req: AuthenticatedRequest, res) => {
  try {
    const ip = getClientIp(req);
    const rateCheck = checkSlidingRateLimit(`booking:${ip}`, 30, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: `Too many booking requests. Please try again in ${rateCheck.retryAfterSeconds} seconds.`,
        code: 'RATE_LIMITED'
      });
    }

    const {
      doctorId, chamberId, patientUserId, patientName, patientPhone,
      patientEmail, patientGender, patientAge, appointmentDate, slotTime,
      notes
    } = req.body || {};

    const cleanName = sanitizeText(patientName, 120);
    const cleanSlot = sanitizeText(slotTime, 32);
    const cleanDate = sanitizeText(appointmentDate, 20);
    const cleanNotes = sanitizeText(notes, 500);
    const cleanEmail = sanitizeText(patientEmail, 120);

    if (!doctorId || !chamberId || !cleanName || !patientPhone || !cleanDate || !cleanSlot) {
      return res.status(400).json({ error: 'Missing required booking fields.', code: 'MISSING_FIELDS' });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({ error: 'Invalid appointment date format.', code: 'INVALID_DATE' });
    }

    const doctor = db.getDoctorById(doctorId);
    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    if (doctor.onLeave) {
      return res.status(409).json({
        error: `This doctor is currently on leave (${doctor.onLeave}). Please select another doctor or date.`,
        code: 'DOCTOR_ON_LEAVE'
      });
    }

    const chamber = doctor.chambers.find(c => c.id === chamberId);
    if (!chamber) {
      return res.status(404).json({ error: 'Chamber not found.' });
    }

    const normalizedPatientPhone = normalizeBangladeshMobile(patientPhone) || sanitizeText(patientPhone, 24).replace(/[\s-]/g, '');
    if (normalizedPatientPhone.length < 10) {
      return res.status(400).json({ error: 'Please provide a valid mobile number.', code: 'INVALID_MOBILE' });
    }

    // Strict server-side double-booking prevention across ALL patients for the same doctor+chamber+date+slot
    if (db.isSlotBooked(doctorId, chamberId, cleanDate, cleanSlot)) {
      return res.status(409).json({
        error: 'This time slot has already been booked. Please select another available time slot.',
        code: 'SLOT_UNAVAILABLE'
      });
    }

    // Prevent the same patient from double-requesting the same doctor on the same date
    const existingForPatient = db.getAppointments().find(a =>
      a.doctorId === doctorId &&
      (normalizeBangladeshMobile(a.patientPhone) || a.patientPhone) === normalizedPatientPhone &&
      a.appointmentDate === cleanDate &&
      ['Pending', 'Confirmed', 'Rescheduled'].includes(a.status)
    );

    if (existingForPatient) {
      return res.status(409).json({
        error: 'You already have an active appointment request for this doctor on this date.',
        code: 'DUPLICATE_PATIENT_BOOKING'
      });
    }

    const effectivePatientUserId =
      req.authUser?.role === 'patient'
        ? req.authUser.id
        : (patientUserId || 'usr-patient-guest');

    const apt = db.createAppointment({
      doctorId,
      doctorNameEn: doctor.nameEn,
      doctorNameBn: doctor.nameBn,
      doctorDepartment: doctor.department,
      chamberId,
      chamberNameEn: chamber.chamberNameEn,
      chamberNameBn: chamber.chamberNameBn,
      chamberAddressEn: chamber.addressEn,
      chamberAddressBn: chamber.addressBn,
      facilityNameEn: chamber.facilityNameEn,
      facilityNameBn: chamber.facilityNameBn,
      patientUserId: effectivePatientUserId,
      patientName: cleanName,
      patientPhone: normalizedPatientPhone,
      patientEmail: cleanEmail || undefined,
      patientGender: patientGender === 'female' ? 'female' : (patientGender === 'other' ? 'other' : 'male'),
      patientAge: Math.min(130, Math.max(0, parseInt(patientAge, 10) || 30)),
      appointmentDate: cleanDate,
      slotTime: cleanSlot,
      status: 'Pending',
      notes: cleanNotes || undefined,
      consultationFee: chamber.consultationFee,
      timeZone: 'Asia/Dhaka'
    }, ip);

    // Dispatch structured SMS event if provider or dev mock mode is active
    const smsResult = await smsService.sendEventSms(
      'appointment_requested',
      normalizedPatientPhone,
      `Find Doctor BD: Serial request #${apt.appointmentNumber} received for Dr. ${doctor.nameEn} on ${cleanDate} at ${cleanSlot}. Status: Pending confirmation.`
    );

    res.status(201).json({
      success: true,
      message: 'Appointment request received successfully',
      data: apt,
      sms: {
        sent: smsResult.sent,
        configured: smsResult.configured,
        statusMessage: smsResult.statusMessage
      }
    });
  } catch (err: any) {
    if (err?.message === 'SLOT_UNAVAILABLE') {
      return res.status(409).json({
        error: 'This time slot has already been booked. Please select another available time slot.',
        code: 'SLOT_UNAVAILABLE'
      });
    }
    res.status(500).json({ error: 'Unable to submit appointment request right now.' });
  }
});

// Update appointment status (Doctor / Admin / Patient cancel own appointment)
app.patch('/api/appointments/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { status, reason, newDate, newSlotTime } = req.body || {};
    const authUser = req.authUser!;

    const allowedStatuses = ['Pending', 'Confirmed', 'Rescheduled', 'Cancelled', 'Completed', 'No-show'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid appointment status.', code: 'INVALID_STATUS' });
    }

    const existingApt = db.getAppointmentById(req.params.id);
    if (!existingApt) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    // Strict server-side role & ownership enforcement
    if (authUser.role === 'patient') {
      if (status !== 'Cancelled') {
        return res.status(403).json({ error: 'Patients can only cancel their own appointments.' });
      }
      const userNormPhone = normalizeBangladeshMobile(authUser.phone);
      const aptNormPhone = normalizeBangladeshMobile(existingApt.patientPhone);
      const ownsAppointment =
        existingApt.patientUserId === authUser.id ||
        (userNormPhone !== null && aptNormPhone === userNormPhone);
      if (!ownsAppointment) {
        return res.status(403).json({ error: 'You are not authorized to modify this appointment.' });
      }
    } else if (authUser.role === 'doctor') {
      if (!authUser.assignedDoctorId || existingApt.doctorId !== authUser.assignedDoctorId) {
        return res.status(403).json({ error: 'Doctors can only manage appointments for their own schedule.' });
      }
    }

    const cleanReason = sanitizeText(reason, 300);
    const updated = db.updateAppointmentStatus(
      req.params.id,
      status,
      cleanReason || undefined,
      authUser.id,
      authUser.name,
      {
        newDate: typeof newDate === 'string' ? sanitizeText(newDate, 20) : undefined,
        newSlotTime: typeof newSlotTime === 'string' ? sanitizeText(newSlotTime, 32) : undefined,
        ipAddress: getClientIp(req)
      }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    // Dispatch structured SMS event for lifecycle transitions
    const eventMap: Record<string, 'appointment_confirmed' | 'appointment_rescheduled' | 'appointment_cancelled' | undefined> = {
      Confirmed: 'appointment_confirmed',
      Rescheduled: 'appointment_rescheduled',
      Cancelled: 'appointment_cancelled'
    };
    const smsEvent = eventMap[status];
    const smsResult = smsEvent && updated.patientPhone
      ? await smsService.sendEventSms(
          smsEvent,
          updated.patientPhone,
          `Find Doctor BD: Serial #${updated.appointmentNumber} status updated to "${status}" (${updated.appointmentDate} ${updated.slotTime}). Chamber: ${updated.chamberNameEn}.`
        )
      : { sent: false, configured: smsService.isConfigured, statusMessage: 'No SMS event for this transition' };

    res.json({
      success: true,
      data: updated,
      sms: {
        sent: smsResult.sent,
        configured: smsResult.configured,
        statusMessage: smsResult.statusMessage
      }
    });
  } catch (err: any) {
    if (err?.message === 'SLOT_UNAVAILABLE') {
      return res.status(409).json({
        error: 'The selected reschedule time slot is already booked. Please choose another slot.',
        code: 'SLOT_UNAVAILABLE'
      });
    }
    res.status(500).json({ error: 'Unable to update appointment status right now.' });
  }
});

// Admin Chamber Map Pin Editor
app.patch('/api/chambers/:id/location', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  try {
    const { latitude, longitude } = req.body || {};

    if (
      typeof latitude !== 'number' || typeof longitude !== 'number' ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
    ) {
      return res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
    }

    const success = db.updateChamberCoordinates(
      req.params.id,
      latitude,
      longitude,
      req.authUser?.id,
      req.authUser?.name,
      getClientIp(req)
    );
    if (!success) {
      return res.status(404).json({ error: 'Chamber not found.' });
    }

    res.json({ success: true, message: 'Coordinates updated and verified' });
  } catch {
    res.status(500).json({ error: 'Unable to update chamber coordinates.' });
  }
});

// Admin Doctor Verification (Approve / Reject / Suspend / Pending Review)
app.patch('/api/doctors/:id/verify', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  try {
    const { bmdcVerified, scheduleVerified, verifiedStatus, bmdcRegNo, verificationSource, notes } = req.body || {};

    const doc = db.updateDoctorVerification(
      req.params.id,
      Boolean(bmdcVerified),
      Boolean(scheduleVerified),
      sanitizeText(notes, 400),
      req.authUser?.id,
      {
        verifiedStatus,
        bmdcRegNo: sanitizeText(bmdcRegNo, 64),
        verificationSource: sanitizeText(verificationSource, 160),
        adminName: req.authUser?.name,
        ipAddress: getClientIp(req)
      }
    );
    if (!doc) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    res.json({ success: true, data: doc });
  } catch {
    res.status(500).json({ error: 'Unable to update doctor verification status.' });
  }
});

// CSV Import Preview (Admin only)
app.post('/api/import-csv/preview', requireRole('admin'), (req, res) => {
  try {
    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'No data rows provided for preview' });
    }

    const preview = db.previewCsvDoctors(rows);
    res.json({ success: true, data: preview });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// CSV Import (Admin only)
app.post('/api/import-csv', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  try {
    const { rows, filename = 'imported_doctors.csv' } = req.body;

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'No data rows provided for import' });
    }

    const job = db.importCsvDoctors(rows, filename, req.authUser?.name || 'Admin');
    res.json({ success: true, data: job });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Information Reports
app.post('/api/reports', (req, res) => {
  try {
    const { doctorId, doctorName, chamberId, reporterName, reporterContact, issueType, description } = req.body || {};
    const cleanDesc = sanitizeText(description, 1000);
    if (!doctorId || !issueType || !cleanDesc) {
      return res.status(400).json({ error: 'Missing required report fields.' });
    }

    const report = db.createInformationReport({
      doctorId: sanitizeText(doctorId, 80),
      doctorName: sanitizeText(doctorName, 120) || 'Doctor',
      chamberId: chamberId ? sanitizeText(chamberId, 80) : undefined,
      reporterName: sanitizeText(reporterName, 120) || 'Anonymous',
      reporterContact: sanitizeText(reporterContact, 80) || 'None',
      issueType,
      description: cleanDesc
    }, getClientIp(req));

    res.status(201).json({ success: true, data: report });
  } catch {
    res.status(500).json({ error: 'Unable to submit report right now.' });
  }
});

app.get('/api/reports', requireRole('admin'), (_req, res) => {
  res.json({ data: db.getInformationReports() });
});

app.patch('/api/reports/:id', requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { status } = req.body || {};
  if (status !== 'resolved' && status !== 'dismissed') {
    return res.status(400).json({ error: 'Invalid report status. Allowed: resolved, dismissed.' });
  }
  const ok = db.updateReportStatus(req.params.id, status, req.authUser?.id, req.authUser?.name, getClientIp(req));
  if (!ok) return res.status(404).json({ error: 'Report not found.' });
  res.json({ success: true });
});

// Audit logs (Admin only)
app.get('/api/audit-logs', requireRole('admin'), (_req, res) => {
  res.json({ data: db.getAuditLogs() });
});

// Server-side Geocoding adapter with cache
app.get('/api/geocode', (req, res) => {
  const address = (req.query.address as string || '').toLowerCase().trim();
  if (!address) {
    return res.status(400).json({ error: 'Address query parameter required' });
  }

  // Look in cache
  for (const [key, val] of geocodeCache.entries()) {
    if (address.includes(key)) {
      return res.json({
        address,
        latitude: val.lat,
        longitude: val.lng,
        confidence: val.confidence,
        source: 'cached_bd_geo_registry'
      });
    }
  }

  // Fallback to Dhaka central approximate
  res.json({
    address,
    latitude: 23.8103,
    longitude: 90.4125,
    confidence: 'approximate',
    source: 'approximate_dhaka_fallback'
  });
});

// SMS Status and Configuration Inspection Endpoint
app.get('/api/system/sms-status', (_req, res) => {
  res.json({
    configured: smsService.isConfigured,
    provider: smsService.providerName,
    envKeys: {
      apiKey: 'BANGLADESH_SMS_GATEWAY_API_KEY',
      senderId: 'BANGLADESH_SMS_SENDER_ID',
      gatewayUrl: 'BANGLADESH_SMS_GATEWAY_URL'
    },
    message: smsService.isConfigured
      ? `SMS gateway is active using ${smsService.providerName}.`
      : 'SMS gateway is optional and unconfigured. In-app notifications and appointment tracking remain active.'
  });
});

// ----------------- AUTHENTICATION ROUTES -----------------

// Current Session Inspection
app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    return res.status(401).json({ authenticated: false, error: 'Not authenticated' });
  }
  res.json({
    authenticated: true,
    user: req.authUser
  });
});

// Secure Logout (Invalidates server-side session and clears HttpOnly cookie)
app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
  if (req.authToken) {
    revokeSession(req.authToken);
  }
  clearSessionCookie(res);
  res.json({ success: true, message: 'Logged out successfully' });
});

// Patient Registration (Full Name + Mobile Number + Password + Confirm Password ONLY)
app.post('/api/auth/patient/register', (req, res) => {
  try {
    const ip = getClientIp(req);
    const rate = checkSlidingRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many registration attempts. Please try again in ${rate.retryAfterSeconds} seconds.`,
        code: 'RATE_LIMITED'
      });
    }

    const { fullName, mobileNumber, password, confirmPassword, rememberMe = true } = req.body || {};
    const cleanFullName = sanitizeText(fullName, 120);

    if (!cleanFullName || cleanFullName.length < 2) {
      return res.status(400).json({
        error: 'Full name is required (at least 2 characters).',
        code: 'INVALID_NAME'
      });
    }

    const normalizedPhone = normalizeBangladeshMobile(mobileNumber);
    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'Please enter a valid Bangladeshi mobile number (e.g., 017XXXXXXXX or +88017XXXXXXXX).',
        code: 'INVALID_MOBILE'
      });
    }

    const pwdValidation = validatePasswordStrength(password);
    if (!pwdValidation.valid) {
      return res.status(400).json({
        error: pwdValidation.error,
        code: 'WEAK_PASSWORD'
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        error: 'Password and Confirm Password do not match.',
        code: 'PASSWORD_MISMATCH'
      });
    }

    // Prevent duplicate registrations using the same normalized mobile number
    if (db.getUserByPhone(normalizedPhone)) {
      return res.status(409).json({
        error: 'An account with this mobile number already exists. Please log in instead.',
        code: 'DUPLICATE_MOBILE'
      });
    }

    const passwordHash = hashPassword(password);
    const created = db.createPatientUser({
      name: cleanFullName,
      phone: normalizedPhone,
      passwordHash
    });

    const safeUser = sanitizeUser(created);
    const session = createSession(safeUser, Boolean(rememberMe));
    setSessionCookie(res, session);

    res.status(201).json({
      success: true,
      message: 'Patient account created successfully.',
      user: safeUser,
      token: session.token,
      rememberMe: session.rememberMe
    });
  } catch (err: any) {
    if (err?.message === 'DUPLICATE_MOBILE') {
      return res.status(409).json({
        error: 'An account with this mobile number already exists.',
        code: 'DUPLICATE_MOBILE'
      });
    }
    res.status(500).json({ error: 'Unable to create patient account right now.' });
  }
});

// Patient Login (Mobile Number + Password ONLY — NO email login)
app.post('/api/auth/patient/login', (req, res) => {
  try {
    const ip = getClientIp(req);
    const { mobileNumber, password, rememberMe = false, email } = req.body || {};

    if (email && !mobileNumber) {
      return res.status(400).json({
        error: 'Patient login requires a Bangladeshi mobile number and password. Email login is not supported for patients.',
        code: 'MOBILE_ONLY'
      });
    }

    const normalizedPhone = normalizeBangladeshMobile(mobileNumber);
    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'Please enter a valid Bangladeshi mobile number (e.g., 017XXXXXXXX).',
        code: 'INVALID_MOBILE'
      });
    }

    const rateKey = `patient_login:${ip}:${normalizedPhone}`;
    const rateStatus = checkLoginRateLimit(rateKey);
    if (!rateStatus.allowed) {
      return res.status(429).json({
        error: `Too many failed login attempts. Please wait ${Math.ceil(rateStatus.retryAfterSeconds / 60)} minute(s) before trying again.`,
        code: 'LOGIN_COOLDOWN',
        retryAfterSeconds: rateStatus.retryAfterSeconds
      });
    }

    if (!password || typeof password !== 'string') {
      return res.status(400).json({
        error: 'Password is required.',
        code: 'PASSWORD_REQUIRED'
      });
    }

    const userRecord = db.getUserByPhone(normalizedPhone, 'patient');
    if (!userRecord) {
      const fail = recordLoginFailure(rateKey);
      db.addAuditLog(
        fail.locked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        'Auth',
        normalizedPhone,
        fail.locked ? 'Repeated failed patient login attempts triggered temporary cooldown.' : 'Failed patient login attempt.',
        'anonymous',
        'Patient Login',
        { locked: fail.locked },
        ip
      );
      if (fail.locked) {
        return res.status(429).json({
          error: 'Too many failed login attempts. Your login has been temporarily paused for 10 minutes.',
          code: 'LOGIN_COOLDOWN',
          retryAfterSeconds: fail.retryAfterSeconds
        });
      }
      return res.status(401).json({
        error: 'Invalid mobile number or password.',
        code: 'INVALID_CREDENTIALS'
      });
    }

    if (!userRecord.passwordHash) {
      return res.status(401).json({
        error: 'This legacy account does not have a password configured yet. Please use Forgot Password or contact support to set a password.',
        code: 'PASSWORD_NOT_SET'
      });
    }

    const isPasswordValid = verifyPassword(password, userRecord.passwordHash);
    if (!isPasswordValid) {
      const fail = recordLoginFailure(rateKey);
      db.addAuditLog(
        fail.locked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        'Auth',
        userRecord.id,
        fail.locked ? 'Repeated wrong password attempts triggered temporary cooldown.' : 'Invalid password on patient login.',
        userRecord.id,
        userRecord.name,
        { locked: fail.locked },
        ip
      );
      if (fail.locked) {
        return res.status(429).json({
          error: 'Too many failed login attempts. Please wait 10 minutes before trying again.',
          code: 'LOGIN_COOLDOWN',
          retryAfterSeconds: fail.retryAfterSeconds
        });
      }
      return res.status(401).json({
        error: 'Invalid mobile number or password.',
        code: 'INVALID_CREDENTIALS'
      });
    }

    clearLoginFailures(rateKey);
    const safeUser = sanitizeUser(userRecord);
    const session = createSession(safeUser, Boolean(rememberMe));
    setSessionCookie(res, session);

    res.json({
      success: true,
      message: 'Login successful.',
      user: safeUser,
      token: session.token,
      rememberMe: session.rememberMe
    });
  } catch {
    res.status(500).json({ error: 'Unable to complete login right now.' });
  }
});

// Forgot Password — Step 1: Request OTP (Real SMS provider ONLY — never simulates OTP delivery)
app.post('/api/auth/patient/forgot-password/request-otp', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rate = checkSlidingRateLimit(`otp:${ip}`, 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many OTP requests. Please wait ${rate.retryAfterSeconds} seconds.`,
        code: 'RATE_LIMITED'
      });
    }

    const { mobileNumber } = req.body || {};
    const normalizedPhone = normalizeBangladeshMobile(mobileNumber);

    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'Please enter a valid Bangladeshi mobile number.',
        code: 'INVALID_MOBILE'
      });
    }

    // Do NOT simulate OTP delivery or display fake verification success when SMS provider is unconfigured
    if (!smsService.isConfigured) {
      return res.status(503).json({
        success: false,
        smsConfigured: false,
        code: 'SMS_NOT_CONFIGURED',
        error: 'Password recovery via SMS OTP is currently unavailable because no SMS provider is configured. Please configure an SMS gateway or contact support for assistance.'
      });
    }

    const patientUser = db.getUserByPhone(normalizedPhone, 'patient');
    if (!patientUser) {
      return res.status(404).json({
        success: false,
        code: 'ACCOUNT_NOT_FOUND',
        error: 'No patient account found with this mobile number.'
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = generateSecureToken(16);
    const codeHash = hashOtpCode(otpCode, salt);
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

    const smsResult = await smsService.sendSms(
      normalizedPhone,
      `Find Doctor BD: Your password reset OTP is ${otpCode}. Valid for 5 minutes. Do not share this code.`
    );

    if (!smsResult.sent) {
      return res.status(502).json({
        success: false,
        smsConfigured: true,
        code: 'SMS_DELIVERY_FAILED',
        error: smsResult.statusMessage || 'Failed to deliver OTP via SMS provider. Please try again later.'
      });
    }

    passwordResetOtpStore.set(normalizedPhone, {
      userId: patientUser.id,
      phone: normalizedPhone,
      codeHash,
      salt,
      attempts: 0,
      expiresAt
    });

    res.json({
      success: true,
      smsConfigured: true,
      message: 'A 6-digit verification OTP has been sent to your registered mobile number via SMS.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error requesting password reset OTP' });
  }
});

// Forgot Password — Step 2: Verify OTP
app.post('/api/auth/patient/forgot-password/verify-otp', (req, res) => {
  try {
    if (!smsService.isConfigured) {
      return res.status(503).json({
        success: false,
        smsConfigured: false,
        code: 'SMS_NOT_CONFIGURED',
        error: 'SMS OTP verification is unavailable because no SMS provider is configured.'
      });
    }

    const { mobileNumber, otp } = req.body || {};
    const normalizedPhone = normalizeBangladeshMobile(mobileNumber);

    if (!normalizedPhone || !otp || typeof otp !== 'string') {
      return res.status(400).json({
        error: 'Valid mobile number and 6-digit OTP code are required.',
        code: 'INVALID_INPUT'
      });
    }

    const record = passwordResetOtpStore.get(normalizedPhone);
    if (!record) {
      return res.status(400).json({
        error: 'No active OTP request found for this mobile number. Please request a new OTP.',
        code: 'OTP_NOT_FOUND'
      });
    }

    if (Date.now() > record.expiresAt) {
      passwordResetOtpStore.delete(normalizedPhone);
      return res.status(400).json({
        error: 'OTP has expired. Please request a new code.',
        code: 'OTP_EXPIRED'
      });
    }

    if (record.attempts >= 5) {
      passwordResetOtpStore.delete(normalizedPhone);
      return res.status(429).json({
        error: 'Too many invalid OTP attempts. Please request a new code.',
        code: 'TOO_MANY_ATTEMPTS'
      });
    }

    const isMatch = verifyOtpCodeHash(otp.trim(), record.salt, record.codeHash);
    if (!isMatch) {
      record.attempts += 1;
      return res.status(400).json({
        error: 'Invalid verification code.',
        code: 'INVALID_OTP'
      });
    }

    // OTP verified — consume OTP and issue short-lived single-use reset token
    passwordResetOtpStore.delete(normalizedPhone);
    const resetToken = generateSecureToken(32);
    passwordResetTokenStore.set(resetToken, {
      userId: record.userId,
      phone: normalizedPhone,
      expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes
    });

    res.json({
      success: true,
      resetToken,
      message: 'OTP verified. You may now set a new password.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error verifying OTP' });
  }
});

// Forgot Password — Step 3: Set New Password
app.post('/api/auth/patient/forgot-password/reset', (req, res) => {
  try {
    const { mobileNumber, resetToken, newPassword, confirmPassword } = req.body || {};
    const normalizedPhone = normalizeBangladeshMobile(mobileNumber);

    if (!normalizedPhone || !resetToken || typeof resetToken !== 'string') {
      return res.status(400).json({
        error: 'Valid mobile number and password reset token are required.',
        code: 'INVALID_INPUT'
      });
    }

    const tokenRecord = passwordResetTokenStore.get(resetToken);
    if (!tokenRecord || tokenRecord.phone !== normalizedPhone) {
      return res.status(400).json({
        error: 'Invalid or expired password reset session. Please start again.',
        code: 'INVALID_RESET_TOKEN'
      });
    }

    if (Date.now() > tokenRecord.expiresAt) {
      passwordResetTokenStore.delete(resetToken);
      return res.status(400).json({
        error: 'Password reset session has expired. Please request a new OTP.',
        code: 'RESET_TOKEN_EXPIRED'
      });
    }

    const pwdValidation = validatePasswordStrength(newPassword);
    if (!pwdValidation.valid) {
      return res.status(400).json({
        error: pwdValidation.error,
        code: 'WEAK_PASSWORD'
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        error: 'New password and confirm password do not match.',
        code: 'PASSWORD_MISMATCH'
      });
    }

    const newHash = hashPassword(newPassword);
    const updatedUser = db.updateUserPassword(tokenRecord.userId, newHash);
    passwordResetTokenStore.delete(resetToken);

    if (!updatedUser) {
      return res.status(404).json({ error: 'Patient account not found.' });
    }

    // Revoke any existing sessions for security
    revokeAllUserSessions(updatedUser.id);

    res.json({
      success: true,
      message: 'Your password has been updated successfully. You can now log in with your new password.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error resetting password' });
  }
});

// Legacy simulated OTP login endpoints disabled so patients must authenticate with Mobile Number + Password
app.post('/api/auth/request-otp', (_req, res) => {
  res.status(410).json({
    error: 'Patient login now uses Mobile Number and Password. Use /api/auth/patient/login or /api/auth/patient/register.',
    code: 'DEPRECATED_AUTH_METHOD'
  });
});

app.post('/api/auth/verify-otp', (_req, res) => {
  res.status(410).json({
    error: 'Patient login now uses Mobile Number and Password. Use /api/auth/patient/login or /api/auth/patient/register.',
    code: 'DEPRECATED_AUTH_METHOD'
  });
});

// Doctor & Admin Portal Login (Preserves existing Doctor & Admin authentication while issuing secure server sessions)
app.post('/api/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const { role, email } = req.body || {};

  // Strictly block patient passwordless/email login on this endpoint
  if (role === 'patient') {
    return res.status(403).json({
      error: 'Patient accounts must sign in with Mobile Number and Password at /api/auth/patient/login.',
      code: 'PATIENT_PASSWORD_REQUIRED'
    });
  }

  const rateKey = `portal_login:${ip}:${String(email || role || 'portal').toLowerCase()}`;
  const rateStatus = checkLoginRateLimit(rateKey);
  if (!rateStatus.allowed) {
    return res.status(429).json({
      error: `Too many portal login attempts. Please try again in ${Math.ceil(rateStatus.retryAfterSeconds / 60)} minute(s).`,
      code: 'LOGIN_COOLDOWN'
    });
  }

  let matchedUser = undefined;
  if (email && typeof email === 'string') {
    const byEmail = db.getUserByEmail(email);
    if (byEmail && (byEmail.role === 'doctor' || byEmail.role === 'admin')) {
      matchedUser = byEmail;
    } else if (byEmail && byEmail.role === 'patient') {
      return res.status(403).json({
        error: 'Email login is not permitted for patients. Please log in using Mobile Number and Password.',
        code: 'MOBILE_ONLY'
      });
    }
  }

  if (!matchedUser && (role === 'doctor' || role === 'admin')) {
    matchedUser = db.getUserByRole(role);
  }

  if (!matchedUser) {
    recordLoginFailure(rateKey);
    return res.status(400).json({
      error: 'Valid Doctor or Admin credentials are required.',
      code: 'INVALID_ROLE_LOGIN'
    });
  }

  clearLoginFailures(rateKey);
  const safeUser = sanitizeUser(matchedUser);
  const session = createSession(safeUser, true);
  setSessionCookie(res, session);

  res.json({
    success: true,
    user: safeUser,
    token: session.token
  });
});

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', port: PORT, prod: isProd });
});

// Safe API fallback error handler (never leaks stack traces or internal secrets)
app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Error]', err?.message || err);
  if (res.headersSent) return;
  res.status(err?.status || 500).json({
    error: 'An unexpected server error occurred. Please try again later.',
    code: 'INTERNAL_ERROR'
  });
});

// ----------------- VITE / STATIC HANDLING -----------------

async function startServer() {
  const httpServer = http.createServer(app);
  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProd) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : undefined,
      },
      appType: 'spa'
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const shutdown = async () => {
    try {
      if (viteServer) {
        await viteServer.close();
      }
      httpServer.close(() => {
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 2000).unref();
    } catch {
      process.exit(0);
    }
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    console.error(`[Find Doctor BD] Failed to listen on port ${PORT}:`, err.message);
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Find Doctor BD] Server running on port ${PORT} (Prod: ${isProd})`);
  });
}

startServer().catch((err) => {
  console.error('[Find Doctor BD] Fatal server startup error:', err);
  process.exit(1);
});
