const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const recentSearchesEl = document.getElementById("recent-searches");
const loading = document.getElementById("loading");
const error = document.getElementById("error");
const result = document.getElementById("result");

const STORAGE_KEY = "recentWeatherCities";

// Makes text safe before we put it inside innerHTML (stops HTML or code in a city name)
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getRecentCities() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch (err) {
    // The saved data is broken, so we start with an empty list
    return [];
  }
}

function saveRecentCity(cityName) {
  const existing = getRecentCities().filter(
    (item) => item.toLowerCase() !== cityName.toLowerCase()
  );
  const updated = [cityName, ...existing].slice(0, 5);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  renderRecentCities();
}

function renderRecentCities() {
  const cities = getRecentCities();
  recentSearchesEl.innerHTML = cities
    .map(
      (city) =>
        `<button type="button" class="recent-btn" data-city="${escapeHtml(city)}">${escapeHtml(city)}</button>`
    )
    .join("");

  const buttons = recentSearchesEl.querySelectorAll(".recent-btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", function () {
      const selectedCity = btn.getAttribute("data-city");
      cityInput.value = selectedCity;
      searchCity(selectedCity);
    });
  });
}

function formatFullDate(dateStr) {
  const dateObj = new Date(dateStr + "T00:00:00");
  return dateObj.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function formatShortDate(dateStr) {
  const dateObj = new Date(dateStr + "T00:00:00");
  return dateObj.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

// Example: "Punjab, India" (we skip the state if it is the same as the city name)
function getPlaceLabel(name, admin1, country) {
  const parts = [];
  if (admin1 && admin1 !== name) parts.push(admin1);
  if (country) parts.push(country);
  return parts.join(", ");
}

async function searchCity(rawCity) {
  const typed = rawCity.trim();

  error.textContent = "";
  loading.textContent = "";
  result.innerHTML = "";

  if (typed === "") {
    error.textContent = "Please enter a city name.";
    return;
  }

  loading.textContent = "Loading weather...";

  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(typed)}&count=1`;
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) {
      throw new Error("City search failed");
    }
    const geoData = await geoRes.json();

    if (!geoData.results || geoData.results.length === 0) {
      loading.textContent = "";
      error.textContent = "City not found. Check the spelling and try again.";
      return;
    }

    const { latitude, longitude, name, admin1, country } = geoData.results[0];
    const place = getPlaceLabel(name, admin1, country);

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
    const weatherRes = await fetch(weatherUrl);
    if (!weatherRes.ok) {
      throw new Error("Weather request failed");
    }
    const weatherData = await weatherRes.json();

    if (!weatherData.current || !weatherData.daily) {
      throw new Error("Unexpected weather data");
    }

    loading.textContent = "";
    saveRecentCity(name);

    const tempNow = weatherData.current.temperature_2m;
    const windNow = weatherData.current.wind_speed_10m;
    const { time: dates, temperature_2m_max: highs, temperature_2m_min: lows } =
      weatherData.daily;

    const sevenDays = dates.slice(0, 7);

    const cardsHtml = sevenDays
      .map(
        (day, index) => `
          <div class="day-card">
            <div class="day-date">${formatShortDate(day)}</div>
            <div class="day-high">${highs[index]}°</div>
            <div class="day-low">${lows[index]}° low</div>
          </div>
        `
      )
      .join("");

    result.innerHTML = `
      <div class="current-card">
        <div>
          <div class="current-city">${escapeHtml(name)}</div>
          <div class="current-place">${escapeHtml(place)}</div>
          <div class="current-date">${formatFullDate(sevenDays[0])}</div>
        </div>
        <div class="current-stats">
          <div>
            <div class="temp-now">${tempNow}°C</div>
            <div class="stat-label">Temperature now</div>
          </div>
          <div>
            <div class="wind-val">${windNow} km/h</div>
            <div class="stat-label">Wind speed</div>
          </div>
        </div>
      </div>

      <h2 class="forecast-title">Next 7 days</h2>
      <div class="forecast-grid">${cardsHtml}</div>
    `;
  } catch (err) {
    console.error(err);
    loading.textContent = "";
    error.textContent = "Could not load weather data. Check your internet and try again.";
  }
}

searchBtn.addEventListener("click", function () {
  searchCity(cityInput.value);
});

cityInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    searchCity(cityInput.value);
  }
});

renderRecentCities();