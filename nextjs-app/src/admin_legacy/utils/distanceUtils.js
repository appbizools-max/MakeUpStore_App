/**
 * Haversine Distance & Free OpenStreetMap Nominatim Geocoding Utilities
 * Zero paid APIs required.
 */

const GEOCODE_CACHE = new Map();

/**
 * Calculates great-circle distance (in km) between two lat/lng points using Haversine formula.
 * Returns null if either coordinate pair is missing/invalid.
 */
export function calculateHaversineDistanceKm(lat1, lng1, lat2, lng2) {
  const aLat = Number(lat1);
  const aLng = Number(lng1);
  const bLat = Number(lat2);
  const bLng = Number(lng2);

  if (
    lat1 === '' || lat1 === null || lat1 === undefined ||
    lng1 === '' || lng1 === null || lng1 === undefined ||
    lat2 === '' || lat2 === null || lat2 === undefined ||
    lng2 === '' || lng2 === null || lng2 === undefined ||
    !Number.isFinite(aLat) || !Number.isFinite(aLng) ||
    !Number.isFinite(bLat) || !Number.isFinite(bLng)
  ) {
    return null;
  }

  const R = 6371; // Earth radius in km
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinLng * sinLng;

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 10) / 10;
}

/**
 * Resolves { latitude, longitude } using free OpenStreetMap Nominatim (no API key required).
 */
export async function geocodeAddressFree({ address = '', city = '', state = '', pincode = '' } = {}) {
  const parts = [address, city, state, pincode].map(p => String(p || '').trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const query = parts.join(', ');
  const cacheKey = query.toLowerCase();
  if (GEOCODE_CACHE.has(cacheKey)) {
    return GEOCODE_CACHE.get(cacheKey);
  }

  const tryQuery = async (q) => {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(tid);
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(data[0].lat);
        const lng = Number(data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
        }
      }
      return null;
    } catch {
      clearTimeout(tid);
      return null;
    }
  };

  let coords = await tryQuery(query);
  if (!coords && pincode) {
    coords = await tryQuery(`${pincode}, India`);
  }
  if (!coords && city) {
    coords = await tryQuery(`${city}${state ? `, ${state}` : ''}, India`);
  }

  if (coords) {
    GEOCODE_CACHE.set(cacheKey, coords);
  }
  return coords;
}
