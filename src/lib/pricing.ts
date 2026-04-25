export interface PricingConfig {
  base_fare: number;
  rate_per_km: number;
  night_multiplier: number;
  evening_multiplier: number;
  rain_multiplier: number;
  storm_multiplier: number;
}

const DEFAULT_CONFIG: PricingConfig = {
  base_fare: 30,
  rate_per_km: 20,
  night_multiplier: 2.0,
  evening_multiplier: 1.2,
  rain_multiplier: 1.3,
  storm_multiplier: 1.5,
};

function getCurrentHour(): number {
  return new Date().getHours();
}

function isNightBooking(hour: number): boolean {
  return hour >= 21 || hour < 6;
}

function getPerKmRate(config: PricingConfig = DEFAULT_CONFIG): number {
  const hour = getCurrentHour();
  return isNightBooking(hour) ? 30 : config.rate_per_km;
}

export function getTimeMultiplier(config: PricingConfig = DEFAULT_CONFIG): { multiplier: number; label: string } {
  const hour = getCurrentHour();
  if (isNightBooking(hour)) return { multiplier: 1.0, label: "Night Rate (₹30/km)" };
  return { multiplier: 1.0, label: "Day Rate (₹20/km)" };
}

export function getWeatherMultiplier(
  condition: string,
  config: PricingConfig = DEFAULT_CONFIG
): { multiplier: number; label: string } {
  const lower = condition.toLowerCase();
  if (lower.includes("storm") || lower.includes("thunder") || lower.includes("extreme"))
    return { multiplier: config.storm_multiplier, label: "Storm Surcharge (+50%)" };
  if (lower.includes("rain") || lower.includes("drizzle") || lower.includes("shower"))
    return { multiplier: config.rain_multiplier, label: "Rain Surcharge (+30%)" };
  return { multiplier: 1.0, label: "Clear Weather" };
}

export function calculateFare(
  distanceKm: number,
  weatherCondition: string = "clear",
  config: PricingConfig = DEFAULT_CONFIG
) {
  const normalizedDistance = Math.max(0, distanceKm);
  const perKmRate = getPerKmRate(config);
  const time = getTimeMultiplier(config);
  const weather = getWeatherMultiplier(weatherCondition, config);
  // Progressive distance pricing:
  // 0-3 km at base rate, 3-10 km at +15%, >10 km at +35%
  const firstSlabKm = Math.min(normalizedDistance, 3);
  const secondSlabKm = Math.min(Math.max(normalizedDistance - 3, 0), 7);
  const thirdSlabKm = Math.max(normalizedDistance - 10, 0);

  const distanceCharge =
    firstSlabKm * perKmRate +
    secondSlabKm * perKmRate * 1.15 +
    thirdSlabKm * perKmRate * 1.35;

  const subtotal = config.base_fare + distanceCharge;
  const fare = subtotal * time.multiplier * weather.multiplier;

  return {
    fare: Math.round(fare * 100) / 100,
    breakdown: {
      baseFare: config.base_fare,
      distanceCharge: Math.round(distanceCharge * 100) / 100,
      timeMultiplier: time,
      weatherMultiplier: weather,
      distanceKm: normalizedDistance,
    },
  };
}

export function generateOTP(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}
