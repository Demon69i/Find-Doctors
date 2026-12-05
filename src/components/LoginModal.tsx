import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { User } from '../types/index.ts';
import {
  X,
  Phone,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  User as UserIcon,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Info
} from 'lucide-react';

export type AuthModalMode = 'login' | 'register' | 'forgot';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: AuthModalMode;
  onAuthSuccess?: (user: User) => void;
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9'
};

function normalizeClientBdMobile(raw: string): string | null {
  const ascii = raw.replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch);
  let cleaned = ascii.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+880')) cleaned = cleaned.slice(3);
  else if (cleaned.startsWith('00880')) cleaned = cleaned.slice(4);
  else if (cleaned.startsWith('880') && cleaned.length === 13) cleaned = cleaned.slice(2);
  return /^01[3-9]\d{8}$/.test(cleaned) ? cleaned : null;
}

function checkPasswordRules(pwd: string) {
  return {
    minLength: pwd.length >= 8 && pwd.length <= 128,
    hasLetter: /[A-Za-z]/.test(pwd),
    hasNumber: /\d/.test(pwd)
  };
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'login',
  onAuthSuccess
}) => {
  const { language, t, loginPatient, registerPatient } = useApp();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);

  // Login form state (Mobile Number + Password ONLY)
  const [loginMobile, setLoginMobile] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Registration form state (Full Name + Mobile Number + Password + Confirm Password — NO email)
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  // Forgot Password state (Mobile Number -> Real SMS OTP -> New Password)
  const [forgotStep, setForgotStep] = useState<'request' | 'verify' | 'reset'>('request');
  const [forgotMobile, setForgotMobile] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [smsUnavailableNotice, setSmsUnavailableNotice] = useState<string | null>(null);

  // Feedback & loading
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg(null);
      setSuccessMsg(null);
      setSmsUnavailableNotice(null);
      setForgotStep('request');
      setForgotOtp('');
      setResetToken('');
      setLoginPassword('');
      setRegPassword('');
      setRegConfirmPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setSmsUnavailableNotice(null);
    if (nextMode === 'forgot') {
      setForgotStep('request');
      if (loginMobile && !forgotMobile) {
        setForgotMobile(loginMobile);
      }
    }
  };

  const handlePatientLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (loginMobile.includes('@')) {
      setErrorMsg(
        language === 'bn'
          ? 'রোগী লগইনের জন্য ইমেইল নয়, বাংলাদেশি মোবাইল নম্বর ব্যবহার করুন (যেমন: 017XXXXXXXX)।'
          : 'Patient login uses Mobile Number only. Please enter your Bangladeshi mobile number instead of an email.'
      );
      return;
    }

    const normalized = normalizeClientBdMobile(loginMobile);
    if (!normalized) {
      setErrorMsg(
        language === 'bn'
          ? 'সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX বা +88017XXXXXXXX)।'
          : 'Please enter a valid Bangladeshi mobile number (e.g., 017XXXXXXXX or +88017XXXXXXXX).'
      );
      return;
    }

    if (!loginPassword) {
      setErrorMsg(language === 'bn' ? 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।' : 'Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const result = await loginPatient({
        mobileNumber: normalized,
        password: loginPassword,
        rememberMe
      });

      if (!result.ok || !result.user) {
        if (result.code === 'INVALID_CREDENTIALS') {
          setErrorMsg(
            language === 'bn'
              ? 'মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।'
              : 'Invalid mobile number or password.'
          );
        } else if (result.code === 'PASSWORD_NOT_SET') {
          setErrorMsg(
            language === 'bn'
              ? 'এই পুরনো অ্যাকাউন্টে এখনো পাসওয়ার্ড সেট করা হয়নি। অনুগ্রহ করে নতুন অ্যাকাউন্ট তৈরি করুন বা সহায়তার জন্য যোগাযোগ করুন।'
              : result.error || 'This legacy account does not have a password configured yet.'
          );
        } else {
          setErrorMsg(result.error || (language === 'bn' ? 'লগইন করা যায়নি।' : 'Login failed.'));
        }
        return;
      }

      onAuthSuccess?.(result.user);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handlePatientRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (regName.trim().length < 2) {
      setErrorMsg(
        language === 'bn'
          ? 'পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
          : 'Please enter your full name (at least 2 characters).'
      );
      return;
    }

    const normalized = normalizeClientBdMobile(regMobile);
    if (!normalized) {
      setErrorMsg(
        language === 'bn'
          ? 'সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX বা +88017XXXXXXXX)।'
          : 'Please enter a valid Bangladeshi mobile number (e.g., 017XXXXXXXX or +88017XXXXXXXX).'
      );
      return;
    }

    const rules = checkPasswordRules(regPassword);
    if (!rules.minLength || !rules.hasLetter || !rules.hasNumber) {
      setErrorMsg(
        language === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।'
          : 'Password must be at least 8 characters and include at least one letter and one number.'
      );
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setErrorMsg(
        language === 'bn'
          ? 'পাসওয়ার্ড এবং নিশ্চিত পাসওয়ার্ড মেলেনি।'
          : 'Password and Confirm Password do not match.'
      );
      return;
    }

    setLoading(true);
    try {
      const result = await registerPatient({
        fullName: regName.trim(),
        mobileNumber: normalized,
        password: regPassword,
        confirmPassword: regConfirmPassword,
        rememberMe
      });

      if (!result.ok || !result.user) {
        if (result.code === 'DUPLICATE_MOBILE') {
          setErrorMsg(
            language === 'bn'
              ? 'এই মোবাইল নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট নিবন্ধিত আছে। অনুগ্রহ করে লগইন করুন।'
              : 'An account with this mobile number already exists. Please log in instead.'
          );
        } else {
          setErrorMsg(result.error || (language === 'bn' ? 'অ্যাকাউন্ট তৈরি করা যায়নি।' : 'Registration failed.'));
        }
        return;
      }

      onAuthSuccess?.(result.user);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSmsUnavailableNotice(null);

    const normalized = normalizeClientBdMobile(forgotMobile);
    if (!normalized) {
      setErrorMsg(
        language === 'bn'
          ? 'আপনার নিবন্ধিত বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।'
          : 'Please enter your registered Bangladeshi mobile number (e.g., 017XXXXXXXX).'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/patient/forgot-password/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNumber: normalized })
      });
      const data = await res.json();

      if (res.status === 503 || data?.code === 'SMS_NOT_CONFIGURED' || data?.smsConfigured === false) {
        setSmsUnavailableNotice(
          language === 'bn'
            ? 'বর্তমানে কোনো বাস্তব এসএমএস (SMS) গেটওয়ে কনফিগার করা না থাকায় ওটিপি পাঠানো সম্ভব হচ্ছে না। পাসওয়ার্ড পুনরুদ্ধারের জন্য সিস্টেম অ্যাডমিনের মাধ্যমে SMS প্রোভাইডার যুক্ত করতে হবে অথবা হেল্পডেস্কে যোগাযোগ করুন।'
            : data?.error ||
                'SMS OTP password recovery is currently unavailable because no SMS provider is configured. Please configure an SMS gateway or contact support.'
        );
        return;
      }

      if (!res.ok || !data?.success) {
        if (data?.code === 'ACCOUNT_NOT_FOUND') {
          setErrorMsg(
            language === 'bn'
              ? 'এই মোবাইল নম্বরে কোনো রোগী অ্যাকাউন্ট পাওয়া যায়নি।'
              : 'No patient account found with this mobile number.'
          );
        } else {
          setErrorMsg(data?.error || (language === 'bn' ? 'ওটিপি পাঠানো যায়নি।' : 'Could not send OTP.'));
        }
        return;
      }

      setForgotMobile(normalized);
      setForgotStep('verify');
      setSuccessMsg(
        language === 'bn'
          ? 'আপনার নিবন্ধিত মোবাইল নম্বরে ৬-সংখ্যার ওটিপি কোড পাঠানো হয়েছে।'
          : 'A 6-digit OTP has been sent via SMS to your registered mobile number.'
      );
    } catch {
      setErrorMsg(language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!/^\d{6}$/.test(forgotOtp.trim())) {
      setErrorMsg(
        language === 'bn' ? 'সঠিক ৬-সংখ্যার ওটিপি কোড লিখুন।' : 'Please enter the 6-digit verification code.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/patient/forgot-password/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNumber: forgotMobile, otp: forgotOtp.trim() })
      });
      const data = await res.json();

      if (!res.ok || !data?.success || !data?.resetToken) {
        setErrorMsg(data?.error || (language === 'bn' ? 'ওটিপি কোডটি সঠিক নয়।' : 'Invalid verification code.'));
        return;
      }

      setResetToken(data.resetToken);
      setForgotStep('reset');
      setSuccessMsg(
        language === 'bn'
          ? 'ওটিপি যাচাই সম্পন্ন হয়েছে। এখন আপনার নতুন পাসওয়ার্ড সেট করুন।'
          : 'OTP verified. Please create a new password.'
      );
    } catch {
      setErrorMsg(language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const rules = checkPasswordRules(newPassword);
    if (!rules.minLength || !rules.hasLetter || !rules.hasNumber) {
      setErrorMsg(
        language === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অন্তত একটি অক্ষর ও একটি সংখ্যা থাকতে হবে।'
          : 'New password must be at least 8 characters and include at least one letter and one number.'
      );
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setErrorMsg(
        language === 'bn' ? 'নতুন পাসওয়ার্ড দুটি মেলেনি।' : 'New password and confirm password do not match.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/patient/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: forgotMobile,
          resetToken,
          newPassword,
          confirmPassword: confirmNewPassword
        })
      });
      const data = await res.json();

      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || (language === 'bn' ? 'পাসওয়ার্ড আপডেট করা যায়নি।' : 'Could not update password.'));
        return;
      }

      setLoginMobile(forgotMobile);
      setLoginPassword('');
      setMode('login');
      setForgotStep('request');
      setResetToken('');
      setForgotOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccessMsg(
        language === 'bn'
          ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Password updated successfully. Please log in with your new password.'
      );
    } catch {
      setErrorMsg(language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const regRules = checkPasswordRules(regPassword);
  const resetRules = checkPasswordRules(newPassword);

  const modalTitle =
    mode === 'login'
      ? language === 'bn'
        ? 'রোগী লগইন'
        : 'Patient Login'
      : mode === 'register'
      ? language === 'bn'
        ? 'নতুন রোগী অ্যাকাউন্ট তৈরি'
        : 'Create Patient Account'
      : language === 'bn'
      ? 'পাসওয়ার্ড পুনরুদ্ধার'
      : 'Reset Password';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-auth-modal-title"
    >
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="bg-teal-700 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-teal-200 shrink-0" />
            <div>
              <h3 id="patient-auth-modal-title" className="font-extrabold text-base leading-tight">
                {modalTitle}
              </h3>
              <p className="text-[11px] text-teal-100 mt-0.5">
                {language === 'bn'
                  ? 'শুধুমাত্র বাংলাদেশি মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে'
                  : 'Mobile number & password authentication'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition cursor-pointer"
            aria-label={language === 'bn' ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* MODE 1: PATIENT LOGIN (MOBILE NUMBER + PASSWORD ONLY) */}
          {mode === 'login' && (
            <form onSubmit={handlePatientLogin} className="space-y-4" noValidate>
              <div>
                <label htmlFor="patient-login-mobile" className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'} *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="patient-login-mobile"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={loginMobile}
                    onChange={(e) => setLoginMobile(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  {language === 'bn'
                    ? '১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)'
                    : 'Enter your 11-digit Bangladesh mobile number (e.g., 017XXXXXXXX)'}
                </p>
              </div>

              <div>
                <label htmlFor="patient-login-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'bn' ? 'পাসওয়ার্ড' : 'Password'} *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="patient-login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={language === 'bn' ? 'আপনার পাসওয়ার্ড লিখুন' : 'Enter your password'}
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                    aria-label={
                      showLoginPassword
                        ? language === 'bn'
                          ? 'পাসওয়ার্ড লুকান'
                          : 'Hide password'
                        : language === 'bn'
                        ? 'পাসওয়ার্ড দেখুন'
                        : 'Show password'
                    }
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember Me + Forgot Password */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>{language === 'bn' ? 'আমাকে মনে রাখুন' : 'Remember Me'}</span>
                </label>

                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-bold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer"
                >
                  {language === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
              >
                {loading ? t.loading : language === 'bn' ? 'লগইন করুন' : 'Login'}
              </button>

              <div className="pt-3 border-t border-slate-100 text-center text-xs text-slate-600">
                <span>
                  {language === 'bn' ? 'অ্যাকাউন্ট নেই? ' : "Don't have an account? "}
                </span>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-bold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer"
                >
                  {language === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create New Account'}
                </button>
              </div>
            </form>
          )}

          {/* MODE 2: PATIENT REGISTRATION (FULL NAME + MOBILE + PASSWORD + CONFIRM PASSWORD) */}
          {mode === 'register' && (
            <form onSubmit={handlePatientRegister} className="space-y-4" noValidate>
              <div>
                <label htmlFor="patient-reg-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'bn' ? 'পূর্ণ নাম' : 'Full Name'} *
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="patient-reg-name"
                    type="text"
                    autoComplete="name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={language === 'bn' ? 'যেমন: মোহাম্মদ রহিম' : 'e.g., Mohammad Rahim'}
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="patient-reg-mobile" className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'} *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="patient-reg-mobile"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={regMobile}
                    onChange={(e) => setRegMobile(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="patient-reg-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'bn' ? 'পাসওয়ার্ড' : 'Password'} *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="patient-reg-password"
                    type={showRegPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder={language === 'bn' ? 'কমপক্ষে ৮ অক্ষর (অক্ষর + সংখ্যা)' : 'At least 8 chars (letter + number)'}
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                  <span className={regRules.minLength ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                    {regRules.minLength ? '✓' : '•'} {language === 'bn' ? '৮+ অক্ষর' : '8+ characters'}
                  </span>
                  <span className={regRules.hasLetter ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                    {regRules.hasLetter ? '✓' : '•'} {language === 'bn' ? 'অন্তত ১টি ইংরেজি অক্ষর' : 'At least 1 letter'}
                  </span>
                  <span className={regRules.hasNumber ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                    {regRules.hasNumber ? '✓' : '•'} {language === 'bn' ? 'অন্তত ১টি সংখ্যা' : 'At least 1 number'}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="patient-reg-confirm-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                  {language === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'} *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="patient-reg-confirm-password"
                    type={showRegConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder={language === 'bn' ? 'পাসওয়ার্ড পুনরায় লিখুন' : 'Re-enter your password'}
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                    aria-label={showRegConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
              >
                {loading
                  ? t.loading
                  : language === 'bn'
                  ? 'রোগী অ্যাকাউন্ট তৈরি করুন'
                  : 'Create Patient Account'}
              </button>

              <div className="pt-3 border-t border-slate-100 text-center text-xs text-slate-600">
                <span>
                  {language === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে? ' : 'Already have an account? '}
                </span>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer"
                >
                  {language === 'bn' ? 'লগইন করুন' : 'Login'}
                </button>
              </div>
            </form>
          )}

          {/* MODE 3: FORGOT PASSWORD (REAL SMS OTP RECOVERY ONLY) */}
          {mode === 'forgot' && (
            <div className="space-y-4">
              {smsUnavailableNotice && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex items-start gap-2.5 leading-relaxed">
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{smsUnavailableNotice}</span>
                </div>
              )}

              {forgotStep === 'request' && (
                <form onSubmit={handleForgotRequestOtp} className="space-y-4" noValidate>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {language === 'bn'
                      ? 'আপনার নিবন্ধিত মোবাইল নম্বর লিখুন। সক্রিয় SMS গেটওয়ে যুক্ত থাকলে যাচাইয়ের জন্য ৬-সংখ্যার ওটিপি পাঠানো হবে।'
                      : 'Enter your registered mobile number. If an SMS provider is configured, a 6-digit OTP will be sent to verify your identity.'}
                  </p>

                  <div>
                    <label htmlFor="patient-forgot-mobile" className="block text-xs font-bold text-slate-700 mb-1.5">
                      {language === 'bn' ? 'নিবন্ধিত মোবাইল নম্বর' : 'Registered Mobile Number'} *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="patient-forgot-mobile"
                        type="tel"
                        inputMode="tel"
                        value={forgotMobile}
                        onChange={(e) => setForgotMobile(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
                  >
                    {loading ? t.loading : language === 'bn' ? 'ওটিপি পাঠান' : 'Send OTP'}
                  </button>
                </form>
              )}

              {forgotStep === 'verify' && (
                <form onSubmit={handleForgotVerifyOtp} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="patient-forgot-otp" className="block text-xs font-bold text-slate-700 mb-1.5">
                      {language === 'bn' ? 'এসএমএস ওটিপি কোড (৬ সংখ্যা)' : '6-Digit SMS OTP Code'} *
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="patient-forgot-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={forgotOtp}
                        onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono tracking-widest text-center font-bold focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
                  >
                    {loading ? t.loading : language === 'bn' ? 'ওটিপি যাচাই করুন' : 'Verify OTP'}
                  </button>
                </form>
              )}

              {forgotStep === 'reset' && (
                <form onSubmit={handleForgotResetPassword} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="patient-reset-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                      {language === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'} *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="patient-reset-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      <span className={resetRules.minLength ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                        {resetRules.minLength ? '✓' : '•'} {language === 'bn' ? '৮+ অক্ষর' : '8+ characters'}
                      </span>
                      <span className={resetRules.hasLetter ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                        {resetRules.hasLetter ? '✓' : '•'} {language === 'bn' ? '১+ অক্ষর' : '1+ letter'}
                      </span>
                      <span className={resetRules.hasNumber ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                        {resetRules.hasNumber ? '✓' : '•'} {language === 'bn' ? '১+ সংখ্যা' : '1+ number'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="patient-reset-confirm" className="block text-xs font-bold text-slate-700 mb-1.5">
                      {language === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'} *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="patient-reset-confirm"
                        type={showConfirmNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                        aria-label={showConfirmNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
                  >
                    {loading ? t.loading : language === 'bn' ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}
                  </button>
                </form>
              )}

              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-teal-700 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'লগইন পেজে ফিরে যান' : 'Back to Login'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
