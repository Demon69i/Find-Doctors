import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { Language } from '../i18n/translations.ts';
import { translations } from '../i18n/translations.ts';
import type { User, Doctor } from '../types/index.ts';

const AUTH_TOKEN_KEY = 'finddoctor_auth_token';
const LEGACY_USER_KEY = 'finddoctor_user';

function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || sessionStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveAuthToken(token: string | undefined, rememberMe: boolean): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
    if (!token) return;
    if (rememberMe) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // Storage unavailable (e.g., restricted browser privacy mode); HttpOnly cookie still works
  }
}

function clearStoredAuth(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface AuthActionResult {
  ok: boolean;
  user?: User;
  error?: string;
  code?: string;
}

export interface PatientLoginPayload {
  mobileNumber: string;
  password: string;
  rememberMe?: boolean;
}

export interface PatientRegisterPayload {
  fullName: string;
  mobileNumber: string;
  password: string;
  confirmPassword: string;
  rememberMe?: boolean;
}

export interface GeoLocationState {
  lat: number | null;
  lng: number | null;
  source: 'none' | 'gps' | 'manual';
  status: 'idle' | 'loading' | 'success' | 'denied' | 'unavailable' | 'timeout' | 'error';
  errorMessage?: string;
  isIframeRestricted?: boolean;
}

interface AppContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof translations)['en'];
  user: User | null;
  authLoading: boolean;
  setUser: (u: User | null) => void;
  getAuthHeaders: () => Record<string, string>;
  loginPatient: (payload: PatientLoginPayload) => Promise<AuthActionResult>;
  registerPatient: (payload: PatientRegisterPayload) => Promise<AuthActionResult>;
  loginAs: (role: 'doctor' | 'admin') => Promise<AuthActionResult>;
  logout: () => Promise<void>;

  // Geolocation & User Starting Position
  geo: GeoLocationState;
  requestNearMe: () => void;
  setManualLocation: (lat: number, lng: number) => void;
  clearNearMe: () => void;

  // Active search/directory filters
  searchTerm: string;
  setSearchTerm: (s: string) => void;
  selectedSpecialty: string;
  setSelectedSpecialty: (s: string) => void;
  selectedDivision: string;
  setSelectedDivision: (d: string) => void;
  selectedDistrict: string;
  setSelectedDistrict: (d: string) => void;
  selectedFacility: string;
  setSelectedFacility: (f: string) => void;
  feeRange: [number, number];
  setFeeRange: (r: [number, number]) => void;
  verifiedOnly: boolean;
  setVerifiedOnly: (v: boolean) => void;
  resetAllFilters: () => void;

  // Active modals
  bookingDoctor: Doctor | null;
  setBookingDoctor: (doc: Doctor | null) => void;
  reportDoctor: Doctor | null;
  setReportDoctor: (doc: Doctor | null) => void;

  // Notifications
  notification: { message: string; type: 'success' | 'error' | 'info' } | null;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('finddoctor_lang') as Language) || 'bn';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const [geo, setGeo] = useState<GeoLocationState>({
    lat: null,
    lng: null,
    source: 'none',
    status: 'idle'
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedFacility, setSelectedFacility] = useState('');
  const [feeRange, setFeeRange] = useState<[number, number]>([0, 3000]);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [bookingDoctor, setBookingDoctor] = useState<Doctor | null>(null);
  const [reportDoctor, setReportDoctor] = useState<Doctor | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('finddoctor_lang', lang);
  }, []);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification(prev => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    const token = getStoredAuthToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  // Hydrate server-verified session on startup (never trusts local-only fake sessions)
  useEffect(() => {
    let active = true;
    const hydrateSession = async () => {
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'include',
          headers: getAuthHeaders()
        });
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          if (data?.authenticated && data?.user) {
            setUser(data.user);
          } else {
            clearStoredAuth();
            setUser(null);
          }
        } else {
          clearStoredAuth();
          setUser(null);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    };

    hydrateSession();
    return () => {
      active = false;
    };
  }, [getAuthHeaders]);

  const loginPatient = useCallback(
    async ({ mobileNumber, password, rememberMe = false }: PatientLoginPayload): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/patient/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mobileNumber, password, rememberMe })
        });
        const data = await res.json();

        if (!res.ok || !data?.success || !data?.user) {
          return {
            ok: false,
            error: data?.error || (language === 'bn' ? 'লগইন করা যায়নি' : 'Login failed'),
            code: data?.code
          };
        }

        saveAuthToken(data.token, Boolean(rememberMe));
        setUser(data.user);
        notify(
          language === 'bn'
            ? `${data.user.name} হিসেবে লগইন সম্পন্ন হয়েছে`
            : `Welcome back, ${data.user.name}`,
          'success'
        );
        return { ok: true, user: data.user };
      } catch (err: any) {
        return {
          ok: false,
          error: err?.message || (language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে' : 'Unable to reach server')
        };
      }
    },
    [language, notify]
  );

  const registerPatient = useCallback(
    async ({
      fullName,
      mobileNumber,
      password,
      confirmPassword,
      rememberMe = true
    }: PatientRegisterPayload): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/patient/register', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullName, mobileNumber, password, confirmPassword, rememberMe })
        });
        const data = await res.json();

        if (!res.ok || !data?.success || !data?.user) {
          return {
            ok: false,
            error: data?.error || (language === 'bn' ? 'অ্যাকাউন্ট তৈরি করা যায়নি' : 'Registration failed'),
            code: data?.code
          };
        }

        saveAuthToken(data.token, Boolean(rememberMe));
        setUser(data.user);
        notify(
          language === 'bn'
            ? `${data.user.name} — আপনার রোগী অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে`
            : `Account created! Welcome, ${data.user.name}`,
          'success'
        );
        return { ok: true, user: data.user };
      } catch (err: any) {
        return {
          ok: false,
          error: err?.message || (language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে' : 'Unable to reach server')
        };
      }
    },
    [language, notify]
  );

  // Doctor & Admin portal authentication preserved separately from patient mobile/password auth
  const loginAs = useCallback(
    async (role: 'doctor' | 'admin'): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role })
        });
        const data = await res.json();
        if (res.ok && data?.success && data?.user) {
          saveAuthToken(data.token, true);
          setUser(data.user);
          notify(
            language === 'bn'
              ? `${data.user.name} হিসেবে লগইন সম্পন্ন হয়েছে`
              : `Logged in as ${data.user.name} (${role})`,
            'success'
          );
          return { ok: true, user: data.user };
        }
        const errMsg = data?.error || (language === 'bn' ? 'লগইন ব্যর্থ হয়েছে' : 'Portal login failed');
        notify(errMsg, 'error');
        return { ok: false, error: errMsg, code: data?.code };
      } catch (err: any) {
        console.error('Portal login error', err);
        return { ok: false, error: err?.message || 'Portal login failed' };
      }
    },
    [language, notify]
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders()
      });
    } catch {
      // Proceed with local cleanup even if network call fails
    } finally {
      clearStoredAuth();
      setUser(null);
      notify(language === 'bn' ? 'নিরাপদে লগআউট সম্পন্ন হয়েছে' : 'Logged out successfully', 'info');
    }
  }, [getAuthHeaders, language, notify]);

  const requestNearMe = useCallback(() => {
    if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost') {
      const msg = language === 'bn'
        ? 'লোকেশন সুবিধার জন্য নিরাপদ সংযোগ (HTTPS) প্রয়োজন। অনুগ্রহ করে জেলা বেছে নিন অথবা ম্যাপে শুরুর স্থান দিন।'
        : 'Geolocation requires a secure connection (HTTPS). Please select your district or set a starting point on the map.';
      setGeo(prev => ({
        lat: prev.lat,
        lng: prev.lng,
        source: prev.source,
        status: 'error',
        errorMessage: msg
      }));
      notify(msg, 'error');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = language === 'bn'
        ? 'আপনার ব্রাউজারে লোকেশন সুবিধা সমর্থিত নয়। অনুগ্রহ করে ম্যানুয়ালি ম্যাপে শুরুর স্থান নির্ধারণ করুন।'
        : 'Geolocation is not supported by your browser. You can click on the map to set your starting location.';
      setGeo(prev => ({
        lat: prev.lat,
        lng: prev.lng,
        source: prev.source,
        status: 'error',
        errorMessage: msg
      }));
      notify(msg, 'error');
      return;
    }

    setGeo(prev => ({ ...prev, status: 'loading', errorMessage: undefined }));

    const isIframe = typeof window !== 'undefined' && window.self !== window.top;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
          setGeo({
            lat,
            lng,
            source: 'gps',
            status: 'success',
            errorMessage: undefined,
            isIframeRestricted: false
          });
          notify(
            language === 'bn'
              ? 'আপনার অবস্থান সনাক্ত হয়েছে (আনুমানিক সরলরেখার দূরত্ব অনুযায়ী সাজানো হচ্ছে)'
              : 'Location detected (sorting by approx. straight-line distance)',
            'success'
          );
        } else {
          setGeo(prev => ({
            lat: prev.lat,
            lng: prev.lng,
            source: prev.source,
            status: 'unavailable',
            errorMessage: language === 'bn' ? 'অকার্যকর স্থানাঙ্ক প্রাপ্ত হয়েছে।' : 'Invalid coordinates received from GPS.'
          }));
        }
      },
      (error) => {
        let status: 'denied' | 'unavailable' | 'timeout' = 'denied';
        let msg = '';
        let isIframeRestricted = false;

        switch (error.code) {
          case error.PERMISSION_DENIED:
            status = 'denied';
            if (isIframe) {
              isIframeRestricted = true;
              msg = language === 'bn'
                ? 'ব্রাউজার বা প্রিভিউ ফ্রেমে লোকেশন অনুমতি পাওয়া যায়নি। আপনি ব্রাউজারে পারমিশন দিতে পারেন অথবা ম্যাপে শুরুর স্থান নির্ধারণ করতে পারেন।'
                : 'Location permission was not granted in this browser or preview frame. You can allow location access or set a starting point directly on the map.';
            } else {
              msg = language === 'bn'
                ? 'লোকেশন অনুমতি দেওয়া হয়নি। আপনি ব্রাউজারে অনুমতি দিতে পারেন অথবা ম্যাপে ক্লিক করে শুরুর স্থান নির্বাচন করতে পারেন।'
                : 'Location access was not granted. You can enable it in browser settings or click on the map to set your starting location.';
            }
            break;

          case error.POSITION_UNAVAILABLE:
            status = 'unavailable';
            msg = language === 'bn'
              ? 'বর্তমান জিপিএস অবস্থান সনাক্ত করা সম্ভব হয়নি। অনুগ্রহ করে ম্যাপে ক্লিক করে শুরুর স্থান নির্বাচন করুন।'
              : 'Current position is unavailable. You can click on the map to set your starting location.';
            break;

          case error.TIMEOUT:
            status = 'timeout';
            msg = language === 'bn'
              ? 'লোকেশন পেতে অতিরিক্ত সময় লেগেছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন বা ম্যাপে ক্লিক করুন।'
              : 'Location request timed out. Please try again or click on the map to set your location.';
            break;

          default:
            msg = language === 'bn'
              ? 'লোকেশন সেবা সাময়িকভাবে অনুপলব্ধ। অনুগ্রহ করে জেলা বেছে নিন বা ম্যাপে শুরুর স্থান দিন।'
              : 'Location service unavailable. Please select your district or set your starting location on the map.';
        }

        setGeo(prev => {
          const hadPreviousPoint = prev.lat !== null && prev.lng !== null;
          return {
            lat: prev.lat,
            lng: prev.lng,
            source: prev.source,
            status: hadPreviousPoint ? 'success' : status,
            errorMessage: msg,
            isIframeRestricted
          };
        });

        notify(msg, 'error');
      },
      { timeout: 8000, enableHighAccuracy: false, maximumAge: 60000 }
    );
  }, [language, notify]);

  const setManualLocation = useCallback((lat: number, lng: number) => {
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      setGeo({
        lat,
        lng,
        source: 'manual',
        status: 'success',
        errorMessage: undefined,
        isIframeRestricted: false
      });
      notify(
        language === 'bn'
          ? 'ম্যাপে আপনার শুরুর স্থান নির্ধারিত হয়েছে (দূরত্ব হিসাব করা হচ্ছে)'
          : 'Starting point set on map (calculating approx. distance)',
        'info'
      );
    }
  }, [language, notify]);

  const clearNearMe = useCallback(() => {
    setGeo({
      lat: null,
      lng: null,
      source: 'none',
      status: 'idle',
      errorMessage: undefined
    });
  }, []);

  const resetAllFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedSpecialty('');
    setSelectedDivision('');
    setSelectedDistrict('');
    setSelectedFacility('');
    setFeeRange([0, 3000]);
    setVerifiedOnly(false);
  }, []);

  const t = translations[language];

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t,
        user,
        authLoading,
        setUser,
        getAuthHeaders,
        loginPatient,
        registerPatient,
        loginAs,
        logout,
        geo,
        requestNearMe,
        setManualLocation,
        clearNearMe,
        searchTerm,
        setSearchTerm,
        selectedSpecialty,
        setSelectedSpecialty,
        selectedDivision,
        setSelectedDivision,
        selectedDistrict,
        setSelectedDistrict,
        selectedFacility,
        setSelectedFacility,
        feeRange,
        setFeeRange,
        verifiedOnly,
        setVerifiedOnly,
        resetAllFilters,
        bookingDoctor,
        setBookingDoctor,
        reportDoctor,
        setReportDoctor,
        notification,
        notify
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
