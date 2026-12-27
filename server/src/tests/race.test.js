import { describe, it, expect } from "vitest";
import * as api from "../../scripts/client.js";

const setup = async (riderCount, capacity = 2) => {
  const near = api.randomPoint();
  const actors = await api.createActors(riderCount, 1, 1, near, capacity);

  for (const r of actors.riders) {
    await api.call("POST", `/api/riders/${r.id}/location`, {
      token: r.token,
      body: near,
    });
  }

  return { ...actors, near };
};

const readyOrder = async ({ customers, restaurants, near }) => {
  const order = await api.createOrder(customers[0], restaurants[0], near);
  await api.payment(order)();
  await api.setStatus(order, restaurants[0], "ACCEPTED");
  await api.setStatus(order, restaurants[0], "READY");
  return order;
};

const offersOf = async (r) =>
  (await api.call("GET", `/api/riders/${r.id}/offers`, { token: r.token })).data
    .offers;

// Poll instead of a fixed sleep, so slow networks do not fail the test
const waitForOffers = async (riders, timeoutMs = 15_000) => {
  const deadline = Date.now() + timeoutMs;

  while (true) {
    const lists = await Promise.all(riders.map(offersOf));
    if (lists.flat().length || Date.now() > deadline) return lists;
    await api.sleep(500);
  }
};

describe("dispatch and payments", () => {
  it("assigns one order to only one rider", async () => {
    const world = await setup(2);
    const order = await readyOrder(world);

    const lists = await waitForOffers(world.riders);
    expect(lists.flat()).toHaveLength(1);

    const index = lists.findIndex((list) => list.length);
    const winner = world.riders[index];
    const other = world.riders[1 - index];
    const offerId = lists[index][0].offer_id;
    const accept = (r) =>
      api.call("POST", `/api/riders/${r.id}/offers/${offerId}/accept`, {
        token: r.token,
      });

    expect((await accept(other)).status).toBe(404);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => accept(winner)),
    );
    expect(results.some((res) => res.status === 200)).toBe(true);

    const { data } = await api.call("GET", `/api/orders/${order.id}`, {
      token: world.customers[0].token,
    });
    expect(data.riderId).toBe(winner.id);
  });

  it("never exceeds rider capacity", async () => {
    const world = await setup(1, 1);
    await Promise.all([readyOrder(world), readyOrder(world)]);
    await waitForOffers(world.riders);

    // Give the second order time to (wrongly) reach the same rider
    await api.sleep(4000);
    expect(await offersOf(world.riders[0])).toHaveLength(1);
  });

  it("handles duplicate and forged webhooks", async () => {
    const world = await setup(0);
    const order = await api.createOrder(
      world.customers[0],
      world.restaurants[0],
      world.near,
    );
    const send = api.payment(order);

    expect((await send()).data.duplicate).toBe(false);
    expect((await send()).data.duplicate).toBe(true);
    expect((await api.payment(order, "wrong_secret_value")()).status).toBe(401);
  });

  it("accepts a burst of location pings", async () => {
    const world = await setup(1);
    const [rider] = world.riders;
    const ping = () =>
      api.call("POST", `/api/riders/${rider.id}/location`, {
        token: rider.token,
        body: world.near,
      });

    const results = await Promise.all(Array.from({ length: 50 }, ping));
    expect(results.every((res) => res.status === 200)).toBe(true);
  });
});
