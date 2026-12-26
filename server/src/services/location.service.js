import { redis } from "../config/redis.js";

const GEO_KEY = "riders:geo";
const SEEN_KEY = "riders:seen";
const OFFLINE_AFTER_MS = 60_000;

export async function saveLocation(riderId, { lat, lng }) {
  await redis
    .multi()
    .geoadd(GEO_KEY, lng, lat, riderId)
    .zadd(SEEN_KEY, Date.now(), riderId)
    .exec();
}

async function removeOfflineRiders() {
  const stale = await redis.zrangebyscore(
    SEEN_KEY,
    "-inf",
    Date.now() - OFFLINE_AFTER_MS,
  );
  if (!stale.length) return;

  await redis
    .multi()
    .zrem(GEO_KEY, ...stale)
    .zrem(SEEN_KEY, ...stale)
    .exec();
}

export async function findNearbyRiders({ lat, lng }, radiusKm = 5) {
  await removeOfflineRiders();

  return redis.geosearch(
    GEO_KEY,
    "FROMLONLAT",
    lng,
    lat,
    "BYRADIUS",
    radiusKm,
    "km",
    "ASC",
    "COUNT",
    200,
  );
}
