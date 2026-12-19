import { CONFIG } from './config';

export interface Strike {
  at: number;
  seed: number;
  x: number;
  distance: number;
  thunderAt: number;
  rate: number;
}

export interface Weather {
  seed: number;
  // Negative between showers, then seconds since the first drops.
  age: number;
  clearSeconds: number;
  dryWind: number;
  intensity: number;
  wetness: number;
  // Signed crosswind relative to rain speed, and its integral in seconds.
  wind: number;
  windTravel: number;
  strikes: Strike[];
  strike?: Strike;
}

function scheduleShower(weather: Weather) {
  // Keep weather independent of terrain, particles and player input.
  weather.seed = (Math.imul(weather.seed, 1664525) + 1013904223) >>> 0;
  const wait = CONFIG.clearMinSeconds +
    (CONFIG.clearMaxSeconds - CONFIG.clearMinSeconds) * weather.seed / 4294967296;
  let seed = weather.seed ^ 0x1af3c571;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  }
  weather.strikes.length = 0;
  weather.strike = undefined;
  let at = 2.5 + random()*2;
  // Leave room for the most distant thunder to die away before clearing.
  const last = CONFIG.rainSeconds - CONFIG.thunderMaxDelay - CONFIG.thunderSeconds/.9;
  while (at < last) {
    const distance = random();
    const delay = CONFIG.thunderMinDelay + distance*(CONFIG.thunderMaxDelay-CONFIG.thunderMinDelay);
    const x = (random() < .5 ? .16 : .58) + random()*.26;
    weather.strikes.push({ at, seed, x, distance, thunderAt: at + delay, rate: 1.1 - .2*distance });
    at += CONFIG.strikeMinSpacing + random()*(CONFIG.strikeMaxSpacing-CONFIG.strikeMinSpacing);
  }
  weather.clearSeconds = wait;
  return wait;
}

export function createWeather(seed: number): Weather {
  const weather: Weather = { seed: seed ^ 0x81d4ab37, age: 0, intensity: 0, wetness: 0,
    clearSeconds: 0, dryWind: 0, wind: 0, windTravel: 0, strikes: [] };
  weather.age = -scheduleShower(weather);
  return weather;
}

export function stepWeather(weather: Weather, dt: number) {
  weather.age += dt;
  let drying = dt;
  while (weather.age >= CONFIG.rainSeconds) {
    drying = weather.age - CONFIG.rainSeconds;
    weather.wetness = 1;
    weather.age -= CONFIG.rainSeconds + scheduleShower(weather);
  }
  weather.wetness = weather.age >= 0
    ? Math.min(1, weather.age / CONFIG.rainSoakSeconds)
    : Math.max(0, weather.wetness - drying / CONFIG.rainDrySeconds);
  if (weather.age >= 0) {
    for (const strike of weather.strikes) {
      if (weather.age < strike.at) break;
      weather.strike = strike;
    }
  }
  // Center a dry gale in the existing break, leaving calm air on both sides.
  const dry = weather.age < 0;
  const duration = dry ? CONFIG.dryWindSeconds : CONFIG.rainSeconds;
  const phase = dry ? weather.age + (weather.clearSeconds + duration) / 2 : weather.age;
  const fade = CONFIG.rainFadeSeconds;
  const t = Math.max(0, Math.min(1, Math.min(phase, duration - phase) / fade));
  const envelope = t * t * (3 - 2 * t);
  weather.intensity = dry ? 0 : envelope;
  weather.dryWind = dry ? envelope : 0;
  if (!envelope) {
    weather.wind = weather.windTravel = 0;
    return;
  }

  // Integrate the smooth fade analytically. Gusts and rain travel then
  // agree even when the frame rate varies. The seed's low bit alternates
  // on each shower without consuming any gameplay randomness.
  const ramp = fade*t*t*t*(1-.5*t);
  const u = phase < fade ? ramp : phase > duration-fade
    ? duration-fade-ramp : phase-fade*.5;
  const speed = (weather.seed & 1 ? 1 : -1) * (dry ? -CONFIG.dryWindStrength : CONFIG.stormWindStrength);
  weather.wind = speed * envelope * (1 + .31*Math.cos(1.4*u) + .13*Math.sin(3.2*u));
  weather.windTravel = speed * (u + .31*Math.sin(1.4*u)/1.4 + .13*(1-Math.cos(3.2*u))/3.2);
}

export function lightningStrength(weather: Weather, reducedMotion: boolean) {
  if (!weather.strike || reducedMotion) return 0;
  const age = weather.age - weather.strike.at;
  if (age < 0 || age >= CONFIG.lightningSeconds) return 0;
  const fade = 1 - age / CONFIG.lightningSeconds;
  return Math.min(1, age/.055) * fade*fade * (1-.3*weather.strike.distance);
}
