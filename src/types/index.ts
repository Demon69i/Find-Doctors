export type Role = 'patient' | 'doctor' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  assignedDoctorId?: string;
  createdAt: string;
}

export interface Specialty {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  icon: string;
  descriptionEn: string;
  descriptionBn: string;
  doctorCount?: number;
}

export interface Schedule {
  id: string;
  chamberId: string;
  dayOfWeek: string; // 'Monday', 'Friday', etc.
  dayOfWeekBn: string;
  startTime: string; // '17:00'
  endTime: string;   // '21:00'
  maxPatientsPerSession: number;
  slotDurationMinutes: number;
  active: boolean;
}

export interface Chamber {
  id: string;
  doctorId: string;
  facilityId?: string;
  facilityNameEn?: string;
  facilityNameBn?: string;
  chamberNameEn: string;
  chamberNameBn: string;
  addressEn: string;
  addressBn: string;
  division: string;
  district: string;
  area: string;
  latitude: number | null;
  longitude: number | null;
  locationVerified: boolean;
  consultationFee: number | null;
  followUpFee: number | null;
  bookingPhone: string;
  roomNumber: string;
  schedules: Schedule[];
  sittingTimeText?: string | null;
  daysAvailableText?: string | null;
  offDayText?: string | null;
  appointmentInfo?: string | null;
  scheduleNotice?: string | null;
  source?: string;
  lastVerifiedDate: string;
  distanceKm?: number;
}

export interface Doctor {
  id: string;
  nameEn: string;
  nameBn: string;
  titleEn: string;
  titleBn: string;
  degreesEn: string;
  degreesBn: string;
  currentWorkplaceEn: string;
  currentWorkplaceBn: string;
  bmdcRegNo: string;
  experienceYears: number;
  verifiedStatus: 'verified' | 'unverified' | 'pending_review' | 'rejected' | 'suspended';
  bmdcVerified: boolean;
  scheduleVerified: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  verificationSource?: string;
  lastVerifiedDate: string;
  avatarUrl: string;
  gender: 'male' | 'female' | 'other';
  onLeave: string | null;
  department: string;
  specialties: string[];
  specialtyIds: string[];
  chambers: Chamber[];
  averageRating?: number;
  reviewCount?: number;
  profileUrl?: string;
  source?: string;
  sources?: string[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface DoctorSuggestion {
  id: string;
  nameEn: string;
  nameBn: string;
  titleEn: string;
  titleBn: string;
  specialty: string;
  area: string;
  workplace: string;
  avatarUrl: string;
  gender?: 'male' | 'female' | 'other' | string;
  bmdcVerified: boolean;
  bmdcRegNo: string;
}

export interface Facility {
  id: string;
  nameEn: string;
  nameBn: string;
  type: 'Hospital' | 'Diagnostic Center' | 'Clinic';
  division: string;
  district: string;
  area: string;
  addressEn: string;
  addressBn: string;
  latitude: number | null;
  longitude: number | null;
  locationVerified: boolean;
  phone: string;
  email: string;
  website?: string;
  imageUrl?: string;
  doctorCount?: number;
  descriptionEn?: string;
  descriptionBn?: string;
}

export type AppointmentStatus = 
  | 'Pending' 
  | 'Confirmed' 
  | 'Rescheduled' 
  | 'Cancelled' 
  | 'Completed' 
  | 'No-show';

export interface Appointment {
  id: string;
  appointmentNumber: string; // e.g. DOC-2026-8492
  doctorId: string;
  doctorNameEn: string;
  doctorNameBn: string;
  doctorDepartment: string;
  doctorGender?: 'male' | 'female' | 'other' | string;
  chamberId: string;
  chamberNameEn: string;
  chamberNameBn: string;
  chamberAddressEn: string;
  chamberAddressBn: string;
  facilityNameEn?: string;
  facilityNameBn?: string;
  patientUserId: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  patientGender: 'male' | 'female' | 'other';
  patientAge: number;
  appointmentDate: string; // YYYY-MM-DD
  slotTime: string; // '18:00'
  status: AppointmentStatus;
  notes?: string;
  consultationFee?: number | null;
  rescheduleReason?: string;
  cancelReason?: string;
  timeZone: 'Asia/Dhaka';
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleException {
  id: string;
  doctorId: string;
  chamberId?: string;
  date: string;
  isClosed: boolean;
  reasonEn: string;
  reasonBn: string;
}

export interface VerificationRecord {
  id: string;
  doctorId: string;
  doctorName: string;
  bmdcRegNo: string;
  verificationType: 'BMDC_LICENSE' | 'CHAMBER_VISIT' | 'FACILITY_AUTH' | 'SCHEDULE_CHECK';
  verifiedByAdminId: string;
  status: 'approved' | 'rejected' | 'pending';
  evidenceDetails: string;
  verifiedAt: string;
  notes?: string;
}

export interface ImportJob {
  id: string;
  filename: string;
  totalRows: number;
  importedCount: number;
  addedCount?: number;
  updatedCount?: number;
  skippedCount?: number;
  failedCount?: number;
  skippedDuplicates: number;
  errorCount: number;
  errors: Array<{ row: number; reason: string; data?: any }>;
  createdAt: string;
  createdBy: string;
}

export interface InformationReport {
  id: string;
  doctorId: string;
  doctorName: string;
  chamberId?: string;
  reporterName: string;
  reporterContact: string;
  issueType: 'wrong_fee' | 'wrong_schedule' | 'wrong_location' | 'left_facility' | 'other';
  description: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  metadata?: Record<string, string | number | boolean | null | undefined>;
  timestamp: string;
  ipAddress?: string;
}

export interface Review {
  id: string;
  doctorId: string;
  doctorNameEn?: string;
  appointmentId: string;
  patientUserId: string;
  patientName: string;
  overallRating: number;
  behaviorRating?: number;
  waitingTimeRating?: number;
  comment: string;
  verifiedPatient: boolean;
  status: 'published' | 'hidden' | 'removed';
  moderatedBy?: string;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorRatingSummary {
  averageRating: number | null;
  behaviorAverage: number | null;
  waitingTimeAverage: number | null;
  reviewCount: number;
}

export interface AppointmentSlotOption {
  time: string;
  label: string;
  available: boolean;
  booked: boolean;
}

export interface GeocodeResult {
  address: string;
  latitude: number;
  longitude: number;
  confidence: 'exact' | 'high' | 'approximate';
  source: string;
}
