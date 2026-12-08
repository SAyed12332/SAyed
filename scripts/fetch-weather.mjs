// ============================================================
//  scripts/fetch-weather.mjs
//  بيتشغل جوه GitHub Actions. بياخد المفتاح من
//  process.env.WEATHER_API_KEY، بيكلّم OpenWeather من الـ runner،
//  وبيكتب data/weather.json. المفتاح مش بيتكتب في أي ملف.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

const KEY = (process.env.WEATHER_API_KEY || '').trim();
const LAT = 31.0409;
const LON = 31.3785;
const PLACE = 'المنصورة';
const OUT_DIR = path.join(process.cwd(), 'data');
const OUT_FILE = path.join(OUT_DIR, 'weather.json');

if (!KEY) {
  console.error('❌ مفيش WEATHER_API_KEY.');
  console.error('   Settings → Secrets and variables → Actions → New repository secret');
  process.exit(1);
}

// OpenWeather condition id → شكل الأيقونة والخلفية بتاعت الصفحة
function describe(id, isDay) {
  const day = !!isDay;
  if (id === 800) return { icon: day ? 'sun' : 'moon', theme: day ? 'clearDay' : 'clearNight' };
  if (id === 801 || id === 802) return { icon: day ? 'cloudSun' : 'cloudMoon', theme: day ? 'clearDay' : 'clearNight' };
  if (id === 803 || id === 804) return { icon: 'cloud', theme: 'cloud' };
  if (id >= 200 && id < 300) return { icon: 'storm', theme: 'storm' };
  if (id >= 300 && id < 400) return { icon: 'drizzle', theme: 'rain' };
  if (id === 511) return { icon: 'snow', theme: 'snow' };
  if (id >= 500 && id < 600) return { icon: 'rain', theme: 'rain' };
  if (id >= 600 && id < 700) return { icon: 'snow', theme: 'snow' };
  if (id >= 700 && id < 800) return { icon: 'fog', theme: 'fog' };
  return { icon: 'cloud', theme: 'cloud' };
}

const url = 'https://api.openweathermap.org/data/2.5/weather' +
  `?lat=${LAT}&lon=${LON}&units=metric&lang=ar&appid=${encodeURIComponent(KEY)}`;

let res;
let data = {};
try {
  res = await fetch(url, { headers: { accept: 'application/json' } });
  data = await res.json().catch(() => ({}));
} catch (err) {
  console.error('❌ مش قادر أوصل لـ OpenWeather: ' + err.message);
  process.exit(1);
}

if (!res.ok) {
  const hint = res.status === 401
    ? 'المفتاح غلط أو لسه مفعّلش (المفتاح الجديد بياخد من 10 دقايق لساعتين).'
    : res.status === 404 ? 'المكان مش معروف.' : 'حاول تاني بعد شوية.';
  console.error(`❌ OpenWeather رفض الطلب: HTTP ${res.status} — ${data.message || ''}`);
  console.error('   ' + hint);
  process.exit(1);
}

if (!data.main || !Array.isArray(data.weather) || !data.weather.length) {
  console.error('❌ رد OpenWeather ناقص.');
  process.exit(1);
}

const dt = Number(data.dt) || Math.floor(Date.now() / 1000);
const sunrise = Number(data.sys?.sunrise) || 0;
const sunset = Number(data.sys?.sunset) || 0;
const isDay = sunrise && sunset ? dt >= sunrise && dt < sunset : true;
const look = describe(Number(data.weather[0].id), isDay);

const payload = {
  generated_at: new Date().toISOString(),
  source: 'OpenWeather',
  place: PLACE,
  ok: true,
  temp: Math.round(Number(data.main.temp)),
  feels_like: Math.round(Number(data.main.feels_like)),
  condition: String(data.weather[0].description || '').trim(),
  humidity: Math.round(Number(data.main.humidity)),
  wind_kmh: Math.round((Number(data.wind?.speed) || 0) * 3.6),
  icon: look.icon,
  theme: look.theme,
  observed_at: new Date(dt * 1000).toISOString(),
};

// نقارن بالملف القديم من غير generated_at، عشان منعملش commit فاضي
let previous = null;
try {
  previous = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
} catch (err) {
  previous = null;
}

const strip = (o) => {
  if (!o || typeof o !== 'object') return null;
  const { generated_at, ...rest } = o;
  return JSON.stringify(rest);
};

fs.mkdirSync(OUT_DIR, { recursive: true });
if (strip(previous) === strip(payload)) {
  console.log('البيانات زي ما هي، مفيش تغيير.');
} else {
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log('اتكتب data/weather.json');
}

console.log(`${PLACE}: ${payload.temp}° — ${payload.condition} | بيحس بـ ${payload.feels_like}° | رطوبة ${payload.humidity}% | رياح ${payload.wind_kmh} كم/س`);
