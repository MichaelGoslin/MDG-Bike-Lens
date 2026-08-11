import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { fetchStations } from './bikeData';

const REFRESH_MS = 60_000;
const NYC_CENTER = [40.726, -73.981];

function markerColor(station) {
  if (!station.is_renting) return '#8c9491';
  if (station.num_bikes_available === 0) return '#e5523f';
  if (station.num_bikes_available <= 3) return '#f1ad3d';
  return '#19a974';
}

function FocusStation({ station }) {
  const map = useMap();
  useEffect(() => {
    if (station) map.flyTo([station.lat, station.lon], 16, { duration: 0.8 });
  }, [map, station]);
  return null;
}

export default function App() {
  const [stations, setStations] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState('all');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadStations({ quiet = false } = {}) {
    if (!quiet) setLoading(true);
    try {
      const data = await fetchStations();
      setStations(data.stations);
      setLastUpdated(data.lastUpdated);
      setError('');
    } catch (fetchError) {
      setError(fetchError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStations();
    const interval = window.setInterval(() => loadStations({ quiet: true }), REFRESH_MS);
    return () => window.clearInterval(interval);
  }, []);

  const filteredStations = useMemo(() => {
    const search = query.trim().toLowerCase();
    return stations.filter((station) => {
      const matchesSearch = !search || station.name.toLowerCase().includes(search);
      const matchesAvailability = availability === 'all'
        || (availability === 'bikes' && station.num_bikes_available > 0)
        || (availability === 'docks' && station.num_docks_available > 0)
        || (availability === 'ebikes' && (station.num_ebikes_available ?? 0) > 0);
      return matchesSearch && matchesAvailability;
    });
  }, [availability, query, stations]);

  const totals = useMemo(() => stations.reduce((summary, station) => ({
    bikes: summary.bikes + station.num_bikes_available,
    ebikes: summary.ebikes + (station.num_ebikes_available ?? 0),
    docks: summary.docks + station.num_docks_available,
    active: summary.active + Number(Boolean(station.is_renting)),
  }), { bikes: 0, ebikes: 0, docks: 0, active: 0 }), [stations]);

  const suggestions = query.trim().length > 1
    ? filteredStations.slice(0, 6)
    : [];

  return (
    <main>
      <header className="masthead">
        <nav><a href="/" className="brand"><span>MDG</span> Bike Lens</a><span className="live-pill"><i /> Live NYC availability</span></nav>
        <div className="hero-copy">
          <p className="eyebrow">NEW YORK CITY · LIVE BIKE SHARE</p>
          <h1>Find a bike.<br /><em>Keep moving.</em></h1>
          <p>Explore current bike and dock availability across the city. Live station data refreshes every minute.</p>
        </div>
        <div className="street-line" aria-hidden="true">MANHATTAN · BROOKLYN · QUEENS · BRONX · JERSEY CITY</div>
      </header>

      <section className="dashboard">
        <div className="status-row">
          <div><span>Active stations</span><strong>{totals.active.toLocaleString()}</strong></div>
          <div><span>Available bikes</span><strong>{totals.bikes.toLocaleString()}</strong></div>
          <div><span>Available e-bikes</span><strong>{totals.ebikes.toLocaleString()}</strong></div>
          <div><span>Open docks</span><strong>{totals.docks.toLocaleString()}</strong></div>
          <p>{lastUpdated ? `Updated ${new Date(lastUpdated * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Connecting to live data…'}</p>
        </div>

        <div className="controls">
          <label className="search-field"><span>Search a station</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try Bedford Ave or 42 St" /></label>
          <label><span>Show stations with</span><select value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="all">Any availability</option><option value="bikes">Bikes available</option><option value="ebikes">E-bikes available</option><option value="docks">Open docks</option></select></label>
          <button type="button" onClick={() => loadStations()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh now'}</button>
          {suggestions.length > 0 && <div className="suggestions">{suggestions.map((station) => <button type="button" key={station.station_id} onClick={() => { setSelected(station); setQuery(station.name); }}>{station.name}<small>{station.num_bikes_available} bikes · {station.num_docks_available} docks</small></button>)}</div>}
        </div>

        {error && <div className="message error"><strong>We couldn’t refresh the live feed.</strong><span>{error}</span><button type="button" onClick={() => loadStations()}>Try again</button></div>}
        {!error && loading && stations.length === 0 && <div className="message"><span className="loader" />Connecting to live stations…</div>}

        {stations.length > 0 && <div className="map-shell">
          <div className="map-heading"><div><p className="eyebrow">LIVE STATION MAP</p><h2>{filteredStations.length.toLocaleString()} stations in view</h2></div><div className="legend"><span><i className="available" />4+ bikes</span><span><i className="low" />1–3 bikes</span><span><i className="empty" />No bikes</span></div></div>
          <MapContainer center={NYC_CENTER} zoom={12} scrollWheelZoom className="map" preferCanvas>
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <FocusStation station={selected} />
            {filteredStations.map((station) => <CircleMarker key={station.station_id} center={[station.lat, station.lon]} radius={selected?.station_id === station.station_id ? 10 : 6} pathOptions={{ color: '#fff', weight: 1.5, fillColor: markerColor(station), fillOpacity: 0.92 }} eventHandlers={{ click: () => setSelected(station) }}><Popup><div className="popup"><span>{station.is_renting ? 'Station online' : 'Station unavailable'}</span><h3>{station.name}</h3><div><strong>{station.num_bikes_available}</strong> bikes <strong>{station.num_ebikes_available ?? 0}</strong> e-bikes <strong>{station.num_docks_available}</strong> docks</div></div></Popup></CircleMarker>)}
          </MapContainer>
        </div>}
      </section>

      <footer><strong>MDG Bike Lens</strong><p>Independent project using public GBFS data. Not affiliated with Citi Bike or Lyft.</p></footer>
    </main>
  );
}
