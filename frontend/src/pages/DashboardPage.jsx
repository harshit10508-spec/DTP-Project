import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Droplets,
  Power,
  Thermometer,
  CloudRain,
  Waves,
  ShieldAlert,
  ShieldCheck,
  Clock,
  RefreshCw,
  Sprout,
  Activity,
  PlusCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import api, { getApiErrorMessage } from '../api/client';
import { StatusBadge, moistureVariant, severityVariant } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { LocalizedContent, useLanguage } from '../context/LanguageContext';

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get(user ? '/dashboard' : '/dashboard/public');
      setData(res.data.data);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return undefined;
    loadDashboard();
    const id = setInterval(loadDashboard, 15000);
    return () => clearInterval(id);
  }, [authLoading, loadDashboard]);

  const handleLoadSampleSetup = async () => {
    setBusy(true);
    setActionMsg('');
    try {
      const res = await api.post('/farms/sample-setup');
      setActionMsg(res.data.message);
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerMoisture = async () => {
    setBusy(true);
    setActionMsg('');
    try {
      const res = await api.post('/moisture/sample', {});
      setActionMsg(res.data.message);
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerIntrusion = async () => {
    setBusy(true);
    setActionMsg('');
    try {
      const res = await api.post('/intrusions/sample', { sensorType: 'PIR' });
      setActionMsg(res.data.message);
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <LocalizedContent><div className="card p-8 text-center text-sm text-slate-500">
        {t('loading')}
      </div></LocalizedContent>
    );
  }

  const ov = data?.overview || {};
  const fields = data?.fields || [];
  const demoModeEnabled = user?.demoModeEnabled ?? true;
  const publicReadOnly = !user;

  return (
    <LocalizedContent><div className="space-y-6">
      {/* Demo / Hardware Banner */}
      <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white">
        <div className="flex items-start gap-3">
          <div
            className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
              demoModeEnabled ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-900">
                {publicReadOnly
                  ? 'Public Demo Dashboard (Read-only)'
                  : demoModeEnabled
                  ? 'Demo Mode Active (Simulated IoT Telemetry)'
                  : 'Hardware Integration Mode'}
              </span>
              <StatusBadge
                label={publicReadOnly ? 'PUBLIC SAMPLE DATA' : demoModeEnabled ? 'DEMO DATA' : 'HARDWARE'}
                variant={demoModeEnabled ? 'warning' : 'success'}
              />
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {publicReadOnly
                ? 'Viewing the seeded demo farm without signing in. Sign in to manage a farmer account.'
                : demoModeEnabled
                ? 'Arduino/ESP8266 hardware is not required right now. Realistic soil moisture, pump cycles, and PIR/IR events are simulated and tagged separately from future hardware records.'
                : 'Listening for authenticated ESP8266/Arduino sensor payloads via /api/device/* endpoints.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user && fields.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleLoadSampleSetup}
              className="btn-primary text-xs"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {t('loadSampleFarm')}
            </button>
          )}
          {user && fields.length > 0 && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleTriggerMoisture}
                className="btn-secondary text-xs"
              >
                <Droplets className="w-3.5 h-3.5 text-emerald-600" />
                {t('sampleMoisture')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleTriggerIntrusion}
                className="btn-secondary text-xs"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                {t('simulateIntrusion')}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={loadDashboard}
            className="btn-secondary text-xs"
            title="Refresh dashboard"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t('refresh')}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t('currentMoisture')}
            </span>
            <Droplets className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {ov.currentMoisture ?? 0}%
            </span>
            <StatusBadge
              label={
                ov.currentMoisture < 30
                  ? 'Dry'
                  : ov.currentMoisture > 70
                  ? 'Wet'
                  : 'Normal'
              }
              variant={
                ov.currentMoisture < 30
                  ? 'danger'
                  : ov.currentMoisture > 70
                  ? 'info'
                  : 'success'
              }
            />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Across {ov.totalFields || 0} active field(s)
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Water Pump &amp; Mode
            </span>
            <Power
              className={`w-4 h-4 ${
                ov.pumpStatus === 'ON' ? 'text-emerald-600' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {ov.pumpStatus || 'OFF'}
            </span>
            <StatusBadge
              label={
                ov.irrigationMode === 'automatic'
                  ? 'Auto Mode'
                  : ov.irrigationMode === 'manual'
                  ? 'Manual Mode'
                  : 'Mixed Modes'
              }
              variant="neutral"
            />
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Last run:{' '}
            {ov.lastIrrigationTime
              ? new Date(ov.lastIrrigationTime).toLocaleString()
              : 'No cycles yet'}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {t('weatherRain')}
            </span>
            <Thermometer className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-bold text-slate-900">
              {ov.temperature !== null ? `${ov.temperature}°C` : '--'}
            </span>
            <span className="text-xs text-slate-600">
              Humidity: {ov.humidity ?? '--'}%
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center gap-1">
            <CloudRain className="w-3.5 h-3.5 text-sky-600" />
            Rainfall probability: {ov.rainfallProbability ?? 0}%
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Perimeter Security
            </span>
            {ov.securityStatus === 'Secure' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-600" />
            )}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl font-bold text-slate-900">
              {ov.securityStatus || 'Secure'}
            </span>
            <StatusBadge
              label={`${ov.animalIntrusionToday || 0} today`}
              variant={ov.animalIntrusionToday > 0 ? 'warning' : 'success'}
            />
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>Water today: {ov.waterUsageTodayLiters || 0} L</span>
            <span className="inline-flex items-center gap-1">
              <Waves className="w-3.5 h-3.5 text-sky-600" />
              {ov.onlineSensors || 0}/{ov.totalSensors || 0} online
            </span>
          </div>
        </div>
      </div>

      {/* Chart + Weather Advisory */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {t('soilTrend')}
              </h2>
              <p className="text-xs text-slate-500">
                Average moisture percentage across active sensors
              </p>
            </div>
            <Link
              to="/moisture"
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              View Full History →
            </Link>
          </div>
          <div className="h-64">
            {data?.moistureChart?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.moistureChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="moisture"
                    name="Moisture (%)"
                    stroke="#16a34a"
                    fill="#dcfce7"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No recent moisture data. Create a farm/field or load sample data.
              </div>
            )}
          </div>
        </div>

        <div className="card p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t('advisory')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {data?.weather?.locationName || 'Farm Location'}
            </p>

            <div className="mt-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
              {data?.weather?.irrigationSuggestion ||
                'Weather telemetry ready. Threshold monitoring active.'}
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="text-xs font-medium text-slate-700">
                Field Moisture Snapshot
              </div>
              {fields.length === 0 ? (
                <div className="text-xs text-slate-500">
                  No fields configured yet.
                </div>
              ) : (
                fields.map((f) => (
                  <div
                    key={f._id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-800 flex items-center gap-1.5">
                        <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                        {f.name}
                      </div>
                      <div className="text-slate-500 text-[11px]">
                        {f.cropName} • Pump: {f.pumpStatus} ({f.irrigationMode})
                      </div>
                    </div>
                    <StatusBadge
                      label={`${f.currentMoisture ?? 0}%`}
                      variant={moistureVariant(
                        f.currentMoisture < f.minMoistureThreshold
                          ? 'Dry'
                          : f.currentMoisture > f.maxMoistureThreshold
                          ? 'Wet'
                          : 'Normal'
                      )}
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          <Link
            to="/irrigation"
            className="btn-secondary text-xs w-full mt-4"
          >
            Manage Pumps &amp; Thresholds
          </Link>
        </div>
      </div>

      {/* Recent Activity + Recent Pump Cycles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              Recent Activity &amp; Alerts
            </h2>
            <Link
              to="/notifications"
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              All Notifications →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data?.recentActivity?.length > 0 ? (
              data.recentActivity.map((item) => (
                <div key={item._id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {item.message}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge
                      label={item.severity}
                      variant={severityVariant(item.severity)}
                    />
                    <div className="text-[11px] text-slate-400 mt-1">
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 py-4">No recent alerts.</p>
            )}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {t('recentIrrigation')}
            </h2>
            <Link
              to="/irrigation"
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Pump History →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3 font-medium">Field</th>
                  <th className="py-2 pr-3 font-medium">Reason</th>
                  <th className="py-2 pr-3 font-medium">Duration</th>
                  <th className="py-2 font-medium">Water (L)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.recentPumpLogs?.length > 0 ? (
                  data.recentPumpLogs.map((log) => (
                    <tr key={log._id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-800">
                        {log.fieldId?.name || 'Field'}
                      </td>
                      <td className="py-2.5 pr-3 capitalize text-slate-600">
                        {log.activationReason.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {log.status === 'running'
                          ? 'Running...'
                          : `${Math.max(1, Math.round(log.durationSeconds / 60))} min`}
                      </td>
                      <td className="py-2.5 text-slate-700">
                        {log.estimatedWaterLiters || 0} L
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-4 text-slate-500">
                      No irrigation cycles recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div></LocalizedContent>
  );
}
