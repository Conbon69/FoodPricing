const request = require("supertest");
const { app, db } = require("../index");

function resetTable() {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM line_items", (err) => (err ? reject(err) : resolve()));
  });
}

describe("integration happy path", () => {
  beforeAll(async () => {
    await resetTable();
  });

  test("import CSV, list items, benchmark", async () => {
    const csv = [
      "supplier,product_name,cost,date,invoice_id",
      "Acme Foods,Tomatoes (case 25 lb),23.49,2025-09-01,INV-1001",
      "Beta Foods,Tomatoes (case 25 lb),27.00,2025-09-15,INV-1002",
    ].join("\n");

    const importRes = await request(app)
      .post("/invoices")
      .set("Content-Type", "text/csv")
      .send(csv);
    expect(importRes.status).toBe(201);
    expect(importRes.body.inserted).toBe(2);

    const listRes = await request(app).get("/line-items");
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body)).toBe(true);
    expect(listRes.body.length).toBeGreaterThanOrEqual(2);

    const benchRes = await request(app).get(
      "/benchmarks/" + encodeURIComponent("Tomatoes (case 25 lb)")
    );
    expect([200, 404]).toContain(benchRes.status);
    if (benchRes.status === 200) {
      expect(benchRes.body.product).toBe("Tomatoes (case 25 lb)");
      expect(typeof benchRes.body.average_cost).toBe("number");
      expect(Array.isArray(benchRes.body.history)).toBe(true);
    }
  });
});


