const SPEED_KMH = 20;
const rad = (deg) => (deg * Math.PI) / 180;

const distanceKm = (a, b) => {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function etaMinutes(order, rider) {
  if (!rider || ['DELIVERED', 'CANCELLED'].includes(order.status)) return null;

  const km =
    order.status === 'PICKED_UP'
      ? distanceKm(rider, order.dropoff)
      : distanceKm(rider, order.pickup) + distanceKm(order.pickup, order.dropoff);

  return Math.max(1, Math.ceil((km / SPEED_KMH) * 60));
}