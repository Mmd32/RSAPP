import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Search, X, Crosshair, Loader2, Check } from 'lucide-react';

interface MallMapPickerProps {
  initialCoords?: { lat: number; lng: number } | null;
  initialQuery?: string;
  onConfirm: (result: { lat: number; lng: number; address: string }) => void;
  onClose: () => void;
}

const TEHRAN_CENTER: [number, number] = [35.7219, 51.3347];

const PIN_ICON = L.divIcon({
  className: 'rs-mall-map-pin',
  html: `<div style="
    width: 34px;
    height: 34px;
    background: #2789B5;
    border: 3px solid #FFFFFF;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    box-shadow: 0 6px 16px rgba(23, 58, 84, 0.38);
    display: flex;
    align-items: center;
    justify-content: center;
  "><div style="width: 10px; height: 10px; border-radius: 50%; background: #FFFFFF;"></div></div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=fa`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const addr = data?.address;
    const compact = [
      addr?.city || addr?.town || addr?.county || addr?.state,
      addr?.suburb || addr?.neighbourhood || addr?.district,
      addr?.road,
    ]
      .filter(Boolean)
      .join('، ');
    return compact || data?.display_name || '';
  } catch {
    return '';
  }
}

export const MallMapPicker: React.FC<MallMapPickerProps> = ({
  initialCoords,
  initialQuery = '',
  onConfirm,
  onClose,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    initialCoords || { lat: TEHRAN_CENTER[0], lng: TEHRAN_CENTER[1] }
  );
  const [address, setAddress] = useState('');
  const [resolving, setResolving] = useState(false);

  const [query, setQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const placePin = (lat: number, lng: number, fly = false, zoom?: number) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    setCoords({ lat: roundedLat, lng: roundedLng });

    const map = mapRef.current;
    if (map) {
      if (markerRef.current) {
        markerRef.current.setLatLng([roundedLat, roundedLng]);
      } else {
        const m = L.marker([roundedLat, roundedLng], { icon: PIN_ICON, draggable: true }).addTo(map);
        m.on('dragend', () => {
          const p = m.getLatLng();
          placePin(p.lat, p.lng, false);
        });
        markerRef.current = m;
      }
      if (fly) {
        map.flyTo([roundedLat, roundedLng], zoom ?? Math.max(map.getZoom(), 15), { duration: 0.6 });
      }
    }

    setResolving(true);
    reverseGeocode(roundedLat, roundedLng)
      .then((resolved) => {
        setAddress(resolved || `${roundedLat.toFixed(5)}, ${roundedLng.toFixed(5)}`);
      })
      .finally(() => setResolving(false));
  };

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const startCenter: [number, number] = initialCoords
      ? [initialCoords.lat, initialCoords.lng]
      : TEHRAN_CENTER;
    const startZoom = initialCoords ? 16 : 12;

    const map = L.map(mapElRef.current, {
      center: startCenter,
      zoom: startZoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker(startCenter, { icon: PIN_ICON, draggable: true }).addTo(map);
    marker.on('dragend', () => {
      const p = marker.getLatLng();
      placePin(p.lat, p.lng, false);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      placePin(e.latlng.lat, e.latlng.lng, false);
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure proper size after modal renders
    window.setTimeout(() => map.invalidateSize(), 150);

    // Resolve initial pin address
    setResolving(true);
    reverseGeocode(startCenter[0], startCenter[1])
      .then((resolved) => {
        setAddress(resolved || `${startCenter[0].toFixed(5)}, ${startCenter[1].toFixed(5)}`);
      })
      .finally(() => setResolving(false));

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 6000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fa&q=${encodeURIComponent(q)}`,
        { signal: controller.signal }
      );
      window.clearTimeout(timer);
      if (!res.ok) throw new Error('search_failed');
      const items = await res.json();
      if (!Array.isArray(items) || items.length === 0) {
        setSearchError('مکانی با این نام پیدا نشد؛ می‌توانید نام شهر را هم اضافه کنید یا مستقیم روی نقشه پین بزنید.');
        return;
      }
      const first = items[0];
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        placePin(lat, lng, true, 16);
      }
    } catch {
      setSearchError('جستجو روی نقشه انجام نشد؛ می‌توانید مستقیم روی نقشه حرکت کنید و پین بگذارید.');
    } finally {
      setSearching(false);
    }
  };

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    setLocating(true);
    setSearchError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        placePin(pos.coords.latitude, pos.coords.longitude, true, 16);
      },
      () => {
        setLocating(false);
        setSearchError('دریافت GPS ممکن نشد؛ می‌توانید با دست روی نقشه پین بزنید.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="انتخاب موقعیت مرکز خرید روی نقشه"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(15, 29, 44, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 10,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 680,
          height: 'min(90vh, 680px)',
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid #D0DFE9',
          boxShadow: '0 24px 60px rgba(15, 29, 44, 0.3)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 14px',
            borderBottom: '1px solid #E5EEF3',
            background: '#F5FAFC',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={18} color="#2789B5" />
            <strong style={{ fontSize: 14, color: '#173A54' }}>
              انتخاب موقعیت روی نقشه (رایگان)
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#607586',
              padding: 4,
              display: 'flex',
            }}
            aria-label="بستن نقشه"
          >
            <X size={20} />
          </button>
        </div>

        {/* Search bar */}
        <form
          onSubmit={handleSearch}
          style={{
            display: 'flex',
            gap: 8,
            padding: '10px 12px',
            borderBottom: '1px solid #E5EEF3',
            background: '#FFFFFF',
          }}
        >
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              border: '1px solid #CADDE7',
              borderRadius: 8,
              padding: '0 10px',
              minHeight: 38,
            }}
          >
            <Search size={15} color="#607586" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو: مثلاً ایران‌مال، کوروش مال، نیایش مال…"
              style={{
                border: 'none',
                outline: 'none',
                width: '100%',
                fontSize: 13,
                color: '#172F46',
                background: 'transparent',
              }}
            />
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="btn-secondary"
            style={{ minHeight: 38, padding: '0 12px', fontSize: 12, whiteSpace: 'nowrap' }}
          >
            {searching ? <Loader2 size={14} className="spinning" /> : 'جستجو'}
          </button>
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="btn-secondary"
            title="رفتن به موقعیت فعلی من"
            aria-label="رفتن به موقعیت فعلی من"
            style={{ minHeight: 38, padding: '0 10px' }}
          >
            {locating ? <Loader2 size={15} className="spinning" /> : <Crosshair size={16} />}
          </button>
        </form>

        {searchError && (
          <div style={{ padding: '6px 12px', fontSize: 11.5, color: '#B45309', background: '#FFFBEB', borderBottom: '1px solid #FDE68A' }}>
            {searchError}
          </div>
        )}

        {/* Map container */}
        <div style={{ position: 'relative', flex: 1, minHeight: 260 }}>
          <div ref={mapElRef} style={{ width: '100%', height: '100%' }} />
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 500,
              background: 'rgba(23, 58, 84, 0.88)',
              color: '#FFFFFF',
              fontSize: 11.5,
              padding: '5px 12px',
              borderRadius: 999,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            روی نقشه ضربه بزنید یا پین را بکشید
          </div>
        </div>

        {/* Footer with selected location & confirm button */}
        <div
          style={{
            padding: '12px 14px',
            borderTop: '1px solid #E5EEF3',
            background: '#F5FAFC',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 12, color: '#334E68', lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700, color: '#173A54', display: 'flex', alignItems: 'center', gap: 6 }}>
              {resolving ? (
                <>
                  <Loader2 size={13} className="spinning" />
                  <span>در حال دریافت نشانی نقطه انتخاب‌شده…</span>
                </>
              ) : (
                <span>{address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`}</span>
              )}
            </div>
            <div dir="ltr" style={{ fontSize: 11, color: '#607586', textAlign: 'right', marginTop: 2 }}>
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              style={{ minHeight: 40, padding: '0 14px', fontSize: 12.5 }}
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  lat: coords.lat,
                  lng: coords.lng,
                  address: address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
                })
              }
              className="btn-primary"
              style={{ minHeight: 40, padding: '0 18px', fontSize: 13 }}
            >
              <Check size={16} />
              تأیید و ثبت موقعیت
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
