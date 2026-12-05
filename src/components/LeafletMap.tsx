import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Doctor, Facility } from '../types/index.ts';
import { useApp } from '../context/AppContext.tsx';
import { 
  groupChambersByLocation, 
  getDirectionsUrl, 
  getAddressSearchUrl, 
  formatDistanceWithLabel,
  type ValidatedLocationGroup 
} from '../utils/geoUtils.ts';
import { 
  MapPin, Navigation, Phone, CheckCircle, ExternalLink, 
  AlertTriangle, Stethoscope, RefreshCw, X, Info, LocateFixed,
  Crosshair, Compass
} from 'lucide-react';
import { DoctorAvatar } from './DoctorAvatar.tsx';

interface LeafletMapProps {
  doctors: Doctor[];
  facilities?: Facility[];
  selectedDoctor?: Doctor | null;
  onDoctorSelect?: (doc: Doctor) => void;
  onRequestAppointment?: (doc: Doctor, chamberId?: string) => void;
  height?: string;
  editable?: boolean;
  initialCenter?: [number, number];
  initialZoom?: number;
  onCoordinatesChange?: (coords: { lat: number; lng: number }) => void;
  activeFilters?: {
    division?: string;
    district?: string;
    facility?: string;
  };
}

// Custom clean SVG Marker Icons that never break in production builds
function createFacilityIcon(count: number, isSelected = false) {
  const bgColor = isSelected ? '#0f766e' : '#0d9488';
  const ringColor = isSelected ? '#14b8a6' : '#ffffff';
  const size = count > 1 ? 40 : 34;

  const badgeHtml = count > 1 ? `
    <span style="position: absolute; top: -5px; right: -7px; background: #e11d48; color: white; border-radius: 9999px; padding: 1px 6px; font-size: 10px; font-weight: 800; border: 2px solid white; box-shadow: 0 2px 5px rgba(0,0,0,0.25);">
      ${count}
    </span>
  ` : '';

  return L.divIcon({
    className: 'custom-facility-pin',
    html: `
      <div style="position: relative; width: ${size}px; height: ${size}px; background-color: ${bgColor}; color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(13,148,136,0.35); border: 3px solid ${ringColor}; transition: transform 0.15s ease-in-out;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
        </svg>
        ${badgeHtml}
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2]
  });
}

// User starting point icons (GPS vs Manual)
const userGpsIcon = L.divIcon({
  className: 'custom-user-gps-pin',
  html: `
    <div style="position: relative; width: 30px; height: 30px; background: #2563eb; border: 3px solid #ffffff; border-radius: 50%; box-shadow: 0 0 0 5px rgba(37,99,235,0.35), 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;">
      <div style="width: 8px; height: 8px; background: #ffffff; border-radius: 50%;"></div>
    </div>
  `,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  popupAnchor: [0, -15]
});

const userManualIcon = L.divIcon({
  className: 'custom-user-manual-pin',
  html: `
    <div style="position: relative; width: 34px; height: 34px; background: #7c3aed; color: white; border: 3px solid #ffffff; border-radius: 50%; box-shadow: 0 4px 14px rgba(124,58,237,0.45); display: flex; align-items: center; justify-content: center; cursor: move;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="4"/>
        <line x1="12" y1="2" x2="12" y2="6"/>
        <line x1="12" y1="18" x2="12" y2="22"/>
        <line x1="2" y1="12" x2="6" y2="12"/>
        <line x1="18" y1="12" x2="22" y2="12"/>
      </svg>
    </div>
  `,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  popupAnchor: [0, -17]
});

const editablePinIcon = L.divIcon({
  className: 'custom-admin-pin',
  html: `
    <div style="background-color: #dc2626; color: white; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(220,38,38,0.4); border: 3px solid white; cursor: move;">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2a8 8 0 0 0-8 8c0 5.4 7 11.5 7.3 11.8a1 1 0 0 0 1.4 0c.3-.3 7.3-6.4 7.3-11.8a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 36],
  popupAnchor: [0, -36]
});

export const LeafletMap: React.FC<LeafletMapProps> = ({
  doctors,
  facilities = [],
  selectedDoctor,
  onDoctorSelect,
  onRequestAppointment,
  height = '500px',
  editable = false,
  initialCenter = [23.7771, 90.3994], // Dhaka city center overview
  initialZoom = 12,
  onCoordinatesChange,
  activeFilters
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLocationLayerRef = useRef<L.LayerGroup | null>(null);
  const editableMarkerRef = useRef<L.Marker | null>(null);

  const { language, t, geo, requestNearMe, setManualLocation, clearNearMe } = useApp();
  const [selectedGroup, setSelectedGroup] = useState<ValidatedLocationGroup | null>(null);
  const [tileError, setTileError] = useState(false);
  const [isPickingLocation, setIsPickingLocation] = useState(false);

  // Group chambers by coordinates, respecting active division/district/facility filters
  // DOES NOT hide any chamber beyond any radius!
  const { groups: locationGroups, totalMappedChambers, totalMappedDoctors, unmappedDoctorsCount } = useMemo(() => {
    return groupChambersByLocation(
      doctors,
      facilities,
      activeFilters,
      geo.status === 'success' && geo.lat !== null && geo.lng !== null
        ? { lat: geo.lat, lng: geo.lng }
        : undefined
    );
  }, [doctors, facilities, activeFilters, geo.status, geo.lat, geo.lng]);

  const editableRef = useRef(editable);
  editableRef.current = editable;
  const isPickingLocationRef = useRef(isPickingLocation);
  isPickingLocationRef.current = isPickingLocation;
  const setManualLocationRef = useRef(setManualLocation);
  setManualLocationRef.current = setManualLocation;
  const onCoordinatesChangeRef = useRef(onCoordinatesChange);
  onCoordinatesChangeRef.current = onCoordinatesChange;

  // Clean initialization of Map avoiding React StrictMode duplicates
  // Map instance remains stable across normal state changes and cleans up on unmount
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    // Prevent "Map container is already initialized" in React 18/19 StrictMode
    if ((container as any)._leaflet_id && !mapInstanceRef.current) {
      delete (container as any)._leaflet_id;
    }

    if (!mapInstanceRef.current) {
      try {
        const map = L.map(container, {
          center: initialCenter,
          zoom: initialZoom,
          zoomControl: true,
          scrollWheelZoom: true,
          attributionControl: true
        });

        // Configurable Tile Server with OpenStreetMap default
        const tileUrl = (import.meta as any).env?.VITE_OSM_TILE_SERVER_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

        const tileLayer = L.tileLayer(tileUrl, {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
          maxZoom: 19
        });

        tileLayer.on('tileerror', () => {
          setTileError(true);
        });

        tileLayer.addTo(map);

        markersLayerRef.current = L.layerGroup().addTo(map);
        userLocationLayerRef.current = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;

        // Map Click: Admin editable mode OR manual location selection using current refs
        map.on('click', (e: L.LeafletMouseEvent) => {
          const { lat, lng } = e.latlng;

          if (editableRef.current) {
            if (editableMarkerRef.current) {
              editableMarkerRef.current.setLatLng([lat, lng]);
            } else {
              const m = L.marker([lat, lng], { icon: editablePinIcon, draggable: true }).addTo(map);
              m.on('dragend', () => {
                const pos = m.getLatLng();
                onCoordinatesChangeRef.current?.({ lat: pos.lat, lng: pos.lng });
              });
              editableMarkerRef.current = m;
            }
            onCoordinatesChangeRef.current?.({ lat, lng });
            return;
          }

          // If user activated manual starting point picking
          if (isPickingLocationRef.current) {
            setManualLocationRef.current(lat, lng);
            setIsPickingLocation(false);
          }
        });
      } catch (err) {
        console.error('Leaflet map initialization error:', err);
      }
    }

    // Auto-resize on container dimension changes
    const resizeObserver = new ResizeObserver(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      if (container) {
        delete (container as any)._leaflet_id;
      }
    };
  }, []);

  // Invalidate map size whenever height or view changes
  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 100);
    }
  }, [height]);

  // Render chamber markers and fit bounds
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    if (editable) {
      if (editableMarkerRef.current) {
        editableMarkerRef.current.remove();
      }
      const m = L.marker(initialCenter, { icon: editablePinIcon, draggable: true })
        .addTo(map)
        .bindPopup(
          `<div class="p-2 text-xs font-semibold"><strong>${language === 'bn' ? 'ড্র্যাগ করে সঠিক অবস্থান নির্বাচন করুন' : 'Drag to adjust exact pin'}</strong></div>`
        );
      
      m.on('dragend', () => {
        const pos = m.getLatLng();
        onCoordinatesChange?.({ lat: pos.lat, lng: pos.lng });
      });

      editableMarkerRef.current = m;
      map.setView(initialCenter, initialZoom);
      return;
    }

    const bounds = L.latLngBounds([]);

    // Plot all grouped clinic / chamber pins across Dhaka / BD
    locationGroups.forEach(group => {
      const isSelected = selectedGroup?.key === group.key;
      const marker = L.marker([group.latitude, group.longitude], {
        icon: createFacilityIcon(group.doctors.length, isSelected)
      }).addTo(markersLayer);

      marker.on('click', () => {
        setSelectedGroup(group);
      });

      bounds.extend([group.latitude, group.longitude]);
    });

    // Also include user location in bounds if present
    if (geo.status === 'success' && geo.lat !== null && geo.lng !== null) {
      bounds.extend([geo.lat, geo.lng]);
    }

    // Viewport adjustment
    if (locationGroups.length > 1) {
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
    } else if (locationGroups.length === 1) {
      map.setView([locationGroups[0].latitude, locationGroups[0].longitude], 14);
    } else if (geo.status === 'success' && geo.lat !== null && geo.lng !== null) {
      map.setView([geo.lat, geo.lng], 13);
    } else {
      // Default to Dhaka city center
      map.setView(initialCenter, initialZoom);
    }
  }, [locationGroups, editable, language, selectedGroup?.key]);

  // Render User Starting Point Marker (GPS or Manual) - NO radius circle
  useEffect(() => {
    const userLayer = userLocationLayerRef.current;
    if (!userLayer) return;

    userLayer.clearLayers();

    if (geo.status === 'success' && geo.lat !== null && geo.lng !== null) {
      const isManual = geo.source === 'manual';
      const labelText = isManual 
        ? (language === 'bn' ? 'আপনার নির্বাচিত শুরুর স্থান (ম্যানুয়াল)' : 'Your Selected Starting Point (Manual)')
        : (language === 'bn' ? 'আপনার বর্তমান অবস্থান (GPS)' : 'Your Current Location (GPS)');

      const marker = L.marker([geo.lat, geo.lng], {
        icon: isManual ? userManualIcon : userGpsIcon,
        draggable: isManual,
        zIndexOffset: 1000
      }).addTo(userLayer);

      marker.bindPopup(`
        <div class="p-2 font-sans text-xs">
          <div class="font-bold ${isManual ? 'text-purple-700' : 'text-blue-700'} mb-0.5">
            ${labelText}
          </div>
          <div class="text-[11px] text-slate-500">
            ${isManual 
              ? (language === 'bn' ? 'ড্র্যাগ করে স্থান পরিবর্তন করতে পারেন' : 'Drag marker to update location')
              : (language === 'bn' ? 'জিপিএস দ্বারা সনাক্তকৃত' : 'Detected via GPS')}
          </div>
        </div>
      `);

      if (isManual) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          setManualLocation(pos.lat, pos.lng);
        });
      }
    }
  }, [geo.status, geo.lat, geo.lng, geo.source, language, setManualLocation]);

  // Focus on selected doctor
  useEffect(() => {
    if (!selectedDoctor || !mapInstanceRef.current) return;
    
    const matchedGroup = locationGroups.find(g => 
      g.doctors.some(d => d.doctor.id === selectedDoctor.id)
    );

    if (matchedGroup) {
      mapInstanceRef.current.setView([matchedGroup.latitude, matchedGroup.longitude], 15, { animate: true });
      setSelectedGroup(matchedGroup);
    }
  }, [selectedDoctor, locationGroups]);

  return (
    <div className={`relative w-full rounded-2xl overflow-hidden border border-slate-200/90 shadow-xs bg-slate-100 ${
      isPickingLocation ? 'cursor-crosshair' : ''
    }`}>
      {/* Map Tile Error Non-Blocking Warning */}
      {tileError && (
        <div className="absolute top-12 left-3 right-3 sm:right-auto sm:max-w-md z-[400] bg-amber-50/95 backdrop-blur border border-amber-200 text-amber-900 text-xs p-3 rounded-xl shadow-md flex items-start gap-2 animate-in fade-in duration-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-bold block">
              {language === 'bn' ? 'ম্যাপ টাইলস লোড হতে বিলম্ব হচ্ছে' : 'Map tiles temporarily slow or unavailable'}
            </span>
            <span className="text-[11px] text-amber-800 leading-snug block mt-0.5">
              {language === 'bn'
                ? 'ইন্টারনেট বা টাইল সার্ভার সমস্যার কারণে ম্যাপে বিলম্ব হতে পারে। নিচের তালিকা থেকে সকল ডাক্তার দেখা যাচ্ছে।'
                : 'Tile server is busy or rate-limited. You can still browse and select all doctors from the list view below.'}
            </span>
          </div>
          <button 
            onClick={() => setTileError(false)}
            className="text-amber-700 hover:text-amber-950 p-1 text-xs"
          >
            ✕
          </button>
        </div>
      )}

      {/* Manual Location Picking Prompt Banner */}
      {isPickingLocation && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[400] bg-teal-800 text-white px-4 py-2.5 rounded-xl shadow-lg border border-teal-600 text-xs font-bold flex items-center gap-2 animate-pulse">
          <Crosshair className="w-4 h-4 text-teal-300" />
          <span>
            {language === 'bn' 
              ? 'ম্যাপের যেকোনো স্থানে ক্লিক করে আপনার শুরুর অবস্থান নির্ধারণ করুন' 
              : 'Click anywhere on the map to set your starting position'}
          </span>
          <button
            onClick={() => setIsPickingLocation(false)}
            className="ml-2 text-teal-200 hover:text-white p-0.5"
            aria-label="Cancel"
          >
            ✕
          </button>
        </div>
      )}

      {/* Geolocation Notice / Error Banner (Non-obstructive) */}
      {!isPickingLocation && geo.errorMessage && geo.status !== 'success' && (
        <div className="absolute top-14 left-3 right-3 sm:left-auto sm:right-3 sm:max-w-md z-[400] bg-white/95 backdrop-blur-md border border-slate-300 text-slate-800 text-xs p-3 rounded-2xl shadow-lg flex items-start gap-2.5 animate-in fade-in duration-150">
          <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] leading-relaxed text-slate-700">
              {geo.errorMessage}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={requestNearMe}
                className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-lg text-[11px] font-bold transition flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3 text-teal-600" />
                <span>{language === 'bn' ? 'পুনরায় চেষ্টা করুন' : 'Retry GPS'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPickingLocation(true)}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-bold transition flex items-center gap-1"
              >
                <Crosshair className="w-3 h-3" />
                <span>{language === 'bn' ? 'ম্যাপে নির্বাচন করুন' : 'Pick on Map'}</span>
              </button>
            </div>
          </div>
          <button
            onClick={() => clearNearMe()}
            className="text-slate-400 hover:text-slate-700 p-0.5 text-xs font-bold"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {/* Primary Leaflet DOM Mount */}
      <div 
        ref={mapContainerRef} 
        style={{ height, minHeight: '380px' }} 
        className="w-full z-0 focus:outline-none" 
      />

      {/* Floating Header Badges & Starting Point Controls */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {/* Chamber count badge */}
          <div className="bg-white/95 backdrop-blur px-3 py-1.5 rounded-xl shadow-sm border border-slate-200/90 text-xs font-bold text-slate-800 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
            <span>
              {totalMappedChambers} {language === 'bn' ? 'টি চেম্বার (ঢাকা ও অন্যান্য)' : 'Mapped Chambers'}
              <span className="font-normal text-slate-500 ml-1">
                ({totalMappedDoctors} {language === 'bn' ? 'ডাক্তার' : 'doctors'})
              </span>
            </span>
          </div>

          {unmappedDoctorsCount > 0 && (
            <div className="bg-slate-900/85 backdrop-blur text-white px-2.5 py-1.5 rounded-xl shadow-xs text-[11px] font-medium flex items-center gap-1.5" title={
              language === 'bn' 
                ? `${unmappedDoctorsCount} জন ডাক্তারের চেম্বারের স্থানাঙ্ক নেই, তবে তারা তালিকায় পুরোপুরি দৃশ্যমান`
                : `${unmappedDoctorsCount} matching doctors have no chamber map pin but are listed below`
            }>
              <Info className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>
                +{unmappedDoctorsCount} {language === 'bn' ? 'তালিকায় দৃশ্যমান' : 'in directory'}
              </span>
            </div>
          )}
        </div>

        {/* User Location Action Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {geo.status === 'success' && geo.lat !== null && geo.lng !== null ? (
            <div className="flex items-center gap-1.5 bg-white/95 backdrop-blur border border-blue-200 px-2.5 py-1 rounded-xl text-xs shadow-sm font-semibold text-blue-900">
              <span className={`w-2 h-2 rounded-full ${geo.source === 'gps' ? 'bg-blue-600 animate-ping' : 'bg-purple-600'}`}></span>
              <span className="truncate max-w-[130px] sm:max-w-none">
                {geo.source === 'gps' 
                  ? (language === 'bn' ? 'আমার অবস্থান (GPS)' : 'My Location (GPS)')
                  : (language === 'bn' ? 'শুরুর স্থান (ম্যানুয়াল)' : 'Start Point (Manual)')}
              </span>
              <button
                onClick={clearNearMe}
                className="text-slate-400 hover:text-slate-700 ml-1 font-bold text-xs"
                title={t.clearStartingPoint}
              >
                ✕
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 bg-white/95 backdrop-blur p-1 rounded-xl border border-slate-200 shadow-sm">
              {/* GPS My Location Button */}
              <button
                type="button"
                onClick={requestNearMe}
                disabled={geo.status === 'loading'}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-teal-50 hover:bg-teal-100 disabled:opacity-60 text-teal-800 rounded-lg text-xs font-bold transition"
                title={t.myLocationButton}
              >
                {geo.status === 'loading' ? (
                  <RefreshCw className="w-3.5 h-3.5 text-teal-600 animate-spin" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-teal-600" />
                )}
                <span>
                  {geo.status === 'loading'
                    ? (language === 'bn' ? 'খোঁজা হচ্ছে...' : 'Locating...')
                    : (language === 'bn' ? 'আমার অবস্থান' : 'My location')}
                </span>
              </button>

              {/* Manual Map Starting Point Picker */}
              <button
                type="button"
                onClick={() => setIsPickingLocation(prev => !prev)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  isPickingLocation 
                    ? 'bg-purple-600 text-white shadow-2xs' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
                title={t.setStartingPoint}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {language === 'bn' ? 'শুরুর স্থান' : 'Pick start'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Selected Location Overlay Panel */}
      {selectedGroup && (
        <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-[380px] max-h-[80%] overflow-y-auto z-[400] bg-white/98 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 p-4 transition-all animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-teal-700 font-semibold mb-1">
                {selectedGroup.locationVerified ? (
                  <>
                    <CheckCircle className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>{language === 'bn' ? 'যাচাইকৃত চেম্বার লোকেশন' : 'Verified Chamber Location'}</span>
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{language === 'bn' ? 'চেম্বার লোকেশন' : 'Chamber Location'}</span>
                  </>
                )}
              </div>

              <h4 className="font-extrabold text-slate-900 text-sm leading-snug">
                {language === 'bn' ? selectedGroup.facilityNameBn : selectedGroup.facilityNameEn}
              </h4>

              <p className="text-xs text-slate-500 mt-1 flex items-start gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  {language === 'bn' ? selectedGroup.addressBn : selectedGroup.addressEn}
                </span>
              </p>

              {/* Distance Display or Prompt */}
              {selectedGroup.distanceKm !== undefined ? (
                <div className="mt-2 text-xs text-teal-800 font-semibold bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200/60 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>
                    {formatDistanceWithLabel(selectedGroup.distanceKm, language)}
                  </span>
                </div>
              ) : (
                <div className="mt-2 text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    {language === 'bn' ? 'দূরত্ব দেখতে আপনার অবস্থান দিন' : 'Set your location to view distance'}
                  </span>
                  <button
                    onClick={requestNearMe}
                    className="text-xs text-teal-700 hover:text-teal-900 font-bold underline shrink-0"
                  >
                    {language === 'bn' ? 'আমার অবস্থান' : 'My location'}
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setSelectedGroup(null)}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Action Buttons: Directions ("পথ দেখুন") & Phone */}
          <div className="my-3 flex items-center gap-2">
            <a
              href={getDirectionsUrl(
                selectedGroup.latitude, 
                selectedGroup.longitude, 
                geo.status === 'success' && geo.lat !== null && geo.lng !== null 
                  ? { lat: geo.lat, lng: geo.lng } 
                  : null
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold py-2.5 px-3 rounded-xl transition shadow-xs"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'পথ দেখুন' : 'Get directions'}</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>

            {selectedGroup.phone && (
              <a
                href={`tel:${selectedGroup.phone}`}
                className="flex items-center justify-center p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs transition"
                title="Call Chamber"
              >
                <Phone className="w-4 h-4" />
              </a>
            )}
          </div>

          {/* Doctor List practicing at this pin */}
          <div>
            <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>{language === 'bn' ? 'এখানে কর্মরত ডাক্তারগণ' : 'Practicing Specialists'}</span>
              <span className="bg-teal-50 text-teal-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                {selectedGroup.doctors.length} {language === 'bn' ? 'জন' : 'doctors'}
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {selectedGroup.doctors.map(({ doctor, chamber }) => (
                <div
                  key={`${doctor.id}-${chamber.id}`}
                  className="p-2.5 rounded-xl border border-slate-200/70 hover:border-teal-300 bg-slate-50/70 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <DoctorAvatar
                        gender={doctor.gender}
                        doctorName={language === 'bn' ? doctor.nameBn : doctor.nameEn}
                        size="xs"
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 leading-snug truncate">
                          {language === 'bn' ? doctor.nameBn : doctor.nameEn}
                        </div>
                        <div className="text-[11px] text-teal-700 font-medium flex items-center gap-1 mt-0.5">
                          <Stethoscope className="w-3 h-3 text-teal-600 shrink-0" />
                          <span className="truncate">{doctor.department}</span>
                        </div>
                      </div>
                    </div>

                    {chamber.consultationFee && (
                      <div className="text-right shrink-0">
                        <span className="text-[11px] font-extrabold text-slate-900">
                          ৳{chamber.consultationFee}
                        </span>
                        <div className="text-[9px] text-slate-500">
                          {language === 'bn' ? 'ভিজিট ফি' : 'Fee'}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-slate-200/60">
                    <button
                      onClick={() => onDoctorSelect?.(doctor)}
                      className="text-[11px] text-teal-700 hover:text-teal-900 font-bold"
                    >
                      {t.viewProfile} →
                    </button>
                    <button
                      onClick={() => onRequestAppointment?.(doctor, chamber.id)}
                      className="text-[11px] bg-teal-600 hover:bg-teal-700 text-white font-bold px-2.5 py-1 rounded-lg transition shadow-2xs"
                    >
                      {t.requestAppointment}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
