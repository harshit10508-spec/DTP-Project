import mongoose from 'mongoose';

const forecastDaySchema = new mongoose.Schema(
  {
    date: String,
    tempMin: Number,
    tempMax: Number,
    humidity: Number,
    windSpeed: Number,
    rainfallProbability: Number,
    condition: String,
    description: String,
    icon: String,
  },
  { _id: false }
);

const weatherRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    locationName: {
      type: String,
      required: true,
    },
    lat: Number,
    lon: Number,
    current: {
      temperature: Number,
      feelsLike: Number,
      humidity: Number,
      windSpeed: Number,
      rainfallProbability: Number,
      condition: String,
      description: String,
      icon: String,
    },
    forecast: {
      type: [forecastDaySchema],
      default: [],
    },
    irrigationSuggestion: {
      type: String,
      default: '',
    },
    source: {
      type: String,
      enum: ['openweather', 'fallback_estimate'],
      default: 'openweather',
    },
    apiNotice: {
      type: String,
      default: '',
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

weatherRecordSchema.index({ userId: 1, fetchedAt: -1 });

export default mongoose.model('WeatherRecord', weatherRecordSchema);

