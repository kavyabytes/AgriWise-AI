import React, { useEffect, useRef, useState } from 'react'
import {
  LayoutDashboard, Sprout, TrendingUp, IndianRupee, BrainCircuit,
  History as HistoryIcon, Settings, RefreshCw, ChevronRight,
  CloudSun, MapPin, CalendarDays, Ruler, Download, Leaf,
  Trash2, AlertCircle, ArrowRight, UserRound, X, Save, FlaskConical
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts'
import { api } from './services/api'

const CROPS = ['Paddy', 'Maize', 'Ragi', 'Wheat', 'Jowar', 'Groundnut', 'Cotton', 'Sugarcane', 'Pulses', 'Soybean']
const SOILS = ['Clayey', 'Sandy', 'Loamy', 'Silty', 'Black Soil', 'Red Soil', 'Alluvial Soil']
const COLORS = ['#257a49', '#65a765', '#edb45a', '#d96a54', '#5c91b8', '#9a7bb8']
const INITIAL_INPUT = {
  location: 'Mandya, Karnataka', latitude: 12.5218, longitude: 76.8951,
  soil_type: 'Loamy', season: 'Kharif', land_area: 2, area_unit: 'acres', selected_crop: ''
}
const DEFAULT_SETTINGS = {
  theme: 'light', units: 'acres', temperatureUnit: 'C',
  defaultLocation: INITIAL_INPUT.location, latitude: INITIAL_INPUT.latitude,
  longitude: INITIAL_INPUT.longitude, defaultLandArea: 2, notifications: false
}
const DEFAULT_PROFILE = {
  displayName: 'Farmer', defaultLocation: INITIAL_INPUT.location, defaultLandArea: 2
}
const EMPTY_COSTS = {
  selling_price_per_quintal: '', seeds: '', fertilizers: '', labour: '',
  irrigation: '', pesticides: '', machinery: '', transportation: '', other: ''
}
const EXPENSE_KEYS = ['seeds', 'fertilizers', 'labour', 'irrigation', 'pesticides', 'machinery', 'transportation', 'other']

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key)
    return stored ? { ...fallback, ...JSON.parse(stored) } : fallback
  } catch {
    return fallback
  }
}

function inputFromSettings(settings) {
  return {
    ...INITIAL_INPUT,
    location: settings.defaultLocation || INITIAL_INPUT.location,
    latitude: settings.latitude ?? (settings.defaultLocation === INITIAL_INPUT.location ? INITIAL_INPUT.latitude : null),
    longitude: settings.longitude ?? (settings.defaultLocation === INITIAL_INPUT.location ? INITIAL_INPUT.longitude : null),
    land_area: Number(settings.defaultLandArea) > 0 ? Number(settings.defaultLandArea) : 2,
    area_unit: settings.units || 'acres',
  }
}

function App() {
  const [settings, setSettings] = useState(() => readStorage('agriwise.settings', DEFAULT_SETTINGS))
  const [profile, setProfile] = useState(() => readStorage('agriwise.profile', DEFAULT_PROFILE))
  const [input, setInput] = useState(() => inputFromSettings(readStorage('agriwise.settings', DEFAULT_SETTINGS)))
  const [page, setPage] = useState('Overview')
  const [weather, setWeather] = useState(null)
  const [weatherError, setWeatherError] = useState('')
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [apiStatus, setApiStatus] = useState('Checking')
  const [locations, setLocations] = useState([])
  const [recommendations, setRecommendations] = useState([])
  const [yieldData, setYieldData] = useState(null)
  const [profit, setProfit] = useState(null)
  const [profitInputs, setProfitInputs] = useState(EMPTY_COSTS)
  const [explanation, setExplanation] = useState(null)
  const [scenarioInputs, setScenarioInputs] = useState({
    temperature: '', humidity: '', rainfall: '', land_area: '', selling_price: ''
  })
  const [scenarioResult, setScenarioResult] = useState(null)
  const [scenarioLoading, setScenarioLoading] = useState(false)
  const [history, setHistory] = useState([])
  const [selectedHistory, setSelectedHistory] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileDraft, setProfileDraft] = useState(profile)
  const [analysisVersion, setAnalysisVersion] = useState(0)
  const profileRef = useRef(null)

  useEffect(() => {
    if (input.latitude != null && input.longitude != null) {
      refreshWeather(input.latitude, input.longitude)
    } else {
      setWeatherError('Select a location from the search results to load live weather.')
    }
    api.health().then(() => setApiStatus('Connected')).catch(() => setApiStatus('Unavailable'))
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
  }, [settings.theme])

  useEffect(() => {
    if (page === 'Explainable AI') loadExplanation(input)
  }, [page])

  useEffect(() => {
    if (!profileOpen) return undefined
    const closeOnOutsideClick = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) setProfileOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setProfileOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [profileOpen])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  function updateInput(updater) {
    const updated = typeof updater === 'function' ? updater(input) : updater
    const recommendationChanged = ['soil_type', 'season', 'location', 'latitude', 'longitude', 'temperature', 'humidity', 'rainfall']
      .some(key => updated[key] !== input[key])
    const yieldChanged = recommendationChanged || ['land_area', 'area_unit', 'selected_crop']
      .some(key => updated[key] !== input[key])
    setInput(updated)
    if (recommendationChanged) setRecommendations([])
    if (yieldChanged) {
      setYieldData(null)
      setProfit(null)
      setScenarioResult(null)
      setExplanation(null)
    }
  }

  async function refreshWeather(latitude = input.latitude, longitude = input.longitude) {
    if (latitude == null || longitude == null) {
      setWeather(null)
      setWeatherError('Select a location from the search results to load live weather.')
      return
    }
    setWeatherLoading(true)
    setWeatherError('')
    try {
      const current = await api.getWeather(latitude, longitude)
      setWeather(current)
      updateInput(value => ({ ...value, temperature: current.temperature, humidity: current.humidity, rainfall: current.rainfall }))
    } catch (requestError) {
      setWeather(null)
      setWeatherError(requestError.message)
    } finally {
      setWeatherLoading(false)
    }
  }

  async function searchLocations(query) {
    setWeather(null)
    setWeatherError('Select a location from the search results to load live weather.')
    if (query.trim().length < 2) {
      setLocations([])
      return
    }
    try {
      setLocations(await api.searchLocations(query.trim()))
      setError('')
    } catch (requestError) {
      setLocations([])
      setError(requestError.message)
    }
  }

  function selectLocation(item) {
    const location = `${item.name}${item.admin1 ? `, ${item.admin1}` : ''}`
    updateInput(value => ({ ...value, location, latitude: item.latitude, longitude: item.longitude }))
    setLocations([])
    refreshWeather(item.latitude, item.longitude)
  }

  async function getRecommendations() {
    if (!input.soil_type || !input.season) {
      setError('Choose a soil type and season.')
      return
    }
    if (!Number.isFinite(Number(input.land_area)) || Number(input.land_area) <= 0) {
      setError('Enter a land area greater than zero.')
      return
    }
    if (input.latitude == null || input.longitude == null) {
      setError('Choose a location from the search suggestions before continuing.')
      return
    }
    setLoading(true)
    setError('')
    setRecommendations([])
    setYieldData(null)
    setProfit(null)
    setScenarioResult(null)
    setExplanation(null)
    try {
      let currentWeather = weather
      if (!currentWeather ||
        currentWeather.coordinates.latitude !== input.latitude ||
        currentWeather.coordinates.longitude !== input.longitude) {
        currentWeather = await api.getWeather(input.latitude, input.longitude)
        setWeather(currentWeather)
      }
      const result = await api.recommend({
        ...input,
        temperature: currentWeather.temperature,
        humidity: currentWeather.humidity,
        rainfall: currentWeather.rainfall,
      })
      setRecommendations(result.recommendations)
      setPage('Crop Recommendation')
      if (!input.selected_crop && result.recommendations[0]) {
        setInput(value => ({ ...value, selected_crop: result.recommendations[0].crop }))
      }
      setToast(result.model_status === 'trained' ? 'Recommendations ready' : 'Rule-based demo recommendations ready')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function predictYield(crop = input.selected_crop) {
    if (!crop) {
      setError('Select a crop before predicting yield.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const result = await api.yield({
        ...input, selected_crop: crop, crop,
        temperature: weather?.temperature ?? input.temperature,
        humidity: weather?.humidity ?? input.humidity,
        rainfall: weather?.rainfall ?? input.rainfall,
      })
      setInput(value => ({ ...value, selected_crop: crop }))
      setYieldData(result)
      setProfit(null)
      setScenarioResult(null)
      setExplanation(null)
      setPage('Yield Prediction')
      setToast(result.model_status === 'trained' ? 'Yield prediction ready' : 'Rule-based demo yield estimate ready')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function calculateProfit() {
    if (!yieldData) {
      setError('Predict a yield before calculating profitability.')
      return
    }
    if (profitInputs.selling_price_per_quintal === '' ||
      !Number.isFinite(Number(profitInputs.selling_price_per_quintal)) ||
      Number(profitInputs.selling_price_per_quintal) < 0) {
      setError('Enter a valid local selling price per quintal.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const result = await api.profit(profitPayload(yieldData, input, profitInputs))
      setProfit({ ...result, selling_price_per_quintal: Number(profitInputs.selling_price_per_quintal) })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadExplanation(data = input) {
    try {
      const result = await api.explain({
        ...data,
        temperature: data.temperature ?? weather?.temperature,
        humidity: data.humidity ?? weather?.humidity,
        rainfall: data.rainfall ?? weather?.rainfall,
        selected_crop: data.selected_crop || input.selected_crop || null,
      })
      setExplanation(result)
      setError('')
      return result
    } catch (requestError) {
      setError(requestError.message)
      return null
    }
  }

  async function runWhatIf() {
    if (!yieldData || !input.selected_crop) {
      setError('Run a yield prediction before starting a scenario.')
      return
    }
    const limits = {
      temperature: [-50, 60], humidity: [0, 100], rainfall: [0, 10000],
      land_area: [0.01, 100000], selling_price: [0, 10000000],
    }
    const overrides = {}
    for (const [field, raw] of Object.entries(scenarioInputs)) {
      if (raw === '') continue
      const value = Number(raw)
      const [minimum, maximum] = limits[field]
      if (!Number.isFinite(value) || value < minimum || value > maximum) {
        setError(`Enter a valid ${field.replaceAll('_', ' ')} (${minimum} to ${maximum}).`)
        return
      }
      overrides[field] = value
    }

    const originalCosts = Object.fromEntries(EXPENSE_KEYS.map(key => [key, numberOrZero(profitInputs[key])]))
    const originalPrice = numberOrZero(profitInputs.selling_price_per_quintal)
    const originalRevenue = yieldData.production_kg / 100 * originalPrice
    const originalTotalCost = Object.values(originalCosts).reduce((sum, value) => sum + value, 0)
    const originalProfit = profit?.profit ?? originalRevenue - originalTotalCost
    const acres = input.area_unit === 'acres' ? Number(input.land_area) : Number(input.land_area) * 2.47105
    const scenarioInput = {
      ...input,
      crop: input.selected_crop,
      selected_crop: input.selected_crop,
      area_unit: 'acres',
      land_area: acres,
      temperature: input.temperature ?? weather?.temperature ?? null,
      humidity: input.humidity ?? weather?.humidity ?? null,
      rainfall: input.rainfall ?? weather?.rainfall ?? null,
    }
    const baseline = {
      production_kg: yieldData.production_kg,
      revenue: profit?.revenue ?? originalRevenue,
      total_cost: profit?.total_cost ?? originalTotalCost,
      profit: originalProfit,
      costs: profit?.costs ?? originalCosts,
      selling_price_per_quintal: originalPrice,
    }
    setScenarioLoading(true)
    setError('')
    try {
      const result = await api.whatIf({ yield_input: scenarioInput, original_profit: baseline, overrides })
      setScenarioResult(result)
      setExplanation(result.scenario_explanation)
      setToast('Scenario recalculated from current assumptions')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setScenarioLoading(false)
    }
  }

  async function loadHistory() {
    try {
      setHistory(await api.history())
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function openHistory(id) {
    if (id == null) {
      setSelectedHistory(null)
      return
    }
    try {
      setSelectedHistory(await api.historyDetail(id))
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function deleteHistory(id) {
    if (!window.confirm('Delete this saved analysis?')) return
    try {
      await api.deleteHistory(id)
      setSelectedHistory(null)
      await loadHistory()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function saveSettings(draft) {
    if (!Number.isFinite(Number(draft.defaultLandArea)) || Number(draft.defaultLandArea) <= 0) {
      setError('Default land area must be greater than zero.')
      return false
    }
    let location = draft.defaultLocation.trim()
    let latitude = settings.latitude
    let longitude = settings.longitude
    if (location.toLowerCase() !== settings.defaultLocation.toLowerCase() || latitude == null || longitude == null) {
      try {
        const results = await api.searchLocations(location)
        const selected = results.find(item =>
          `${item.name}, ${item.admin1 || ''}`.toLowerCase() === location.toLowerCase()
        ) || results[0]
        if (!selected) {
          setError('Could not find that default location. Try a more specific name.')
          return false
        }
        location = `${selected.name}${selected.admin1 ? `, ${selected.admin1}` : ''}`
        latitude = selected.latitude
        longitude = selected.longitude
      } catch (requestError) {
        setError(requestError.message)
        return false
      }
    }
    const saved = {
      ...draft, defaultLocation: location, latitude, longitude,
      defaultLandArea: Number(draft.defaultLandArea),
    }
    try {
      localStorage.setItem('agriwise.settings', JSON.stringify(saved))
      setSettings(saved)
      setError('')
      setToast('Preferences saved on this device')
      return true
    } catch (storageError) {
      setError(`Could not save preferences in this browser: ${storageError.message}`)
      return false
    }
  }

  async function saveProfile(draft) {
    if (!draft.displayName.trim() || !Number.isFinite(Number(draft.defaultLandArea)) || Number(draft.defaultLandArea) <= 0) {
      setError('Enter a display name and a default land area greater than zero.')
      return
    }
    const updated = {
      ...draft,
      displayName: draft.displayName.trim(),
      defaultLocation: draft.defaultLocation.trim(),
      defaultLandArea: Number(draft.defaultLandArea),
    }
    const saved = await saveSettings({
      ...settings,
      defaultLocation: updated.defaultLocation,
      defaultLandArea: updated.defaultLandArea,
    })
    if (!saved) return
    try {
      localStorage.setItem('agriwise.profile', JSON.stringify(updated))
      setProfile(updated)
      setProfileDraft(updated)
      setProfileOpen(false)
      setToast('Local demo profile saved')
    } catch (storageError) {
      setError(`Could not save the local demo profile: ${storageError.message}`)
    }
  }

  async function clearProfile() {
    if (!window.confirm('Reset the local demo profile and its default farm details?')) return
    try {
      localStorage.removeItem('agriwise.profile')
      const freshProfile = { ...DEFAULT_PROFILE }
      setProfile(freshProfile)
      setProfileDraft(freshProfile)
      await saveSettings({
        ...settings,
        defaultLocation: DEFAULT_SETTINGS.defaultLocation,
        latitude: DEFAULT_SETTINGS.latitude,
        longitude: DEFAULT_SETTINGS.longitude,
        defaultLandArea: DEFAULT_SETTINGS.defaultLandArea,
      })
      setProfileOpen(false)
      setToast('Local demo profile reset')
    } catch (storageError) {
      setError(`Could not reset the local profile: ${storageError.message}`)
    }
  }

  function resetAnalysis() {
    if (!window.confirm('Clear the current recommendation, yield, profitability inputs, and scenarios? Saved history and preferences will remain.')) return
    const freshInput = inputFromSettings(settings)
    setInput(freshInput)
    setWeather(null)
    setRecommendations([])
    setYieldData(null)
    setProfit(null)
    setProfitInputs(EMPTY_COSTS)
    setExplanation(null)
    setScenarioInputs({ temperature: '', humidity: '', rainfall: '', land_area: '', selling_price: '' })
    setScenarioResult(null)
    setSelectedHistory(null)
    setError('')
    setAnalysisVersion(value => value + 1)
    setPage('Overview')
    if (freshInput.latitude != null && freshInput.longitude != null) {
      refreshWeather(freshInput.latitude, freshInput.longitude)
    } else {
      setWeatherError('Choose the default location from suggestions to load live weather.')
    }
    setToast('Current analysis cleared; saved history and preferences were kept')
  }

  function downloadReport() {
    const report = {
      generated_at: new Date().toISOString(),
      source: 'AgriWise local report',
      inputs: input,
      current_weather: weather,
      recommendations,
      yield_prediction: yieldData,
      profitability: profit ? { ...profit, assumptions: profitInputs } : null,
      scenario: scenarioResult,
      explanation,
    }
    try {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `agriwise-report-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setToast('Report downloaded')
    } catch (downloadError) {
      setError(`Could not download report: ${downloadError.message}`)
    }
  }

  function changeUnits(units) {
    updateInput(value => {
      if (value.area_unit === units) return value
      const area = units === 'hectares' ? Number(value.land_area) * 0.404686 : Number(value.land_area) * 2.47105
      return { ...value, land_area: Number(area.toFixed(3)), area_unit: units }
    })
    setSettings(value => ({ ...value, units }))
  }

  const nav = [
    ['Overview', LayoutDashboard], ['Crop Recommendation', Sprout], ['Yield Prediction', TrendingUp],
    ['Profitability Analysis', IndianRupee], ['Explainable AI', BrainCircuit],
    ['History', HistoryIcon], ['Settings', Settings],
  ]

  return (
    <div className={`app-shell ${settings.theme === 'dark' ? 'theme-dark' : ''}`}>
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Leaf size={22} /></div><div><strong>AgriWise</strong><span>Smart farming</span></div></div>
        <nav>
          {nav.map(([name, Icon]) => <button key={name} aria-label={name} className={page === name ? 'active' : ''} onClick={() => {
            setPage(name)
            if (name === 'History') loadHistory()
          }}>
            <Icon size={19} /><span>{name}</span>
          </button>)}
        </nav>
        <div className="sidebar-foot">Local farming assistant<br /><small>Open-Meteo weather</small></div>
      </aside>

      <main>
        <header className="topbar">
          <div><p className="eyebrow">AGRICULTURAL DECISION SUPPORT</p><h1>{page}</h1></div>
          <div className="top-actions">
            <button className="icon-button" title="Download current report" aria-label="Download current report" onClick={downloadReport}><Download size={18} /></button>
            <button className="icon-button" title="Refresh live weather" aria-label="Refresh live weather" onClick={() => refreshWeather()} disabled={weatherLoading}><RefreshCw size={18} className={weatherLoading ? 'spin' : ''} /></button>
            <div className="profile-wrap" ref={profileRef}>
              <button className="avatar" aria-label="Open local profile" aria-expanded={profileOpen} onClick={() => {
                setProfileDraft(profile)
                setProfileOpen(value => !value)
              }}>{profile.displayName.trim().slice(0, 2).toUpperCase() || 'FV'}</button>
              {profileOpen && <ProfileMenu profileDraft={profileDraft} setProfileDraft={setProfileDraft}
                onSave={saveProfile} onSettings={() => { setProfileOpen(false); setPage('Settings') }}
                onReset={clearProfile} />}
            </div>
          </div>
        </header>

        {error && <div className="alert" role="alert"><AlertCircle size={18} />{error}<button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}

        {page === 'Overview' && <Overview profile={profile} input={input} setInput={updateInput} weather={weather}
          weatherLoading={weatherLoading} weatherError={weatherError} refreshWeather={refreshWeather}
          searchLocations={searchLocations} locations={locations} selectLocation={selectLocation}
          getRecommendations={getRecommendations} loading={loading} recommendations={recommendations}
          yieldData={yieldData} profit={profit} setPage={setPage} />}
        {page === 'Crop Recommendation' && <Recommendation input={input} setInput={updateInput}
          weather={weather} weatherLoading={weatherLoading} weatherError={weatherError}
          refreshWeather={refreshWeather} searchLocations={searchLocations} locations={locations}
          selectLocation={selectLocation} getRecommendations={getRecommendations} loading={loading}
          recommendations={recommendations} selectCrop={predictYield} />}
        {page === 'Yield Prediction' && <YieldPage input={input} setInput={updateInput}
          recommendations={recommendations} yieldData={yieldData} predictYield={predictYield}
          loading={loading} setPage={setPage} />}
        {page === 'Profitability Analysis' && <ProfitPage key={analysisVersion}
          yieldData={yieldData} input={input} profit={profit} profitInputs={profitInputs}
          setProfit={setProfit} setProfitInputs={setProfitInputs} calculate={calculateProfit} loading={loading} />}
        {page === 'Explainable AI' && <ExplainPage key={analysisVersion} input={input}
          explanation={explanation} loadExplanation={loadExplanation} yieldData={yieldData}
          profit={profit} profitInputs={profitInputs} scenarioInputs={scenarioInputs}
          setScenarioInputs={setScenarioInputs} scenarioResult={scenarioResult} setScenarioResult={setScenarioResult}
          scenarioLoading={scenarioLoading} runWhatIf={runWhatIf} />}
        {page === 'History' && <HistoryPage history={history} selectedHistory={selectedHistory}
          openHistory={openHistory} deleteHistory={deleteHistory} loadHistory={loadHistory} />}
        {page === 'Settings' && <SettingsPage key={analysisVersion} settings={settings}
          saveSettings={saveSettings} resetAnalysis={resetAnalysis} weatherStatus={weatherStatus(weather, weatherError, weatherLoading)}
          apiStatus={apiStatus} onThemeChange={theme => setSettings(value => ({ ...value, theme }))}
          onUnitsChange={changeUnits} />}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function numberOrZero(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function profitPayload(yieldData, input, fields) {
  const acres = input.area_unit === 'acres' ? Number(input.land_area) : Number(input.land_area) * 2.47105
  return {
    predicted_production_kg: yieldData.production_kg,
    land_area_acres: acres,
    selling_price_per_quintal: Number(fields.selling_price_per_quintal),
    ...Object.fromEntries(EXPENSE_KEYS.map(key => [key, numberOrZero(fields[key])])),
  }
}

function weatherStatus(weather, error, loading) {
  if (loading) return 'Checking live weather'
  if (weather) return `Connected · Open-Meteo · ${weather.updated_at}`
  return error ? `Unavailable · ${error}` : 'Not checked'
}

function ProfileMenu({ profileDraft, setProfileDraft, onSave, onSettings, onReset }) {
  return <section className="profile-menu" aria-label="Local demo profile">
    <div className="profile-menu-title"><div className="avatar">FV</div><div><b>Local demo profile</b><span>No account authentication</span></div></div>
    <label>Display name<input value={profileDraft.displayName} onChange={event => setProfileDraft(value => ({ ...value, displayName: event.target.value }))} /></label>
    <label>Default location<input value={profileDraft.defaultLocation} onChange={event => setProfileDraft(value => ({ ...value, defaultLocation: event.target.value }))} /></label>
    <label>Default land area<input type="number" min="0.01" step="0.1" value={profileDraft.defaultLandArea} onChange={event => setProfileDraft(value => ({ ...value, defaultLandArea: event.target.value }))} /></label>
    <button className="primary full" onClick={() => onSave(profileDraft)}><Save size={16} />Save local profile</button>
    <button className="profile-link" onClick={onSettings}><Settings size={16} />Settings</button>
    <button className="profile-link destructive" onClick={onReset}><Trash2 size={16} />Reset local profile</button>
  </section>
}

function WeatherCard({ weather, loading, error, refreshWeather }) {
  return <div className="weather-card">
    <div className="weather-head"><span><CloudSun size={20} />Live weather</span><button aria-label="Refresh weather" title="Refresh weather" onClick={refreshWeather} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} /></button></div>
    {loading && <p className="muted">Fetching current weather…</p>}
    {error && <p className="weather-error">{error}</p>}
    {weather && !loading && <>
      <div className="weather-main"><strong>{Math.round(weather.temperature)}°C</strong><span>Temperature</span></div>
      <div className="weather-grid"><div><b>{weather.humidity}%</b><span>Humidity</span></div><div><b>{weather.rainfall ?? 'Unavailable'}{weather.rainfall == null ? '' : ' mm'}</b><span>Rain now</span></div></div>
      <small>Open-Meteo · {weather.updated_at}</small>
    </>}
  </div>
}

function LocationField({ input, setInput, locations, searchLocations, selectLocation }) {
  return <div className="location-wrap">
    <label>Location</label><div className="search-box"><MapPin size={17} /><input value={input.location}
      onChange={event => {
        const location = event.target.value
        setInput(value => ({ ...value, location, latitude: null, longitude: null }))
        searchLocations(location)
      }} placeholder="Search and select a location" /></div>
    {locations.length > 0 && <div className="location-results">{locations.map((item, index) =>
      <button key={`${item.name}-${item.latitude}-${index}`} onClick={() => selectLocation(item)}>
        <b>{item.name}</b><span>{item.admin1 || ''} {item.country || ''}</span>
      </button>)}</div>}
  </div>
}

function Overview(props) {
  const { profile, input, setInput, weather, weatherLoading, weatherError, refreshWeather, searchLocations, locations,
    selectLocation, getRecommendations, loading, recommendations, yieldData, profit, setPage } = props
  return <div className="page overview-page">
    <section className="welcome">
      <div><p>Good day, {profile.displayName}</p><h2>Plan your next crop with confidence</h2><span>Local insights for better seasonal decisions</span></div><Sprout size={80} />
    </section>
    <div className="overview-grid">
      <section className="panel input-panel">
        <div className="panel-title"><div><p>START YOUR ANALYSIS</p><h3>Farm details</h3></div></div>
        <LocationField input={input} setInput={setInput} locations={locations} searchLocations={searchLocations} selectLocation={selectLocation} />
        <FarmFields input={input} setInput={setInput} />
        <button className="primary full" onClick={getRecommendations} disabled={loading}>{loading ? 'Analyzing…' : 'Get crop recommendations'}<ArrowRight size={18} /></button>
      </section>
      <WeatherCard weather={weather} loading={weatherLoading} error={weatherError} refreshWeather={() => refreshWeather()} />
    </div>
    <section className="summary-strip">
      <SummaryItem icon={<Sprout />} label="Latest recommendation" value={recommendations[0]?.crop || 'Not analyzed'} color="green" />
      <SummaryItem icon={<TrendingUp />} label="Predicted yield" value={yieldData ? `${yieldData.production_kg.toLocaleString()} kg` : 'Not predicted'} color="amber" />
      <SummaryItem icon={<IndianRupee />} label="Estimated profit" value={profit ? `₹${profit.profit.toLocaleString()}` : 'Not calculated'} color="blue" />
    </section>
    <QuickActions setPage={setPage} />
  </div>
}

function FarmFields({ input, setInput, includeCrop = false }) {
  return <div className="form-grid">
    <label>Soil type<select value={input.soil_type} onChange={event => setInput(value => ({ ...value, soil_type: event.target.value }))}>{SOILS.map(soil => <option key={soil}>{soil}</option>)}</select></label>
    <label>Season<select value={input.season} onChange={event => setInput(value => ({ ...value, season: event.target.value }))}><option>Kharif</option><option>Rabi</option><option>Zaid</option></select></label>
    {includeCrop && <label>Selected crop <small>(optional)</small><select value={input.selected_crop} onChange={event => setInput(value => ({ ...value, selected_crop: event.target.value }))}><option value="">Auto recommend</option>{CROPS.map(crop => <option key={crop}>{crop}</option>)}</select></label>}
    <label>Land area<div className="area-input"><input aria-label={`Land area ${input.area_unit}`} type="number" min="0.01" step="0.1" value={input.land_area}
      onChange={event => setInput(value => ({ ...value, land_area: event.target.value === '' ? '' : Number(event.target.value) }))} />
      <select aria-label="Area unit" value={input.area_unit} onChange={event => setInput(value => {
        const unit = event.target.value
        if (unit === value.area_unit) return value
        const area = unit === 'hectares' ? Number(value.land_area) * 0.404686 : Number(value.land_area) * 2.47105
        return { ...value, land_area: Number(area.toFixed(3)), area_unit: unit }
      })}><option>acres</option><option>hectares</option></select></div></label>
  </div>
}

function SummaryItem({ icon, label, value, color }) {
  return <div className="summary-item"><div className={`summary-icon ${color}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong></div></div>
}

function QuickActions({ setPage }) {
  const actions = [
    ['Crop Recommendation', 'Find suitable crops', Sprout], ['Yield Prediction', 'Estimate production', TrendingUp],
    ['Profitability Analysis', 'Review revenue & cost', IndianRupee], ['Explainable AI', 'Understand decisions', BrainCircuit],
  ]
  return <section><div className="section-heading"><h3>Quick access</h3></div><div className="quick-grid">{actions.map(([name, description, Icon]) =>
    <button key={name} onClick={() => setPage(name)}><span className="quick-icon"><Icon size={20} /></span><div><b>{name}</b><small>{description}</small></div><ChevronRight size={18} /></button>)}</div></section>
}

function Recommendation(props) {
  const { input, setInput, weather, weatherLoading, weatherError, refreshWeather, searchLocations, locations,
    selectLocation, getRecommendations, loading, recommendations, selectCrop } = props
  return <div className="page">
    <div className="page-layout">
      <section className="panel"><div className="panel-title"><div><p>FARMER INPUT</p><h3>Crop requirements</h3></div></div>
        <LocationField input={input} setInput={setInput} locations={locations} searchLocations={searchLocations} selectLocation={selectLocation} />
        <FarmFields input={input} setInput={setInput} includeCrop />
        <button className="primary full" onClick={getRecommendations} disabled={loading}>{loading ? 'Analyzing…' : 'Get crop recommendations'}<ArrowRight size={18} /></button>
      </section>
      <WeatherCard weather={weather} loading={weatherLoading} error={weatherError} refreshWeather={() => refreshWeather()} />
    </div>
    <section className="recommendations">
      <div className="section-heading"><div><p>TOP MATCHES</p><h3>Recommended crops</h3></div>{recommendations[0]?.demo && <span className="badge amber">Demonstration mode</span>}</div>
      {recommendations.length === 0 ? <div className="empty-state"><Sprout /><h3>Start a crop recommendation</h3><p>Complete farm details and view ranked crops here.</p></div> :
        <div className="crop-grid">{recommendations.map((item, index) => <article className="crop-card" key={item.crop}>
          <div className="crop-art">{['🌾', '🌽', '🌿', '🌾', '🌾', '🥜', '🌱', '🎋', '🫘', '🫛'][CROPS.indexOf(item.crop)] || '🌱'}<span>#{index + 1}</span></div>
          <div className="crop-body"><h3>{item.crop}</h3><div className="score"><b>{item.score}</b><span>/100 {item.demo ? 'rule score' : 'model probability'}</span></div>
            <p>{item.demo ? 'Demonstration rule score only; verify local agronomic advice before planting.' : 'Ranked by the loaded crop recommendation model.'}</p>
            <button onClick={() => selectCrop(item.crop)}>Select and predict yield<ChevronRight size={16} /></button>
          </div>
        </article>)}</div>}
    </section>
  </div>
}

function YieldPage({ input, setInput, recommendations, yieldData, predictYield, loading, setPage }) {
  const chartData = recommendations.slice(0, 5).map(item => ({ crop: item.crop, score: item.score }))
  return <div className="page">
    <div className="yield-layout">
      <section className="panel"><div className="panel-title"><div><p>CROP SELECTION</p><h3>Yield prediction</h3></div></div>
        <label>Selected crop<select value={input.selected_crop} onChange={event => setInput(value => ({ ...value, selected_crop: event.target.value }))}><option value="">Choose crop</option>{CROPS.map(crop => <option key={crop}>{crop}</option>)}</select></label>
        <div className="detail-list">
          <div><MapPin /><span>Location<b>{input.location}</b></span></div><div><Leaf /><span>Soil<b>{input.soil_type}</b></span></div>
          <div><CalendarDays /><span>Season<b>{input.season}</b></span></div><div><Ruler /><span>Land area<b>{input.land_area} {input.area_unit}</b></span></div>
        </div>
        <button className="primary full" onClick={() => predictYield(input.selected_crop)} disabled={loading || !input.selected_crop}>{loading ? 'Predicting…' : 'Predict yield'}<TrendingUp size={18} /></button>
      </section>
      <section className="panel results-panel">
        {yieldData ? <>
          {yieldData.model_status === 'demonstration only' && <span className="badge amber">Demonstration estimate · {yieldData.model_name}</span>}
          <div className="result-hero"><div><span>Predicted production</span><strong>{yieldData.production_kg.toLocaleString()} <small>kg</small></strong></div><TrendingUp size={42} /></div>
          <div className="metric-row"><div><span>Land area</span><b>{yieldData.land_area_acres} acres</b></div><div><span>Expected yield</span><b>{yieldData.per_acre_kg.toLocaleString()} kg/acre</b></div></div>
          <p className="note">{yieldData.note}</p>
        </> : <div className="empty-state"><TrendingUp /><h3>Waiting for prediction</h3><p>Select a crop and run the yield model.</p></div>}
      </section>
    </div>
    <section className="panel chart-panel"><div className="section-heading"><div><p>RECOMMENDATION SCORES</p><h3>Top crop matches</h3></div></div>
      {chartData.length ? <><div className="chart"><ResponsiveContainer><BarChart data={chartData}><XAxis dataKey="crop" /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="score" fill="#2d8051" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
        <p className="muted">This chart compares the crop recommendation scores; it is not a yield comparison.</p></> : <p className="muted">Run crop recommendations to compare their actual returned scores.</p>}
    </section>
    {yieldData && <button className="primary" onClick={() => setPage('Profitability Analysis')}>Continue to profitability<ArrowRight size={18} /></button>}
  </div>
}

function ProfitPage({ yieldData, input, profit, profitInputs, setProfit, setProfitInputs, calculate, loading }) {
  const fields = [['selling_price_per_quintal', 'Selling price per quintal'], ['seeds', 'Seeds'], ['fertilizers', 'Fertilizers'], ['labour', 'Labour'], ['irrigation', 'Irrigation'], ['pesticides', 'Pesticides'], ['machinery', 'Machinery'], ['transportation', 'Transportation'], ['other', 'Other expenses']]
  const pieData = profit ? Object.entries(profit.costs).map(([name, value]) => ({ name: valueName(name), value })).filter(item => item.value > 0) : []
  return <div className="page">
    {!yieldData && <div className="alert"><AlertCircle />Predict a crop yield before calculating profitability.</div>}
    <div className="profit-layout">
      <section className="panel"><div className="panel-title"><div><p>FINANCIAL ASSUMPTIONS</p><h3>Enter market & cost inputs</h3></div></div>
        <div className="form-grid">{fields.map(([key, label]) => <label key={key}>{label}<div className="currency-input"><span>₹</span><input type="number" min="0" step="any" value={profitInputs[key]} placeholder={key === 'selling_price_per_quintal' ? 'Required' : '0'}
          onChange={event => {
            setProfitInputs(value => ({ ...value, [key]: event.target.value }))
            setProfit(null)
          }} /></div></label>)}</div>
        <p className="market-note">Selling price is required and user-entered. Blank expense inputs are treated as ₹0; enter your actual costs.</p>
        <button className="primary full" onClick={calculate} disabled={!yieldData || loading}>{loading ? 'Calculating…' : 'Calculate profitability'}<IndianRupee size={18} /></button>
      </section>
      <section className="profit-results">
        {profit ? <>
          <div className="finance-cards"><Finance label="Expected revenue" value={profit.revenue} icon={IndianRupee} className="green" /><Finance label="Total expenses" value={profit.total_cost} icon={IndianRupee} className="amber" /><Finance label="Estimated profit" value={profit.profit} icon={TrendingUp} className={profit.profit >= 0 ? 'blue' : 'red'} /><Finance label="Profit per acre" value={profit.profit_per_acre} icon={Ruler} className="purple" /></div>
          <section className="panel chart-panel"><div className="section-heading"><h3>Revenue vs expenses</h3></div><div className="chart"><ResponsiveContainer><BarChart data={[{ name: 'Analysis', Revenue: profit.revenue, Expenses: profit.total_cost }]}><XAxis dataKey="name" /><YAxis /><Tooltip /><Legend /><Bar dataKey="Revenue" fill="#257a49" /><Bar dataKey="Expenses" fill="#edb45a" /></BarChart></ResponsiveContainer></div></section>
          <section className="panel chart-panel"><div className="section-heading"><h3>Cost breakdown</h3></div>{pieData.length ? <div className="chart"><ResponsiveContainer><PieChart><Pie data={pieData} dataKey="value" nameKey="name" outerRadius={90}>{pieData.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></div> : <p className="muted">Enter expenses to view the breakdown.</p>}</section>
          <div className="summary-box"><b>{profit.summary}</b><span>Profit margin: {profit.profit_margin}% · {input.selected_crop || 'Selected crop'}</span></div>
        </> : <div className="empty-state"><IndianRupee /><h3>Enter financial assumptions</h3><p>Revenue and profit update when you calculate using your entered price and costs.</p></div>}
      </section>
    </div>
  </div>
}

function valueName(value) {
  return value[0].toUpperCase() + value.slice(1)
}

function Finance({ label, value, icon: Icon, className }) {
  return <div className="finance-card"><div className={`finance-icon ${className}`}><Icon /></div><div><span>{label}</span><strong>₹{Math.round(value).toLocaleString()}</strong></div></div>
}

function ExplainPage({ input, explanation, loadExplanation, yieldData, scenarioInputs, setScenarioInputs, scenarioResult, setScenarioResult, scenarioLoading, runWhatIf }) {
  const [explanationLoading, setExplanationLoading] = useState(false)
  async function refreshExplanation() {
    setExplanationLoading(true)
    try { await loadExplanation(input) } finally { setExplanationLoading(false) }
  }
  const allExplanations = explanation?.explanations || []
  const limits = {
    temperature: { min: -50, max: 60, step: 0.1, label: 'Temperature (°C)' },
    humidity: { min: 0, max: 100, step: 1, label: 'Humidity (%)' },
    rainfall: { min: 0, max: 10000, step: 0.1, label: 'Rainfall (mm)' },
    land_area: { min: 0.01, max: 100000, step: 0.1, label: 'Land area (acres)' },
    selling_price: { min: 0, max: 10000000, step: 1, label: 'Selling price per quintal (₹)' },
  }
  return <div className="page explain-layout">
    <section className="panel"><div className="panel-title"><div><p>MODEL EXPLANATION</p><h3>Feature influence</h3></div><button className="secondary" onClick={refreshExplanation} disabled={explanationLoading}><RefreshCw size={16} className={explanationLoading ? 'spin' : ''} />Refresh explanation</button></div>
      {!allExplanations.length ? <div className="empty-state"><BrainCircuit /><h3>{explanationLoading ? 'Loading explanation…' : 'No explanation available'}</h3></div> :
        allExplanations.map(item => <ExplanationCard key={item.target} item={item} />)}
      <p className="muted">SHAP values appear only when trained compatible models and the SHAP package are available. Rule-based values are labelled separately and are not SHAP.</p>
    </section>
    <section className="panel"><div className="panel-title"><div><p>SIMULATION</p><h3>What-if analysis</h3></div><FlaskConical size={20} /></div>
      {!yieldData && <p className="muted">Predict yield before running a scenario.</p>}
      <div className="form-grid">{Object.entries(limits).map(([key, field]) => <label key={key}>{field.label}<input aria-label={field.label} type="number" min={field.min} max={field.max} step={field.step}
        value={scenarioInputs[key]} placeholder="Leave unchanged" onChange={event => {
          setScenarioInputs(value => ({ ...value, [key]: event.target.value }))
          setScenarioResult(null)
        }} /></label>)}</div>
      <p className="market-note">An empty field keeps the original value. Temperature, humidity, rainfall, land area, and selling price are applied to the backend recalculation.</p>
      <button className="primary full" onClick={runWhatIf} disabled={!yieldData || scenarioLoading}>{scenarioLoading ? 'Recalculating…' : 'Run scenario'}<ArrowRight size={18} /></button>
      {scenarioResult && <ScenarioResults result={scenarioResult} />}
    </section>
  </div>
}

function ExplanationCard({ item }) {
  const features = item.features || []
  const chartData = features.filter(feature => feature.contribution != null).map(feature => ({
    feature: feature.feature,
    contribution: feature.contribution,
    fill: feature.contribution >= 0 ? '#257a49' : '#c75d4b',
  }))
  return <article className="explanation-card">
    <div className="section-heading"><h4>{item.target}</h4><span className={`badge ${item.shap_available ? '' : 'amber'}`}>{item.explanation_method}</span></div>
    <div className="model-facts">
      <span>Model <b>{item.model_name}</b></span><span>Loaded <b>{item.trained_model_loaded ? 'Yes' : 'No'}</b></span>
      <span>Prediction <b>{item.prediction_status}</b></span><span>Target <b>{item.target_crop || 'Not selected'}</b></span>
    </div>
    {chartData.length > 0 && <div className="chart small-chart"><ResponsiveContainer><BarChart data={chartData} layout="vertical">
      <XAxis type="number" /><YAxis type="category" dataKey="feature" width={100} /><Tooltip />
      <Bar dataKey="contribution" name={item.shap_available ? 'SHAP contribution' : 'Rule score points'} fill="#5f9669" />
    </BarChart></ResponsiveContainer></div>}
    {features.length > 0 && <div className="feature-list">{features.map(feature => <div key={feature.feature}>
      <b>{feature.feature}</b><span>{feature.value == null ? 'Not available' : String(feature.value)}</span>
      <span>{feature.used === false ? 'Not used by this rule' : feature.factor != null ? `×${feature.factor}` : feature.contribution == null ? feature.direction : `${feature.contribution > 0 ? '+' : ''}${feature.contribution} ${item.shap_available ? 'SHAP' : 'rule points'}`}</span>
      <small>{feature.reason || feature.direction}</small>
    </div>)}</div>}
    <p>{item.message}</p><small className="muted">{item.limitations}</small>
  </article>
}

function ScenarioResults({ result }) {
  const yieldComparison = [
    { name: 'Production (kg)', Original: result.original_yield_kg, Scenario: result.new_yield.production_kg },
  ]
  const financialComparison = [
    { name: 'Revenue (₹)', Original: result.original_profit.revenue, Scenario: result.new_revenue },
    { name: 'Expenses (₹)', Original: result.original_profit.total_cost, Scenario: result.new_total_cost },
    { name: 'Profit (₹)', Original: result.original_profit.profit, Scenario: result.new_profit },
  ]
  return <div className="scenario-results">
    <div className="section-heading"><div><p>SIMULATED SCENARIO</p><h4>Original vs updated estimate</h4></div><span className="badge amber">Not observed outcome</span></div>
    <div className="scenario-charts">
      <div><b>Production (kg)</b><div className="chart scenario-chart"><ResponsiveContainer><BarChart data={yieldComparison}><XAxis dataKey="name" /><YAxis /><Tooltip /><Legend /><Bar dataKey="Original" fill="#9ba89e" /><Bar dataKey="Scenario" fill="#257a49" /></BarChart></ResponsiveContainer></div></div>
      <div><b>Financials (₹)</b><div className="chart scenario-chart"><ResponsiveContainer><BarChart data={financialComparison}><XAxis dataKey="name" /><YAxis /><Tooltip /><Legend /><Bar dataKey="Original" fill="#9ba89e" /><Bar dataKey="Scenario" fill="#257a49" /></BarChart></ResponsiveContainer></div></div>
    </div>
    <div className="metric-row"><div><span>Yield change</span><b>{result.yield_change_kg > 0 ? '+' : ''}{result.yield_change_kg.toLocaleString()} kg</b></div><div><span>Profit change</span><b>₹{result.profit_change.toLocaleString()}</b></div></div>
    <div className="metric-row"><div><span>New revenue</span><b>₹{result.new_revenue.toLocaleString()}</b></div><div><span>New expenses</span><b>₹{result.new_total_cost.toLocaleString()}</b></div></div>
    {result.new_yield.model_status === 'demonstration only' && <p className="muted">The yield comparison uses the demonstration rule, not a trained yield model.</p>}
  </div>
}

function HistoryPage({ history, selectedHistory, openHistory, deleteHistory, loadHistory }) {
  useEffect(() => { loadHistory() }, [])
  return <div className="page"><section className="panel"><div className="panel-title"><div><p>SAVED ANALYSES</p><h3>Prediction history</h3></div><button className="secondary" onClick={loadHistory}><RefreshCw size={16} />Refresh</button></div>
    {history.length === 0 ? <div className="empty-state"><HistoryIcon /><h3>No saved analyses</h3><p>Recommendations and yield predictions appear here.</p></div> :
      <div className="history-list">{history.map(item => <article key={item.id}>
        <div className="history-main"><span className="history-icon"><Sprout /></span><div><b>{item.selected_crop || 'Crop analysis'}</b><span>{item.location} · {item.season}</span></div></div>
        <div className="history-meta"><span>{item.yield ? `${item.yield.production_kg.toLocaleString()} kg yield` : item.soil_type}</span><small>{new Date(item.created_at).toLocaleString()}</small></div>
        <button className="secondary" onClick={() => openHistory(item.id)}>Open</button>
        <button className="delete-button" title="Delete saved analysis" aria-label={`Delete saved analysis ${item.id}`} onClick={() => deleteHistory(item.id)}><Trash2 size={17} /></button>
      </article>)}</div>}
    {selectedHistory && <div className="history-detail"><div className="panel-title"><h3>Saved analysis #{selectedHistory.id}</h3><button className="secondary" onClick={() => openHistory(null)}>Close</button></div><pre>{JSON.stringify(selectedHistory, null, 2)}</pre></div>}
  </section></div>
}

function SettingsPage({ settings, saveSettings, resetAnalysis, weatherStatus: weatherConnection, apiStatus, onThemeChange, onUnitsChange }) {
  const [draft, setDraft] = useState(settings)
  const [saving, setSaving] = useState(false)
  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    try { await saveSettings(draft) } finally { setSaving(false) }
  }
  return <div className="page"><form className="panel settings-panel" onSubmit={submit}>
    <div className="panel-title"><div><p>APPLICATION PREFERENCES</p><h3>Settings</h3></div></div>
    <div className="form-grid">
      <label>Theme<select value={draft.theme} onChange={event => {
        const theme = event.target.value
        setDraft(value => ({ ...value, theme }))
        onThemeChange(theme)
      }}><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <label>Area units<select value={draft.units} onChange={event => {
        const units = event.target.value
        const area = units === 'hectares' ? Number(draft.defaultLandArea) * 0.404686 : Number(draft.defaultLandArea) * 2.47105
        setDraft(value => ({ ...value, units, defaultLandArea: Number(area.toFixed(3)) }))
        onUnitsChange(units)
      }}><option value="acres">Acres</option><option value="hectares">Hectares</option></select></label>
      <label>Temperature unit<input value="Celsius (°C)" readOnly aria-readonly="true" /></label>
      <label>Default farming location<input value={draft.defaultLocation} onChange={event => setDraft(value => ({ ...value, defaultLocation: event.target.value }))} /></label>
      <label>Default land area ({draft.units})<input type="number" min="0.1" step="0.1" value={draft.defaultLandArea} onChange={event => setDraft(value => ({ ...value, defaultLandArea: event.target.value }))} /></label>
    </div>
    <div className="setting-row"><div><b>Notifications</b><span>Browser notifications are not implemented in this local demo.</span></div><span className="badge amber">Unavailable</span></div>
    <button className="primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save preferences'}<Save size={17} /></button>
    <div className="setting-row"><div><b>Reset current analysis</b><span>Clears current recommendations, yield, profitability inputs, and scenarios. Saved history and preferences stay.</span></div><button className="secondary" type="button" onClick={resetAnalysis}>Reset analysis<RefreshCw size={16} /></button></div>
    <div className="setting-row"><div><b>Backend API</b><span>Service health: {apiStatus}</span></div><span className={`badge ${apiStatus === 'Connected' ? '' : 'amber'}`}>{apiStatus}</span></div>
    <div className="setting-row"><div><b>Live weather</b><span>Provider: Open-Meteo. Status reflects the latest live weather request.</span></div><span className={`badge ${weatherConnection.startsWith('Connected') ? '' : 'amber'}`}>{weatherConnection}</span></div>
    <div className="setting-row"><div><b>Market prices</b><span>Manually entered by the farmer; no market feed is connected.</span></div><span className="badge amber">User-entered</span></div>
  </form></div>
}

export default App
