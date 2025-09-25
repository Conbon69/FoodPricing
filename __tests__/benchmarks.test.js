const request = require("supertest");
const { app, db } = require("../index");

function resetTable() {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM line_items", (err) => (err ? reject(err) : resolve()));
  });
}

function insertRow(values) {
  return new Promise((resolve, reject) => {
    db.run(
      "INSERT INTO line_items (supplier, product_name, cost, date, invoice_id) VALUES (?, ?, ?, ?, ?)",
      values,
      (err) => (err ? reject(err) : resolve())
    );
  });
}

describe("GET /benchmarks/:product", () => {
  beforeEach(async () => {
    await resetTable();
    await insertRow(["Acme", "Tomatoes", 10, "2025-09-01", "INV-1"]);
    await insertRow(["Beta", "Tomatoes", 20, "2025-09-15", "INV-2"]);
  });

  test("computes average and spike flag", async () => {
    const res = await request(app).get("/benchmarks/Tomatoes");
    expect(res.status).toBe(200);
    expect(res.body.product).toBe("Tomatoes");
    expect(res.body.average_cost).toBeGreaterThan(0);
    expect(typeof res.body.is_spike).toBe("boolean");
    expect(Array.isArray(res.body.history)).toBe(true);
  });
});


