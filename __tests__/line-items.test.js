const request = require("supertest");
const { app, db } = require("../index");

function resetTable() {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM line_items", (err) => (err ? reject(err) : resolve()));
  });
}

describe("GET /line-items", () => {
  beforeEach(async () => {
    await resetTable();
    await new Promise((resolve, reject) => {
      db.run(
        "INSERT INTO line_items (supplier, product_name, cost, date, invoice_id) VALUES (?, ?, ?, ?, ?)",
        ["Acme", "Tomatoes", 10.5, "2025-09-01", "INV-1"],
        (err) => (err ? reject(err) : resolve())
      );
    });
  });

  test("returns all items", async () => {
    const res = await request(app).get("/line-items");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(1);
    expect(res.body[0].supplier).toBe("Acme");
  });
});


