# ☀️ Living Sky

A weather app where the sky is alive. Built with plain **HTML + CSS + JavaScript**: no frameworks, no libraries, no images.

**▶️ Try it live:** https://pickforddaniel0-hub.github.io/living-sky/  
**🎬 How I built it (YouTube):** https://youtu.be/N6kebBcZdg8  
**📱 Short:** https://youtube.com/shorts/v4CXmemPj-E

The background isn't a picture: it's a canvas that paints the real sky of the city you pick, right now. The sun moves along its arc from the real sunrise to the real sunset, clouds drift with the real wind, and rain, snow, fog and lightning show up when they're really happening.

## ✨ Features

- **A living sky**: colors follow the sun's height (night, dawn, golden hour, noon), clouds are built from soft puffs and lit by the sun, plus stars, moon, rain, snow, fog and lightning
- **Real forecasts** from [Open-Meteo](https://open-meteo.com/) (free, no API key)
- **City search** with suggestions and keyboard navigation, or use your location
- **Next 24 hours** with a smooth animated temperature curve
- **7-day forecast** with temperature range bars
- **Details**: feels like, humidity, wind with a compass, UV index, sunrise and sunset arc
- **Animated icons** drawn in SVG
- **Readable everywhere**: text and glass panels switch to light when the sky gets dark
- **°C / °F**, remembers your last city, works on phones

## 🔗 Share a city

Add `?city=` to the link:

```
index.html?city=Tokyo
```

Preview any weather or time of day (handy for demos):

```
index.html?city=London&scene=storm&hour=17.5
```

Scenes: `clear`, `partly`, `cloudy`, `fog`, `drizzle`, `rain`, `snow`, `storm`.

## ▶️ Run locally

It's a static site. Serve the folder with any web server:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## 📁 Structure

```
index.html      page layout
css/style.css   glass UI, layout, icon animations
js/weather.js   Open-Meteo search + forecast, weather codes
js/sky.js       the animated sky canvas
js/icons.js     animated SVG weather icons
js/app.js       rendering, search, units, location
```

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
