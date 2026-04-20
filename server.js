/**
 * Appogee on Quincy — Directory Server
 * ------------------------------------
 * A lightweight Express proxy that:
 *   1. Serves the static directory page (index.html + assets)
 *   2. Proxies routing requests to OpenRouteService so the
 *      ORS API key never appears in client-side code
 *
 * Setup:
 *   1. npm install
 *   2. Copy .env.example to .env and paste your ORS API key
 *   3. node server.js  (or: npm start)
 *
 * Deploy to Render / Railway / Fly.io:
 *   - Set the ORS_API_KEY environment variable in their dashboard
 *   - Set PORT if required by the platform (Render sets it automatically)
 */

const express  = require('express');
const fetch    = require('node-fetch');
const cors     = require('cors');
const path     = require('path');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;
const ORS_KEY = process.env.ORS_API_KEY;

if (!ORS_KEY) {
  console.error('ERROR: ORS_API_KEY is not set. Copy .env.example to .env and add your key.');
  process.exit(1);
}

app.use(cors());
app.use(express.json());

// ── Static files (index.html lives next to this file) ──────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ── ORS Directions proxy ────────────────────────────────────────────────────
// Client calls: POST /api/route  { start: [lng, lat], end: [lng, lat] }
// Server calls: ORS directions API with the secret key
app.post('/api/route', async (req, res) => {
  const { start, end } = req.body;

  if (!start || !end || start.length !== 2 || end.length !== 2) {
    return res.status(400).json({ error: 'start and end coordinates required as [lng, lat]' });
  }

  try {
    const orsUrl = 'https://api.openrouteservice.org/v2/directions/driving-car/geojson';
    const orsRes = await fetch(orsUrl, {
      method: 'POST',
      headers: {
        'Authorization': ORS_KEY,
        'Content-Type':  'application/json',
        'Accept':        'application/json, application/geo+json'
      },
      body: JSON.stringify({
        coordinates: [start, end],
        instructions: true,
        language: 'en'
      })
    });

    if (!orsRes.ok) {
      const errText = await orsRes.text();
      console.error('ORS error:', orsRes.status, errText);
      return res.status(orsRes.status).json({ error: 'Routing service error', detail: errText });
    }

    const data = await orsRes.json();
    res.json(data);

  } catch (err) {
    console.error('Proxy fetch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Catch-all: serve index.html for any unmatched route ────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Appogee Directory running at http://localhost:${PORT}`);
});
