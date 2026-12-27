const id = "000000000000000000000000";
const point = { lat: 26.91, lng: 75.78 };

const op =
  (tag, summary, { body, secure = true, headers = [] } = {}) =>
  (path) => ({
    tags: [tag],
    summary,
    security: secure ? [{ bearer: [] }] : [],
    parameters: [
      ...[...path.matchAll(/{(\w+)}/g)].map(([, name]) => ({
        name,
        in: "path",
        required: true,
        schema: { type: "string" },
      })),
      ...headers.map((name) => ({
        name,
        in: "header",
        required: true,
        schema: { type: "string" },
      })),
    ],
    ...(body && {
      requestBody: {
        content: {
          "application/json": { schema: { type: "object" }, example: body },
        },
      },
    }),
    responses: {
      200: { description: "Success" },
      400: { description: "Error" },
    },
  });

const routes = [
  [
    "post",
    "/api/auth/register",
    op("Auth", "Register", {
      secure: false,
      body: {
        name: "Asha",
        email: "a@test.com",
        password: "Test@12345",
        role: "customer",
      },
    }),
  ],
  [
    "post",
    "/api/auth/login",
    op("Auth", "Login", {
      secure: false,
      body: { email: "customer@test.com", password: "Test@12345" },
    }),
  ],
  [
    "post",
    "/api/orders",
    op("Orders", "Create order", {
      headers: ["Idempotency-Key"],
      body: {
        restaurant_id: id,
        items: [{ name: "Thali", qty: 1, price: 200 }],
        dropoff: point,
      },
    }),
  ],
  ["get", "/api/orders/{id}", op("Orders", "Get order")],
  [
    "post",
    "/api/orders/{id}/status",
    op("Orders", "Change status", { body: { status: "ACCEPTED" } }),
  ],
  ["get", "/api/orders/{id}/track", op("Orders", "Live tracking (SSE)")],
  [
    "post",
    "/api/payments/webhook",
    op("Payments", "Signed webhook", {
      secure: false,
      headers: ["X-Signature"],
      body: {
        id: "evt_1",
        type: "payment.succeeded",
        data: { order_id: id, amount: 200 },
      },
    }),
  ],
  [
    "post",
    "/api/riders/{id}/location",
    op("Riders", "Location ping", { body: point }),
  ],
  ["get", "/api/riders/{id}/offers", op("Riders", "Pending offers")],
  [
    "post",
    "/api/riders/{id}/offers/{offerId}/accept",
    op("Riders", "Accept offer"),
  ],
  [
    "post",
    "/api/riders/{id}/offers/{offerId}/decline",
    op("Riders", "Decline offer"),
  ],
  [
    "post",
    "/api/support/ask",
    op("Support", "Ask about order", {
      body: { question: "Where is my order?" },
    }),
  ],
  ["get", "/api/support/ops/delays", op("Support", "Delay reasons (admin)")],
  [
    "post",
    "/api/eval/actors",
    op("Eval", "Create test actors", {
      secure: false,
      body: {
        riders: 1,
        restaurants: 1,
        customers: 1,
        near: point,
        rider_capacity: 2,
      },
    }),
  ],
];

const paths = {};
for (const [method, path, build] of routes)
  (paths[path] ??= {})[method] = build(path);

export const openapi = {
  openapi: "3.0.3",
  info: { title: "Tomato Live API", version: "1.0.0" },
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
  },
  paths,
};
