// GeoGuard Hazard Desk — 100% live public CORS hazard lookups (ZERO hardcoded city fallbacks):
// 1. OpenStreetMap Nominatim (live geocoding)
// 2. Open-Meteo Forecast + Air Quality (live temperature, precipitation, US AQI, PM2.5)
// 3. USGS Earthquakes API (live M2.5+ within 150 km over past 365 days)

export class GeoGuardApp {
  static SOURCES = [
    { name: "OpenStreetMap Nominatim", url: "https://nominatim.openstreetmap.org/", kind: "Live Geocoding" },
    { name: "Open-Meteo Air Quality & Weather", url: "https://air-quality-api.open-meteo.com/", kind: "Live AQI / PM2.5 / Heat" },
    { name: "USGS Earthquake Catalog", url: "https://earthquake.usgs.gov/fdsnws/event/1/", kind: "Live M2.5+ within 150 km (365d)" },
  ];

  static listDataSources() {
    return { ok: true, publisher: "GeoGuard Hazard Desk", sources: GeoGuardApp.SOURCES };
  }

  static async geocode(area) {
    const clean = String(area || "").trim();
    if (!clean) throw new Error("Provide a neighborhood or city name.");
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`Nominatim geocoding failed (HTTP ${res.status}). No fallback coordinates used.`);
    const rows = await res.json();
    if (!rows || !rows[0]) {
      throw new Error(`No live Nominatim match for "${clean}". Try adding a city, state, or country.`);
    }
    return {
      lat: Number(rows[0].lat),
      lon: Number(rows[0].lon),
      display: rows[0].display_name,
      source: "nominatim-live",
    };
  }

  static async checkHazards(area) {
    const geo = await GeoGuardApp.geocode(area);
    const { lat, lon } = geo;

    // 1. Open-Meteo Air Quality
    let air = { available: false };
    try {
      const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10`;
      const aqRes = await fetch(aqUrl);
      if (aqRes.ok) {
        const aq = await aqRes.json();
        const cur = aq.current || {};
        air = {
          available: true,
          usAqi: cur.us_aqi ?? null,
          pm25: cur.pm2_5 ?? null,
          pm10: cur.pm10 ?? null,
          band: cur.us_aqi == null ? "Unknown" : cur.us_aqi <= 50 ? "Good" : cur.us_aqi <= 100 ? "Moderate" : cur.us_aqi <= 150 ? "Sensitive" : "Unhealthy",
          source: "open-meteo-air-quality-live",
        };
      }
    } catch (e) {
      air = { available: false, error: e.message };
    }

    // 2. Open-Meteo Weather (7-day heat & rain)
    let weather = { available: false };
    try {
      const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,precipitation_sum&timezone=auto&forecast_days=7`;
      const wRes = await fetch(wUrl);
      if (wRes.ok) {
        const w = await wRes.json();
        const highs = (w.daily && w.daily.temperature_2m_max) || [];
        const rain = (w.daily && w.daily.precipitation_sum) || [];
        weather = {
          available: true,
          peakHighC: highs.length ? Number(Math.max(...highs).toFixed(1)) : null,
          sevenDayRainMm: rain.length ? Number(rain.reduce((a, b) => a + b, 0).toFixed(1)) : null,
          source: "open-meteo-forecast-live",
        };
      }
    } catch (e) {
      weather = { available: false, error: e.message };
    }

    // 3. USGS Earthquakes (past 365 days, M2.5+, 150 km radius)
    let seismic = { available: false };
    try {
      const start = new Date(Date.now() - 365 * 86400 * 1000).toISOString().slice(0, 10);
      const qUrl = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=150&minmagnitude=2.5&starttime=${start}&limit=20&orderby=magnitude`;
      const qRes = await fetch(qUrl);
      if (qRes.ok) {
        const q = await qRes.json();
        const feats = q.features || [];
        const maxMag = feats.length ? Math.max(...feats.map((f) => Number(f.properties.mag || 0))) : 0;
        const largest = feats[0] ? {
          mag: feats[0].properties.mag,
          place: feats[0].properties.place,
          date: new Date(feats[0].properties.time).toISOString().slice(0, 10),
        } : null;
        seismic = {
          available: true,
          countPastYearM25Plus: feats.length,
          maxMagnitude: maxMag || null,
          largestEvent: largest,
          riskLevel: feats.length >= 10 || maxMag >= 4.5 ? "Elevated" : feats.length >= 2 ? "Moderate" : "Low",
          source: "usgs-earthquake-catalog-live",
        };
      }
    } catch (e) {
      seismic = { available: false, error: e.message };
    }

    return {
      ok: true,
      queriedArea: area,
      location: { display: geo.display, lat: Number(lat.toFixed(3)), lon: Number(lon.toFixed(3)), geocodeSource: geo.source },
      air,
      weather,
      seismic,
      checkedAt: new Date().toISOString(),
    };
  }
}

if (typeof document !== "undefined") {
  document.getElementById("btn-check")?.addEventListener("click", async () => {
    const area = document.getElementById("in-area").value;
    const out = document.getElementById("out");
    out.textContent = "Querying live Nominatim, Open-Meteo, and USGS APIs…";
    try {
      const r = await GeoGuardApp.checkHazards(area);
      out.textContent = JSON.stringify(r, null, 2);
    } catch (e) {
      out.textContent = "Error: " + e.message;
    }
  });
}
