import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { Role } from '../types/index.ts';
import {
  Stethoscope,
  User,
  Building2,
  Shield,
  ChevronDown,
  Menu,
  X,
  Home,
  Activity,
  Info,
  LogOut,
  LogIn,
  UserPlus,
  LayoutDashboard
} from 'lucide-react';

interface NavbarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onOpenLogin?: (mode?: 'login' | 'register') => void;
  onAfterLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  onOpenLogin,
  onAfterLogout
}) => {
  const { language, setLanguage, t, user, loginAs, logout } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close account dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setAccountDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems = [
    { id: 'home', label: t.home, icon: Home },
    { id: 'doctors', label: t.doctors, icon: Stethoscope },
    { id: 'facilities', label: t.hospitals, icon: Building2 },
    { id: 'symptom-guide', label: t.symptomGuide, icon: Activity },
    { id: 'about', label: t.about, icon: Info }
  ];

  const handleStaffPortalLogin = async (role: 'doctor' | 'admin') => {
    setAccountDropdownOpen(false);
    setMobileMenuOpen(false);
    const result = await loginAs(role);
    if (result.ok) {
      if (role === 'doctor') onNavigate('doctor-dashboard');
      else if (role === 'admin') onNavigate('admin-dashboard');
    }
  };

  const handleOpenOwnDashboard = () => {
    setAccountDropdownOpen(false);
    setMobileMenuOpen(false);
    if (!user) return;
    if (user.role === 'patient') onNavigate('patient-dashboard');
    else if (user.role === 'doctor') onNavigate('doctor-dashboard');
    else if (user.role === 'admin') onNavigate('admin-dashboard');
  };

  const handleLogoutClick = async () => {
    setAccountDropdownOpen(false);
    setMobileMenuOpen(false);
    await logout();
    onAfterLogout?.();
  };

  const roleLabel = (role?: Role) => {
    if (!role) return language === 'bn' ? 'লগইন' : 'Login';
    if (language === 'bn') {
      if (role === 'admin') return 'অ্যাডমিন';
      if (role === 'doctor') return 'ডাক্তার';
      return 'রোগী';
    }
    return role.charAt(0).toUpperCase() + role.slice(1);
  };

  const ownDashboardLabel =
    user?.role === 'doctor'
      ? t.doctorPortal
      : user?.role === 'admin'
      ? t.adminPortal
      : t.patientPortal;

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200/80 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate('home');
            }}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-sm group-hover:bg-teal-700 transition shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 text-lg sm:text-xl tracking-tight leading-none block">
                Find Doctor <span className="text-teal-600 font-bn">ডাক্তার</span>
              </span>
              <span className="text-[10px] text-slate-500 font-medium tracking-wide block mt-0.5">
                Bangladesh Healthcare Directory
              </span>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-1">
            {navItems.map((item) => {
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`px-3 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    isActive
                      ? 'text-teal-700 bg-teal-50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Language Toggle, Account Menu, Mobile Toggle */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Bilingual Switcher */}
            <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition font-bn cursor-pointer ${
                  language === 'bn'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="বাংলা ভাষায় দেখুন"
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                  language === 'en'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="View in English"
              >
                EN
              </button>
            </div>

            {/* Account & Auth Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setAccountDropdownOpen((prev) => !prev)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold shadow-xs transition cursor-pointer ${
                  user
                    ? 'border-teal-200 bg-teal-50/70 hover:bg-teal-50 text-teal-900'
                    : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                }`}
                aria-expanded={accountDropdownOpen}
                aria-haspopup="menu"
              >
                {user?.role === 'admin' ? (
                  <Shield className="w-4 h-4 text-purple-600" />
                ) : user?.role === 'doctor' ? (
                  <Stethoscope className="w-4 h-4 text-teal-600" />
                ) : (
                  <User className="w-4 h-4 text-teal-600" />
                )}
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user ? user.name : language === 'bn' ? 'লগইন' : 'Login'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {accountDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                  {user ? (
                    <>
                      {/* Authenticated User Header */}
                      <div className="px-3.5 py-2.5 border-b border-slate-100">
                        <p className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                          {language === 'bn' ? 'সক্রিয় অ্যাকাউন্ট' : 'Signed In As'}
                        </p>
                        <p className="text-xs font-bold text-slate-900 truncate mt-0.5">
                          {user.name}
                        </p>
                        {user.phone && (
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {user.phone}
                          </p>
                        )}
                        <span className="inline-block mt-1.5 text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200/70 px-2 py-0.5 rounded-full">
                          {roleLabel(user.role)}
                        </span>
                      </div>

                      {/* Own Role Dashboard Link ONLY (strict role separation) */}
                      <div className="py-1">
                        <button
                          type="button"
                          onClick={handleOpenOwnDashboard}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-teal-50 hover:text-teal-700 flex items-center gap-2 transition cursor-pointer"
                        >
                          <LayoutDashboard className="w-4 h-4 text-teal-600" />
                          <span>{ownDashboardLabel}</span>
                        </button>
                      </div>

                      {/* Logout */}
                      <div className="pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={handleLogoutClick}
                          className="w-full text-left px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 font-semibold flex items-center gap-2 transition cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>{t.logout}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Guest Patient Auth Actions */}
                      <div className="px-3.5 py-2 border-b border-slate-100">
                        <p className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                          {language === 'bn' ? 'রোগী অ্যাকাউন্ট' : 'Patient Account'}
                        </p>
                      </div>
                      <div className="py-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountDropdownOpen(false);
                            onOpenLogin?.('login');
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs flex items-center gap-2.5 hover:bg-teal-50 text-teal-700 font-bold transition cursor-pointer"
                        >
                          <LogIn className="w-4 h-4 text-teal-600 shrink-0" />
                          <span>
                            {language === 'bn' ? 'রোগী লগইন (মোবাইল নম্বর)' : 'Patient Login (Mobile)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAccountDropdownOpen(false);
                            onOpenLogin?.('register');
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 font-semibold transition cursor-pointer"
                        >
                          <UserPlus className="w-4 h-4 text-slate-500 shrink-0" />
                          <span>
                            {language === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create New Account'}
                          </span>
                        </button>
                      </div>

                      {/* Separate Doctor & Admin Portal Access */}
                      <div className="pt-1.5 mt-1 border-t border-slate-100">
                        <p className="px-3.5 py-1 text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                          {language === 'bn' ? 'ডাক্তার ও অ্যাডমিন পোর্টাল' : 'Doctor & Admin Portals'}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleStaffPortalLogin('doctor')}
                          className="w-full text-left px-3.5 py-2 text-xs flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 transition cursor-pointer"
                        >
                          <Stethoscope className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>{t.doctorPortal}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStaffPortalLogin('admin')}
                          className="w-full text-left px-3.5 py-2 text-xs flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 transition cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span>{t.adminPortal}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden py-3 border-t border-slate-200/80 space-y-1">
            {navItems.map((item) => {
              const IconComponent = item.icon;
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2.5 transition cursor-pointer ${
                    isActive
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <IconComponent className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
};
