// File: /ant_colony_web/weather.js | Version: 3.0.0
// Open-Meteo live habitat weather fetcher with 30-min localStorage cache & monthly climate normal fallback.

const WX_CACHE_PREFIX = "bat_ant_wx_v300_";
const WX_CACHE_MS = 30 * 60 * 1000;

function decodeWmoCode(code) {
    if (code === 0) return { label: "Clear", rain: false, snow: false, storm: false, cloudy: false, fog: false };
    if (code === 1 || code === 2) return { label: "Partly Cloudy", rain: false, snow: false, storm: false, cloudy: false, fog: false };
    if (code === 3) return { label: "Overcast", rain: false, snow: false, storm: false, cloudy: true, fog: false };
    if (code === 45 || code === 48) return { label: "Fog", rain: false, snow: false, storm: false, cloudy: true, fog: true };
    if (code >= 51 && code <= 67) return { label: "Rain", rain: true, snow: false, storm: false, cloudy: true, fog: false };
    if (code >= 71 && code <= 77) return { label: "Snow", rain: false, snow: true, storm: false, cloudy: true, fog: false };
    if (code >= 80 && code <= 82) return { label: "Showers", rain: true, snow: false, storm: false, cloudy: true, fog: false };
    if (code === 85 || code === 86) return { label: "Snow Showers", rain: false, snow: true, storm: false, cloudy: true, fog: false };
    if (code >= 95) return { label: "Thunderstorm", rain: true, snow: false, storm: true, cloudy: true, fog: false };
    return { label: "Fair", rain: false, snow: false, storm: false, cloudy: false, fog: false };
}

class HabitatWeatherService {
    constructor(logger) {
        this.logger = logger;
        this.mode = "live"; // 'live' or 'sim'
        this.liveCache = {};
        this.lastStatus = "init";
        this.isFetching = false;
    }

    getMonthlyNormal(species) {
        const month = new Date().getMonth();
        const n = species.habitat.normals[month];
        const decoded = decodeWmoCode(n[3]);
        return {
            source: "normals",
            city: species.habitat.city,
            region: species.habitat.region,
            tempF: n[0],
            humidity: n[1],
            windMph: n[2],
            wmoCode: n[3],
            condition: decoded.label,
            isRaining: decoded.rain,
            isSnowing: decoded.snow,
            isStorm: decoded.storm,
            isCloudy: decoded.cloudy,
            isFog: decoded.fog,
            seasonKey: n[4],
            updatedAt: Date.now()
        };
    }

    async fetchLive(species, force = false, onUpdate = null) {
        const h = species.habitat;
        const cacheKey = WX_CACHE_PREFIX + h.city.replace(/[^a-z0-9]/gi, "_");

        if (!force) {
            if (this.liveCache[h.city] && (Date.now() - this.liveCache[h.city].updatedAt < WX_CACHE_MS)) {
                return this.liveCache[h.city];
            }
            try {
                const stored = JSON.parse(localStorage.getItem(cacheKey) || "null");
                if (stored && stored.updatedAt && (Date.now() - stored.updatedAt < WX_CACHE_MS)) {
                    this.liveCache[h.city] = stored;
                    if (onUpdate) onUpdate(stored);
                    return stored;
                }
            } catch (err) {}
        }

        if (this.isFetching) return this.liveCache[h.city] || this.getMonthlyNormal(species);
        this.isFetching = true;
        try {
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${h.lat}&longitude=${h.lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,snowfall,weather_code,wind_speed_10m,is_day&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto`;
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (!data || !data.current) throw new Error("Empty Open-Meteo payload");
            const c = data.current;
            const decoded = decodeWmoCode(c.weather_code ?? 0);
            const month = new Date().getMonth();
            const wx = {
                source: "live",
                city: h.city,
                region: h.region,
                tempF: Math.round(c.temperature_2m ?? h.normals[month][0]),
                humidity: Math.round(c.relative_humidity_2m ?? h.normals[month][1]),
                windMph: Math.round((c.wind_speed_10m ?? h.normals[month][2]) * 10) / 10,
                precipIn: c.precipitation ?? 0,
                wmoCode: c.weather_code ?? 0,
                condition: decoded.label,
                isRaining: decoded.rain || (c.rain ?? 0) > 0,
                isSnowing: decoded.snow || (c.snowfall ?? 0) > 0,
                isStorm: decoded.storm,
                isCloudy: decoded.cloudy,
                isFog: decoded.fog,
                isDay: c.is_day === 1,
                seasonKey: h.normals[month][4],
                updatedAt: Date.now()
            };
            this.liveCache[h.city] = wx;
            localStorage.setItem(cacheKey, JSON.stringify(wx));
            this.lastStatus = "live";
            if (onUpdate) onUpdate(wx);
            return wx;
        } catch (err) {
            this.lastStatus = "normals";
            const fallback = this.getMonthlyNormal(species);
            if (onUpdate) onUpdate(fallback);
            return fallback;
        } finally {
            this.isFetching = false;
        }
    }

    getEffective(species, simSeasonKey, manualRain) {
        if (this.mode === "sim") {
            const s = SEASON_DEFS[simSeasonKey] || SEASON_DEFS.spring;
            return {
                source: "sim",
                city: species.habitat.city,
                region: species.habitat.region,
                tempF: s.simTempF,
                humidity: s.simHum,
                windMph: s.simWind,
                condition: s.simSnow ? "Snow (Sim)" : ((s.simRain || manualRain) ? "Rain (Sim)" : "Fair (Sim)"),
                isRaining: !s.simSnow && (s.simRain || manualRain),
                isSnowing: s.simSnow,
                isStorm: s.key === "monsoon" && manualRain,
                isCloudy: s.simRain || s.simSnow || manualRain,
                isFog: false,
                seasonKey: s.key,
                updatedAt: Date.now()
            };
        }
        const cached = this.liveCache[species.habitat.city];
        const base = cached || this.getMonthlyNormal(species);
        if (manualRain && !base.isSnowing) {
            return Object.assign({}, base, { isRaining: true, isCloudy: true, condition: base.condition + " + Rain" });
        }
        return base;
    }

    isFlightReady(species, wx) {
        const h = species.habitat;
        return !wx.isRaining && !wx.isSnowing &&
            wx.tempF >= h.flightMinTempF &&
            wx.humidity >= h.flightMinRH &&
            wx.windMph <= h.flightMaxWindMph;
    }
}
