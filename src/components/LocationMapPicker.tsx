import React, { useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { SYRIAN_CITIES } from '../data/seedData';
import type { MerchantMapLocation } from '../types';
import {
  SYRIAN_CITY_COORDINATES,
  resolveMerchantMapLocation,
} from '../utils/marketplaceLogic';

interface LocationMapPickerProps {
  city: string;
  districts?: string[];
  location?: MerchantMapLocation;
  onChange?: (location: MerchantMapLocation) => void;
  readOnly?: boolean;
  heightClassName?: string;
  testId?: string;
  label?: string;
  shopLabel?: string;
}

const LAT_SPAN = 0.056;
const LNG_SPAN = 0.072;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

// Deterministic district offsets relative to city center so district pins stay stable
function computeDistrictAnchors(city: string, selectedDistricts: string[] = []) {
  const list = SYRIAN_CITIES[city] ?? [];
  const base = SYRIAN_CITY_COORDINATES[city] ?? SYRIAN_CITY_COORDINATES['دمشق'];
  const presetOffsets: Array<{ dx: number; dy: number }> = [
    { dx: -0.22, dy: -0.18 },
    { dx: 0.24, dy: -0.15 },
    { dx: -0.18, dy: 0.21 },
    { dx: 0.22, dy: 0.19 },
    { dx: 0.02, dy: -0.28 },
    { dx: -0.32, dy: 0.03 },
    { dx: 0.31, dy: 0.04 },
    { dx: 0.04, dy: 0.29 },
  ];
  return list.slice(0, 8).map((name, idx) => {
    const offset = presetOffsets[idx % presetOffsets.length];
    return {
      name,
      isCovered: selectedDistricts.includes(name),
      lat: Number((base.lat - offset.dy * LAT_SPAN).toFixed(4)),
      lng: Number((base.lng + offset.dx * LNG_SPAN).toFixed(4)),
      pxX: 50 + offset.dx * 100,
      pxY: 50 + offset.dy * 100,
    };
  });
}

export const LocationMapPicker: React.FC<LocationMapPickerProps> = ({
  city,
  districts = [],
  location,
  onChange,
  readOnly = false,
  heightClassName = 'h-56',
  testId = 'location-map-picker',
  label = 'تحديد موقع المحل / الورشة على الخريطة (معاينة تفاعلية)',
  shopLabel,
}) => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [gpsStatus, setGpsStatus] = useState<string>('');

  const cityCenter = SYRIAN_CITY_COORDINATES[city] ?? SYRIAN_CITY_COORDINATES['دمشق'];
  const currentLocation = useMemo(
    () => location ?? resolveMerchantMapLocation({ city, district: districts[0] }),
    [location, city, districts]
  );

  const halfLat = (LAT_SPAN / 2) / zoom;
  const halfLng = (LNG_SPAN / 2) / zoom;

  const pinPercentX = clamp(
    50 + ((currentLocation.lng - cityCenter.lng) / (halfLng * 2)) * 100,
    6,
    94
  );
  const pinPercentY = clamp(
    50 - ((currentLocation.lat - cityCenter.lat) / (halfLat * 2)) * 100,
    8,
    92
  );

  const districtAnchors = useMemo(
    () => computeDistrictAnchors(city, districts),
    [city, districts]
  );

  const updateLocationAtClientPoint = (clientX: number, clientY: number) => {
    if (readOnly || !onChange || !mapRef.current) return;
    const rect = mapRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = clamp((clientX - rect.left) / rect.width, 0.04, 0.96);
    const normY = clamp((clientY - rect.top) / rect.height, 0.06, 0.94);

    const nextLng = Number((cityCenter.lng + (normX - 0.5) * (halfLng * 2)).toFixed(4));
    const nextLat = Number((cityCenter.lat + (0.5 - normY) * (halfLat * 2)).toFixed(4));

    setGpsStatus('');
    onChange({
      lat: nextLat,
      lng: nextLng,
      addressNote: currentLocation.addressNote,
    });
  };

  const handleSelectAnchor = (anchor: { name: string; lat: number; lng: number }) => {
    if (readOnly || !onChange) return;
    setGpsStatus(`تم ضبط الدبوس في ${city} - ${anchor.name}`);
    onChange({
      lat: anchor.lat,
      lng: anchor.lng,
      addressNote: currentLocation.addressNote || `${city} - ${anchor.name}`,
    });
  };

  const handleRecenterCity = () => {
    if (readOnly || !onChange) return;
    setGpsStatus(`تم التمركز على مركز محافظة ${city}`);
    onChange({
      lat: cityCenter.lat,
      lng: cityCenter.lng,
      addressNote: currentLocation.addressNote || `${city} - المركز`,
    });
  };

  const handleSimulateOrUseGps = () => {
    if (readOnly || !onChange) return;
    const targetAnchor = districtAnchors.find((d) => d.isCovered) ?? districtAnchors[0];
    const applyFallbackSimulatedGps = () => {
      const targetLat = targetAnchor
        ? Number((targetAnchor.lat + 0.0014).toFixed(4))
        : Number((cityCenter.lat + 0.0018).toFixed(4));
      const targetLng = targetAnchor
        ? Number((targetAnchor.lng - 0.0012).toFixed(4))
        : Number((cityCenter.lng - 0.0015).toFixed(4));
      setGpsStatus(
        targetAnchor
          ? `تم التقاط الموقع التقريبي قرب ${targetAnchor.name} (محاكاة GPS)`
          : `تم تحديد الموقع التقديري في ${city} (محاكاة GPS)`
      );
      onChange({
        lat: targetLat,
        lng: targetLng,
        addressNote:
          currentLocation.addressNote ||
          (targetAnchor ? `${city} - ${targetAnchor.name}` : city),
      });
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(4));
          const lng = Number(pos.coords.longitude.toFixed(4));
          setGpsStatus('تم تحديد موقعك عبر المتصفح');
          onChange({
            lat,
            lng,
            addressNote: currentLocation.addressNote || `${city} - موقع GPS حالي`,
          });
        },
        () => {
          applyFallbackSimulatedGps();
        },
        { timeout: 1800 }
      );
      return;
    }

    applyFallbackSimulatedGps();
  };

  return (
    <div
      data-testid={testId}
      className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <MapPin className="h-3.5 w-3.5 text-emerald-700" />
            <span>{label}</span>
          </span>
          <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
            وضع المعاينة التفاعلي (محاكاة مؤقتة)
          </span>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid={`${testId}-gps-btn`}
              onClick={handleSimulateOrUseGps}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Crosshair className="h-3 w-3" />
              <span>تحديد موقعي</span>
            </button>
            <button
              type="button"
              data-testid={`${testId}-recenter-btn`}
              onClick={handleRecenterCity}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" />
              <span>مركز {city}</span>
            </button>
          </div>
        )}
      </div>

      {/* Simulated Vector City Street Canvas */}
      <div
        ref={mapRef}
        dir="ltr"
        data-testid={`${testId}-canvas`}
        role={readOnly ? 'img' : 'application'}
        aria-label={
          readOnly
            ? `موقع ${shopLabel || 'التاجر'} في ${city}`
            : `خريطة تفاعلية لتحديد موقع المحل في ${city}`
        }
        onPointerDown={(e) => {
          if (readOnly) return;
          if ((e.target as HTMLElement).closest('button[data-map-control="true"]')) return;
          setDragging(true);
          updateLocationAtClientPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (readOnly || !dragging) return;
          updateLocationAtClientPoint(e.clientX, e.clientY);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
        className={`relative w-full select-none overflow-hidden rounded-xl border border-slate-200 bg-[#f4f7f4] ${heightClassName} ${
          readOnly ? 'cursor-default' : 'cursor-crosshair'
        }`}
      >
        {/* Crisp Vector Street Grid, Green Blocks & Arterial Roads */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 600 320"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <rect width="600" height="320" fill="#f3f6f4" />
          {/* Urban Park & District Blocks */}
          <rect x="42" y="34" width="94" height="58" rx="8" fill="#e5efe7" />
          <rect x="435" y="185" width="112" height="74" rx="10" fill="#e5efe7" />
          <rect x="172" y="122" width="118" height="76" rx="8" fill="#eaeeec" />
          <rect x="318" y="42" width="124" height="62" rx="8" fill="#eaeeec" />
          <rect x="52" y="196" width="84" height="78" rx="8" fill="#eaeeec" />

          {/* Secondary Neighborhood Grid */}
          <g stroke="#e2e8f0" strokeWidth="1.5">
            <line x1="0" y1="64" x2="600" y2="64" />
            <line x1="0" y1="128" x2="600" y2="128" />
            <line x1="0" y1="216" x2="600" y2="216" />
            <line x1="0" y1="276" x2="600" y2="276" />
            <line x1="90" y1="0" x2="90" y2="320" />
            <line x1="185" y1="0" x2="185" y2="320" />
            <line x1="305" y1="0" x2="305" y2="320" />
            <line x1="420" y1="0" x2="420" y2="320" />
            <line x1="515" y1="0" x2="515" y2="320" />
          </g>

          {/* Main Highways & Boulevards */}
          <path
            d="M -20 172 Q 170 156 300 160 T 620 132"
            fill="none"
            stroke="#ffffff"
            strokeWidth="12"
          />
          <path
            d="M -20 172 Q 170 156 300 160 T 620 132"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="2"
          />
          <path
            d="M 278 -10 Q 292 145 316 330"
            fill="none"
            stroke="#ffffff"
            strokeWidth="10"
          />
          <path
            d="M 278 -10 Q 292 145 316 330"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="2"
          />

          {/* Central City Roundabout */}
          <circle cx="298" cy="159" r="16" fill="#f8fafc" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="298" cy="159" r="7" fill="#a7f3d0" />
        </svg>

        {/* Interactive District Landmark Pins */}
        {districtAnchors.map((anchor) => {
          const anchorX = clamp(
            50 + ((anchor.lng - cityCenter.lng) / (halfLng * 2)) * 100,
            8,
            92
          );
          const anchorY = clamp(
            50 - ((anchor.lat - cityCenter.lat) / (halfLat * 2)) * 100,
            10,
            90
          );
          return (
            <button
              key={anchor.name}
              type="button"
              data-map-control="true"
              disabled={readOnly}
              onClick={(e) => {
                e.stopPropagation();
                handleSelectAnchor(anchor);
              }}
              style={{ left: `${anchorX}%`, top: `${anchorY}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-md border px-1.5 py-0.5 text-[10px] font-bold shadow-2xs transition-colors ${
                anchor.isCovered
                  ? 'border-emerald-300 bg-white/95 text-emerald-900'
                  : 'border-slate-300/80 bg-white/85 text-slate-600'
              } ${readOnly ? '' : 'hover:border-emerald-600 hover:bg-emerald-50'}`}
            >
              {anchor.name}
            </button>
          );
        })}

        {/* Active Draggable Location Pin */}
        <div
          data-testid={`${testId}-pin`}
          style={{ left: `${pinPercentX}%`, top: `${pinPercentY}%` }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
        >
          <div className="relative flex flex-col items-center">
            <div className="mb-1 whitespace-nowrap rounded-lg bg-slate-900/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
              {shopLabel || `${city} · الموقع المحدد`}
            </div>
            <div className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow-lg">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="h-2 w-2 -mt-1 rotate-45 bg-emerald-600" />
          </div>
        </div>

        {/* Zoom & Compass Controls */}
        <div className="absolute bottom-2.5 left-2.5 flex flex-col gap-1">
          <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white/95 p-1 text-slate-700 shadow-xs">
            <Compass className="h-3.5 w-3.5 text-emerald-700" />
          </div>
          {!readOnly && (
            <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white/95 shadow-xs">
              <button
                type="button"
                data-map-control="true"
                aria-label="تكبير الخريطة"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))));
                }}
                className="flex h-7 w-7 items-center justify-center text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                data-map-control="true"
                aria-label="تصغير الخريطة"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))));
                }}
                className="flex h-7 w-7 items-center justify-center border-t border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Interactive Instruction Pill */}
        {!readOnly && (
          <div
            dir="rtl"
            className="pointer-events-none absolute top-2.5 right-2.5 rounded-lg border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-slate-700 shadow-2xs"
          >
            اضغط أو اسحب على الخريطة لتثبيت موقع المحل
          </div>
        )}
      </div>

      {/* Coordinates & Optional Address Note */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
            <Navigation className="h-3 w-3 text-emerald-700" />
            <span>الإحداثيات:</span>
            <span
              dir="ltr"
              data-testid={`${testId}-coords`}
              className="font-mono-tabular font-bold text-slate-900"
            >
              {currentLocation.lat.toFixed(4)}, {currentLocation.lng.toFixed(4)}
            </span>
          </span>
          {gpsStatus && (
            <span className="text-[11px] font-semibold text-emerald-700">{gpsStatus}</span>
          )}
        </div>

        {readOnly ? (
          currentLocation.addressNote && (
            <div className="text-xs font-medium text-slate-700">
              الوصف: <strong>{currentLocation.addressNote}</strong>
            </div>
          )
        ) : (
          <div className="flex-1 sm:max-w-xs">
            <input
              type="text"
              data-testid={`${testId}-address-note`}
              aria-label="وصف العنوان الدقيق"
              value={currentLocation.addressNote ?? ''}
              onChange={(e) =>
                onChange?.({
                  lat: currentLocation.lat,
                  lng: currentLocation.lng,
                  addressNote: e.target.value,
                })
              }
              placeholder="وصف العنوان (مثال: شارع الحمرا، قرب الدوار)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
};
