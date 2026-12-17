// ============ Weather data: Open-Meteo (free, no API key) ============
const Weather = (() => {
  const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
  const API = 'https://api.open-meteo.com/v1/forecast';

  // WMO weather codes → what we show and how the sky should look
  const CODES = {
    0: ['Clear sky', 'clear'],
    1: ['Mostly clear', 'clear'],
    2: ['Partly cloudy', 'partly'],
    3: ['Overcast', 'cloudy'],
    45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'],
    51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
    56: ['Freezing drizzle', 'drizzle'], 57: ['Freezing drizzle', 'drizzle'],
    61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
    66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
    71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
    80: ['Rain showers', 'rain'], 81: ['Rain showers', 'rain'], 82: ['Violent showers', 'rain'],
    85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'],
    95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm & hail', 'storm'], 99: ['Thunderstorm & hail', 'storm'],
  };

  // How hard it's coming down, 0..1 (drives the number of rain drops / snowflakes)
  const INTENSITY = { 51: .25, 53: .35, 55: .5, 56: .3, 57: .45, 61: .45, 63: .7, 65: 1, 66: .5, 67: .8,
    71: .4, 73: .65, 75: 1, 77: .35, 80: .55, 81: .75, 82: 1, 85: .55, 86: .9, 95: .85, 96: .95, 99: 1 };

  const describe = (code) => {
    const [text, kind] = CODES[code] || ['Unknown', 'cloudy'];
    return { text, kind, intensity: INTENSITY[code] || 0 };
  };

  async function search(name, count = 6) {
    const url = `${GEO}?name=${encodeURIComponent(name)}&count=${count}&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Search failed');
    const data = await res.json();
    return (data.results || []).map((r) => ({
      name: r.name,
      region: [r.admin1, r.country].filter(Boolean).join(', '),
      country: r.country_code,
      lat: r.latitude,
      lon: r.longitude,
    }));
  }

  async function forecast(lat, lon) {
    const params = new URLSearchParams({
      latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 7,
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,pressure_msl',
      hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max',
    });
    const res = await fetch(`${API}?${params}`);
    if (!res.ok) throw new Error('Forecast failed');
    return res.json();
  }

  // Open-Meteo gives local times like "2026-12-17T14:00" for the city's own timezone.
  // We read them as UTC so every time stays in the city's local clock, wherever you are.
  const localMs = (iso) => Date.parse(iso + 'Z');

  return { search, forecast, describe, localMs };
})();
