"use strict";

const ui = {};
for (const id of ["search-form", "city-input", "search-button", "message", "results-section", "city-results", "weather-section", "current-card", "city-name", "city-location", "current-icon", "current-temperature", "current-description", "apparent-temperature", "humidity", "wind-speed", "forecast", "cache-status", "unit-button", "recent-section", "recent-cities"]) {
  ui[id] = document.getElementById(id);
}

const CACHE_TIME = 30 * 60 * 1000;
const state = { busy: false, cities: [], city: null, weather: null, cache: null };
const numberFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
state.unit = readStorage("temperature-unit") === "F" ? "F" : "C";
state.recent = readRecent();

// Treat unavailable storage and broken JSON as a missing saved value.
function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

// Storage failures must not stop successful weather requests from being displayed.
function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Both Persian and English searches share the same coordinate-based cache entry.
function weatherKey(city) {
  return `weather:${city.latitude},${city.longitude}`;
}

// Restore up to five distinct, valid recent cities in their saved visiting order.
function readRecent() {
  const saved = readStorage("recent-cities");
  const cities = [];
  const keys = new Set();
  if (!Array.isArray(saved)) return cities;
  for (const city of saved) {
    if (!validCity(city) || keys.has(weatherKey(city))) continue;
    cities.push(city);
    keys.add(weatherKey(city));
    if (cities.length === 5) break;
  }
  return cities;
}

// Move a successfully viewed city to the front, keeping only the latest five.
function rememberCity(city) {
  const cities = [{
    name: city.name,
    admin1: city.admin1,
    country: city.country,
    latitude: city.latitude,
    longitude: city.longitude
  }];
  for (const recent of state.recent) {
    if (weatherKey(recent) !== weatherKey(city) && cities.length < 5) cities.push(recent);
  }
  state.recent = cities;
  writeStorage("recent-cities", cities);
  renderRecent();
}

// Place recent-city buttons directly below the form, including full location labels.
function renderRecent() {
  ui["recent-cities"].replaceChildren();
  for (let i = 0; i < state.recent.length; i++) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.recent = i;
    button.textContent = cityLabel(state.recent[i]);
    button.disabled = state.busy;
    ui["recent-cities"].append(button);
  }
  ui["recent-section"].hidden = state.recent.length === 0;
}

// Recent cities already contain coordinates, so selecting one skips geocoding.
async function chooseRecent(event) {
  const button = event.target.closest("button[data-recent]");
  if (!button || state.busy) return;
  const city = state.recent[Number(button.dataset.recent)];
  setBusy(true);
  ui["city-input"].value = city.name;
  try {
    await loadWeather(city);
  } catch (error) {
    showMessage(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

// Ignore corrupt, incomplete, or future-dated cache entries before using them.
function readCache(city) {
  const cached = readStorage(weatherKey(city));
  if (!cached || !Number.isFinite(cached.savedAt) || cached.savedAt < 0 ||
      cached.savedAt > Date.now() || !validWeather(cached.data)) return null;
  return cached;
}

// Show validation, progress, and errors inside the page.
function showMessage(text, kind = "") {
  ui.message.textContent = text;
  ui.message.className = kind ? `message ${kind}` : "message";
}

// Lock search and city choices until the active request has finished.
function setBusy(busy) {
  state.busy = busy;
  ui["search-button"].disabled = busy;
  ui["city-input"].disabled = busy;
  ui["search-button"].textContent = busy ? "در حال دریافت…" : "جستجو";
  ui["search-form"].setAttribute("aria-busy", String(busy));
  for (const button of document.querySelectorAll("#city-results button, #recent-cities button")) {
    button.disabled = busy;
  }
}

// Fetch JSON with a timeout and reject unsuccessful HTTP or API responses.
async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(function cancelRequest() {
    // Stop stalled requests so the controls do not stay locked indefinitely.
    controller.abort();
  }, 15000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`سرویس در دسترس نیست (خطای ${numberFormat.format(response.status)}). دوباره تلاش کنید.`);
    }
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data) || data.error) {
      throw new Error("پاسخ سرویس معتبر نیست. دوباره تلاش کنید.");
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// Accept only locations with a name and usable geographical coordinates.
function validCity(city) {
  return city && typeof city.name === "string" && city.name.trim() !== "" &&
    Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
    Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
}

// Include province and country to distinguish cities that have the same name.
function cityLabel(city) {
  return `${city.name}، ${city.admin1 || "استان نامشخص"}، ${city.country || "کشور نامشخص"}`;
}

// Present multiple geocoding matches as ordinary buttons, without inserting API HTML.
function renderCities() {
  ui["city-results"].replaceChildren();
  for (let i = 0; i < state.cities.length; i++) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.city = i;
    button.textContent = cityLabel(state.cities[i]);
    item.append(button);
    ui["city-results"].append(item);
  }
  ui["results-section"].hidden = false;
}

// Handle both the search button and Enter without reloading the document.
async function searchCities(event) {
  event.preventDefault();
  if (state.busy) return;
  const query = ui["city-input"].value.trim();
  ui["results-section"].hidden = true;
  ui["weather-section"].hidden = true;
  if (!query) {
    showMessage("نام شهر را وارد کنید.", "error");
    ui["city-input"].focus();
    return;
  }
  setBusy(true);
  showMessage("در حال جستجوی شهر…");
  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.search = new URLSearchParams({ name: query, count: "5", language: "fa" });
    const data = await getJson(url);
    if (data.results !== undefined && !Array.isArray(data.results)) {
      throw new Error("پاسخ جستجوی شهر معتبر نیست. دوباره تلاش کنید.");
    }
    state.cities = data.results || [];
    for (const city of state.cities) {
      if (!validCity(city)) throw new Error("اطلاعات شهر کامل نیست. دوباره تلاش کنید.");
    }
    if (state.cities.length === 0) {
      showMessage("شهری با این نام پیدا نشد", "error");
    } else if (state.cities.length === 1) {
      await loadWeather(state.cities[0]);
    } else {
      renderCities();
      showMessage("چند شهر پیدا شد؛ شهر مورد نظر را انتخاب کنید.");
    }
  } catch (error) {
    showMessage(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

// Turn network, timeout, and invalid-JSON errors into readable Persian messages.
function errorMessage(error) {
  if (error.name === "AbortError") return "دریافت پاسخ بیش از حد طول کشید. دوباره تلاش کنید.";
  if (error instanceof TypeError) return "ارتباط با سرویس برقرار نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید.";
  if (error instanceof SyntaxError) return "پاسخ سرویس خوانا نیست. دوباره تلاش کنید.";
  return error.message || "دریافت اطلاعات ممکن نشد. دوباره تلاش کنید.";
}

// Retrieve weather for a selected result while guarding against repeated clicks.
async function chooseCity(event) {
  const button = event.target.closest("button[data-city]");
  if (!button || state.busy) return;
  setBusy(true);
  try {
    await loadWeather(state.cities[Number(button.dataset.city)]);
  } catch (error) {
    showMessage(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

// Reuse fresh weather, refresh expired entries, and fall back to this city's stale data.
async function loadWeather(city) {
  ui["results-section"].hidden = true;
  ui["weather-section"].hidden = true;
  showMessage(`در حال دریافت هوای ${city.name}…`);
  const cached = readCache(city);
  if (cached && Date.now() - cached.savedAt < CACHE_TIME) {
    showWeather(city, cached.data, cached.savedAt, "cache");
    showMessage(`هوای ${city.name} از حافظهٔ موقت نمایش داده شد.`);
    return;
  }
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh"
  });
  try {
    const data = await getJson(url);
    if (!validWeather(data)) throw new Error("اطلاعات هوا کامل یا معتبر نیست. دوباره تلاش کنید.");
    const savedAt = Date.now();
    const saved = writeStorage(weatherKey(city), { savedAt, data });
    showWeather(city, data, savedAt, "network");
    showMessage(saved ? `هوای ${city.name} نمایش داده شد.` : "هوا نمایش داده شد، اما ذخیره در مرورگر ممکن نشد.", saved ? "" : "warning");
  } catch (error) {
    if (!cached) throw error;
    showWeather(city, cached.data, cached.savedAt, "stale");
    showMessage(`${errorMessage(error)} دادهٔ قدیمیِ ${city.name} نمایش داده می‌شود.`, "warning");
  }
}

// Record the displayed data and source before rendering the current and daily cards.
function showWeather(city, data, savedAt, source) {
  state.city = city;
  state.weather = data;
  state.cache = { savedAt, source };
  renderWeather();
  rememberCity(city);
  ui["weather-section"].hidden = false;
}

// Identify cached and outdated readings and show their age in minutes.
function renderCacheStatus() {
  const age = Math.floor((Date.now() - state.cache.savedAt) / 60000);
  const source = state.cache.source === "stale" ? "دادهٔ قدیمی از حافظهٔ موقت" :
    state.cache.source === "cache" ? "از حافظهٔ موقت" : "دادهٔ تازه از سرویس هواشناسی";
  ui["cache-status"].textContent = `${source} · دریافت ${numberFormat.format(age)} دقیقه پیش`;
  ui["cache-status"].classList.toggle("stale", state.cache.source === "stale");
}

// Reject missing or unusable readings before they reach the interface or cache.
function validWeather(data) {
  if (!data || !data.current || !data.daily) return false;
  for (const field of ["temperature_2m", "apparent_temperature", "relative_humidity_2m", "wind_speed_10m", "weather_code", "is_day"]) {
    if (!Number.isFinite(data.current[field])) return false;
  }
  if (![0, 1].includes(data.current.is_day)) return false;
  for (const field of ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "time"]) {
    const values = data.daily[field];
    if (!Array.isArray(values) || values.length < 7) return false;
    for (let i = 0; i < 7; i++) {
      if (field === "time") {
        if (typeof values[i] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(values[i]) || Number.isNaN(Date.parse(values[i]))) return false;
      } else if (!Number.isFinite(values[i])) {
        return false;
      }
    }
  }
  return true;
}

// Share the PDF's complete weather-code mapping between current and daily cards.
function getWeather(code) {
  switch (code) {
    case 0: return { text: "صاف", icon: "☀️" };
    case 1: case 2: return { text: "کمی ابری", icon: "🌤️" };
    case 3: return { text: "ابری", icon: "☁️" };
    case 45: case 48: return { text: "مه", icon: "🌫️" };
    case 51: case 53: case 55: case 56: case 57: return { text: "نم‌نم باران", icon: "🌦️" };
    case 61: case 63: case 65: case 66: case 67: return { text: "باران", icon: "🌧️" };
    case 71: case 73: case 75: case 77: return { text: "برف", icon: "❄️" };
    case 80: case 81: case 82: return { text: "رگبار باران", icon: "🌧️" };
    case 85: case 86: return { text: "رگبار برف", icon: "🌨️" };
    case 95: case 96: case 99: return { text: "رعد و برق", icon: "⛈️" };
    default: return { text: "نامشخص", icon: "❔" };
  }
}

// Convert the original Celsius readings locally without rounding the stored data.
function temperature(value) {
  const converted = state.unit === "F" ? value * 9 / 5 + 32 : value;
  return `${numberFormat.format(converted)} °${state.unit}`;
}

// Describe the next unit action in Persian and expose the selected unit accessibly.
function renderUnitButton() {
  ui["unit-button"].textContent = state.unit === "C" ? "نمایش به فارنهایت" : "نمایش به سلسیوس";
  ui["unit-button"].setAttribute("aria-label", state.unit === "C" ? "یکای فعلی سلسیوس؛ نمایش به فارنهایت" : "یکای فعلی فارنهایت؛ نمایش به سلسیوس");
}

// Persist the selected unit and redraw every temperature using the existing response.
function toggleUnit() {
  state.unit = state.unit === "C" ? "F" : "C";
  const saved = writeStorage("temperature-unit", state.unit);
  renderUnitButton();
  if (state.weather) renderWeather();
  if (!saved) showMessage("یکا تغییر کرد، اما ذخیرهٔ انتخاب در مرورگر ممکن نشد.", "warning");
}

// Fill the current card and apply day/night appearance only through its CSS class.
function renderWeather() {
  const current = state.weather.current;
  const weather = getWeather(current.weather_code);
  ui["city-name"].textContent = state.city.name;
  ui["city-location"].textContent = `${state.city.admin1 || "استان نامشخص"}، ${state.city.country || "کشور نامشخص"}`;
  ui["current-card"].classList.toggle("night", current.is_day === 0);
  ui["current-icon"].textContent = current.is_day === 0 && current.weather_code === 0 ? "🌙" : weather.icon;
  ui["current-description"].textContent = weather.text;
  ui["current-temperature"].textContent = temperature(current.temperature_2m);
  ui["apparent-temperature"].textContent = temperature(current.apparent_temperature);
  ui.humidity.textContent = `${numberFormat.format(current.relative_humidity_2m)}٪`;
  ui["wind-speed"].textContent = `${numberFormat.format(current.wind_speed_10m)} km/h`;
  renderCacheStatus();
  renderForecast();
}

// Create a text-only element for a forecast card, preserving temperature direction.
function cardText(tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

// Read matching daily-array positions and use UTC dates to avoid weekday shifts.
function renderForecast() {
  const daily = state.weather.daily;
  ui.forecast.replaceChildren();
  for (let i = 0; i < 7; i++) {
    const card = document.createElement("article");
    card.className = "forecast-card";
    const weekday = i === 0 ? "امروز" : new Date(`${daily.time[i]}T12:00:00Z`).toLocaleDateString("fa-IR", { weekday: "long", timeZone: "UTC" });
    const weather = getWeather(daily.weather_code[i]);
    const icon = cardText("span", weather.icon, "forecast-icon");
    icon.setAttribute("aria-hidden", "true");
    const temperatures = cardText("div", "", "forecast-temperatures");
    const high = cardText("p", "بیشینه ");
    high.append(cardText("bdi", temperature(daily.temperature_2m_max[i])));
    const low = cardText("p", "کمینه ");
    low.append(cardText("bdi", temperature(daily.temperature_2m_min[i])));
    temperatures.append(high, low);
    card.append(cardText("h3", weekday), icon, cardText("p", weather.text, "forecast-description"), temperatures,
      cardText("p", `احتمال بارش ${numberFormat.format(daily.precipitation_probability_max[i])}٪`, "forecast-rain"));
    ui.forecast.append(card);
  }
}

ui["search-form"].addEventListener("submit", searchCities);
ui["city-results"].addEventListener("click", chooseCity);
ui["recent-cities"].addEventListener("click", chooseRecent);
ui["unit-button"].addEventListener("click", toggleUnit);
renderRecent();
renderUnitButton();
