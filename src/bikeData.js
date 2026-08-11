const INFORMATION_URL = 'https://gbfs.citibikenyc.com/gbfs/en/station_information.json';
const STATUS_URL = 'https://gbfs.citibikenyc.com/gbfs/en/station_status.json';

export async function fetchStations() {
  const [informationResponse, statusResponse] = await Promise.all([
    fetch(INFORMATION_URL),
    fetch(STATUS_URL),
  ]);

  if (!informationResponse.ok || !statusResponse.ok) {
    throw new Error('Live station information is temporarily unavailable.');
  }

  const [information, status] = await Promise.all([
    informationResponse.json(),
    statusResponse.json(),
  ]);
  const statuses = new Map(status.data.stations.map((station) => [station.station_id, station]));

  return {
    lastUpdated: status.last_updated,
    stations: information.data.stations.map((station) => ({
      ...station,
      ...statuses.get(station.station_id),
      num_bikes_available: statuses.get(station.station_id)?.num_bikes_available ?? 0,
      num_docks_available: statuses.get(station.station_id)?.num_docks_available ?? 0,
      is_renting: statuses.get(station.station_id)?.is_renting ?? 0,
    })),
  };
}
