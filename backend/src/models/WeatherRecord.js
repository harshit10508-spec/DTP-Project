import { MemoryModel, validationError } from './memoryModel.js';

export default class WeatherRecord extends MemoryModel {
  static defaults = {
    current: {},
    forecast: [],
    irrigationSuggestion: '',
    source: 'openweather',
    apiNotice: '',
    fetchedAt: () => new Date(),
  };

  static validate(values) {
    const errors = {};
    if (!values.userId) errors.userId = 'Farmer is required';
    if (!values.locationName) errors.locationName = 'Weather location is required';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
