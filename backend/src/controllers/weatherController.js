import { fetchAndStoreWeatherForUser } from '../services/weatherService.js';

export async function getWeather(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const record = await fetchAndStoreWeatherForUser(req.user, forceRefresh);

    res.json({
      success: true,
      data: record,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWeatherLocation(req, res, next) {
  try {
    const { city, state, country, lat, lon } = req.body;
    req.user.location = {
      city: city || req.user.location?.city || 'Pune',
      state: state !== undefined ? state : req.user.location?.state || '',
      country: country || req.user.location?.country || 'IN',
      lat: lat !== undefined ? Number(lat) : req.user.location?.lat,
      lon: lon !== undefined ? Number(lon) : req.user.location?.lon,
    };
    await req.user.save();

    const record = await fetchAndStoreWeatherForUser(req.user, true);

    res.json({
      success: true,
      message: `Weather location updated to ${record.locationName}.`,
      data: record,
      location: req.user.location,
    });
  } catch (err) {
    next(err);
  }
}

