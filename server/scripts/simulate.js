import * as api from "./client.js";

const ORDERS = Number(process.env.ORDERS) || 200;
const near = api.randomPoint();
const { riders, restaurants, customers } = await api.createActors(
  100,
  10,
  20,
  near,
);

const owner = new Map();
const delivered = new Set();
let violations = 0;
const deadline = Date.now() + 10 * 60_000;

async function runRider(rider) {
  const active = new Set();
  const position = { ...near };
  let lastPing = 0;

  while (delivered.size < ORDERS && Date.now() < deadline) {
    const path = `/api/riders/${rider.id}`;
    const token = rider.token;

    if (Date.now() - lastPing >= 5000) {
      lastPing = Date.now();
      position.lat += (Math.random() - 0.5) / 1000;
      position.lng += (Math.random() - 0.5) / 1000;
      await api.call("POST", `${path}/location`, { token, body: position });
    }

    const { data } = await api.call("GET", `${path}/offers`, { token });
    for (const offer of data.offers ?? []) {
      const res = await api.call(
        "POST",
        `${path}/offers/${offer.offer_id}/accept`,
        { token },
      );
      if (res.status !== 200) continue;

      if (owner.has(offer.order_id) && owner.get(offer.order_id) !== rider.id)
        violations++;
      owner.set(offer.order_id, rider.id);
      active.add(offer.order_id);
      if (active.size > rider.capacity) violations++;
    }

    await api.sleep(1500);

    for (const id of active) {
      await api.setStatus({ id }, rider, "PICKED_UP");
      const res = await api.setStatus({ id }, rider, "DELIVERED");
      if (res.status === 200) {
        active.delete(id);
        delivered.add(id);
      }
    }
  }
}

async function placeOrder(i) {
  const restaurant = restaurants[i % restaurants.length];
  const order = await api.createOrder(
    customers[i % customers.length],
    restaurant,
    near,
  );
  await api.payment(order)();
  await api.setStatus(order, restaurant, "ACCEPTED");
  await api.setStatus(order, restaurant, "READY");
}

const running = riders.map(runRider);
for (let i = 0; i < ORDERS; i += 20) {
  const size = Math.min(20, ORDERS - i);
  await Promise.all(Array.from({ length: size }, (_, j) => placeOrder(i + j)));
  console.log(`placed ${i + size}, delivered ${delivered.size}`);
}
await Promise.all(running);

console.log({ delivered: delivered.size, violations });
process.exit(violations || delivered.size < ORDERS ? 1 : 0);
