import env from '../config/env.js';
import WeatherRecord from '../models/WeatherRecord.js';
import Field from '../models/Field.js';
import { createNotification } from './notificationService.js';

function buildIrrigationSuggestion(current, forecast, avgMoisture) {
  const rainProb = current.rainfallProbability || 0;
  const upcomingRain = forecast
    .slice(0, 2)
    .some((d) => (d.rainfallProbability || 0) >= 60);

  if (rainProb >= 60 || upcomingRain) {
    return 'High probability of rainfall detected. Delay scheduled irrigation and allow natural rainfall to replenish soil moisture.';
  }
  if (avgMoisture !== null && avgMoisture < 35 && current.temperature >= 30) {
    return 'Hot and dry conditions with low soil moisture. Recommend running irrigation early morning or late evening to minimize evaporation.';
  }
  if (avgMoisture !== null && avgMoisture > 70) {
    return 'Soil moisture is currently adequate/high. Keep water pump OFF to avoid waterlogging and conserve water.';
  }
  return 'Weather conditions are moderate. Maintain standard automatic moisture threshold monitoring.';
}

function generateFallbackWeather(locationName, lat, lon, avgMoisture, reason) {
  const now = new Date();
  const baseTemp = 27 + Math.sin(now.getHours() / 4) * 4;
  const current = {
    temperature: Number(baseTemp.toFixed(1)),
    feelsLike: Number((baseTemp + 1.2).toFixed(1)),
    humidity: 58,
    windSpeed: 11.5,
    rainfallProbability: 20,
    condition: 'Partly Cloudy',
    description: 'Partly cloudy skies (estimated fallback data)',
    icon: '02d',
  };

  const conditions = [
    { cond: 'Clear', desc: 'Clear sky', rain: 10, icon: '01d' },
    { cond: 'Partly Cloudy', desc: 'Scattered clouds', rain: 20, icon: '02d' },
    { cond: 'Clouds', desc: 'Overcast clouds', rain: 35, icon: '04d' },
    { cond: 'Light Rain', desc: 'Light rain showers', rain: 65, icon: '10d' },
    { cond: 'Clear', desc: 'Sunny and warm', rain: 10, icon: '01d' },
    { cond: 'Partly Cloudy', desc: 'Mild breeze', rain: 15, icon: '02d' },
    { cond: 'Clear', desc: 'Clear conditions', rain: 5, icon: '01d' },
  ];

  const forecast = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const c = conditions[i % conditions.length];
    return {
      date: d.toISOString().slice(0, 10),
      tempMin: Number((19 + (i % 3)).toFixed(1)),
      tempMax: Number((29 + (i % 4)).toFixed(1)),
      humidity: 52 + ((i * 5) % 25),
      windSpeed: Number((9 + (i % 6) * 1.4).toFixed(1)),
      rainfallProbability: c.rain,
      condition: c.cond,
      description: c.desc,
      icon: c.icon,
    };
  });

  return {
    locationName,
    lat,
    lon,
    current,
    forecast,
    irrigationSuggestion: buildIrrigationSuggestion(current, forecast, avgMoisture),
    source: 'fallback_estimate',
    apiNotice: reason,
  };
}

export async function fetchAndStoreWeatherForUser(user, forceRefresh = false) {
  const locationName =
    [user.location?.city, user.location?.country].filter(Boolean).join(', ') ||
    'Pune, IN';
  const lat = user.location?.lat ?? 18.5204;
  const lon = user.location?.lon ?? 73.8567;

  if (!forceRefresh) {
    const recent = await WeatherRecord.findOne({ userId: user._id }).sort({
      fetchedAt: -1,
    });
    if (
      recent &&
      Date.now() - recent.fetchedAt.getTime() < 20 * 60 * 1000 &&
      recent.locationName === locationName
    ) {
      return recent;
    }
  }

  const fields = await Field.find({ userId: user._id }).lean();
  const avgMoisture =
    fields.length > 0
      ? fields.reduce((acc, f) => acc + (f.currentMoisture ?? 50), 0) /
        fields.length
      : null;

  const apiKey = env.openWeatherApiKey;
  let weatherPayload = null;

  if (!apiKey) {
    weatherPayload = generateFallbackWeather(
      locationName,
      lat,
      lon,
      avgMoisture,
      'OPENWEATHER_API_KEY is not configured in backend/.env. Displaying local estimated weather data.'
    );
  } else {
    try {
      const queryParam = user.location?.city
        ? `q=${encodeURIComponent(locationName)}`
        : `lat=${lat}&lon=${lon}`;

      const [currRes, forecastRes] = await Promise.all([
        fetch(
          `https://api.openweathermap.org/data/2.5/weather?${queryParam}&units=metric&appid=${apiKey}`
        ),
        fetch(
          `https://api.openweathermap.org/data/2.5/forecast?${queryParam}&units=metric&appid=${apiKey}`
        ),
      ]);

      if (!currRes.ok) {
        const errBody = await currRes.json().catch(() => ({}));
        throw new Error(errBody.message || `OpenWeather HTTP ${currRes.status}`);
      }

      const currData = await currRes.json();
      const forecastData = forecastRes.ok ? await forecastRes.json() : null;

      // Group 3-hourly OpenWeather forecast into daily summaries (up to 5-7 days depending on plan)
      const dailyMap = new Map();
      if (forecastData?.list) {
        for (const item of forecastData.list) {
          const day = item.dt_txt.slice(0, 10);
          if (!dailyMap.has(day)) {
            dailyMap.set(day, {
              date: day,
              temps: [],
              humidities: [],
              winds: [],
              pops: [],
              condition: item.weather?.[0]?.main || 'Clear',
              description: item.weather?.[0]?.description || '',
              icon: item.weather?.[0]?.icon || '01d',
            });
          }
          const bucket = dailyMap.get(day);
          bucket.temps.push(item.main.temp);
          bucket.humidities.push(item.main.humidity);
          bucket.winds.push((item.wind?.speed || 0) * 3.6);
          bucket.pops.push(Math.round((item.pop || 0) * 100));
        }
      }

      const forecast = Array.from(dailyMap.values())
        .slice(0, 7)
        .map((d) => ({
          date: d.date,
          tempMin: Number(Math.min(...d.temps).toFixed(1)),
          tempMax: Number(Math.max(...d.temps).toFixed(1)),
          humidity: Math.round(
            d.humidities.reduce((a, b) => a + b, 0) / d.humidities.length
          ),
          windSpeed: Number(
            (d.winds.reduce((a, b) => a + b, 0) / d.winds.length).toFixed(1)
          ),
          rainfallProbability: Math.max(...d.pops),
          condition: d.condition,
          description: d.description,
          icon: d.icon,
        }));

      const current = {
        temperature: Number(currData.main.temp.toFixed(1)),
        feelsLike: Number(currData.main.feels_like.toFixed(1)),
        humidity: currData.main.humidity,
        windSpeed: Number(((currData.wind?.speed || 0) * 3.6).toFixed(1)),
        rainfallProbability: forecast[0]?.rainfallProbability ?? (currData.rain ? 80 : 10),
        condition: currData.weather?.[0]?.main || 'Clear',
        description: currData.weather?.[0]?.description || '',
        icon: currData.weather?.[0]?.icon || '01d',
      };

      weatherPayload = {
        locationName: currData.name
          ? `${currData.name}, ${currData.sys?.country || ''}`.trim()
          : locationName,
        lat: currData.coord?.lat ?? lat,
        lon: currData.coord?.lon ?? lon,
        current,
        forecast,
        irrigationSuggestion: buildIrrigationSuggestion(
          current,
          forecast,
          avgMoisture
        ),
        source: 'openweather',
        apiNotice:
          forecast.length < 7
            ? 'Showing 5-day forecast from OpenWeather standard 2.5 plan (7-day available on One Call 3.0).'
            : '',
      };
    } catch (err) {
      weatherPayload = generateFallbackWeather(
        locationName,
        lat,
        lon,
        avgMoisture,
        `OpenWeather API error (${err.message}). Showing safe fallback weather estimate.`
      );
    }
  }

  const record = await WeatherRecord.create({
    userId: user._id,
    ...weatherPayload,
    fetchedAt: new Date(),
  });

  if ((weatherPayload.current.rainfallProbability || 0) >= 70) {
    await createNotification({
      userId: user._id,
      type: 'weather_warning',
      title: 'Heavy Rainfall Probability Alert',
      message: `${weatherPayload.current.rainfallProbability}% rainfall probability forecasted for ${weatherPayload.locationName}. Consider pausing irrigation.`,
      severity: 'warning',
      dataSource: 'system',
    });
  }

  return record;
}

