const API = '/api'

async function request(path, options) {
  const response = await fetch(`${API}${path}`, options)
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail || `Request failed (${response.status})`)
  }
  return response.json()
}

export const api = {
  health: () => request('/health'),
  searchLocations: (q) => request(`/locations?q=${encodeURIComponent(q)}`),
  getWeather: (latitude, longitude) => request(`/weather?latitude=${latitude}&longitude=${longitude}`),
  recommend: (data) => request('/recommend-crops', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) }),
  yield: (data) => request('/predict-yield', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) }),
  profit: (data) => request('/analyze-profit', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) }),
  explain: (data) => request('/explain-prediction', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) }),
  whatIf: (data) => request('/what-if-analysis', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) }),
  history: () => request('/history'),
  historyDetail: (id) => request(`/history/${id}`),
  deleteHistory: (id) => request(`/history/${id}`, {method:'DELETE'})
}
