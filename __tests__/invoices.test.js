const request = require("supertest");
const { app, db } = require("../index");

function resetTable() {
  return new Promise((resolve, reject) => {
    db.run("DELETE FROM line_items", (err) => (err ? reject(err) : resolve()));
  });
}

describe("POST /invoices", () => {
  beforeEach(async () => {
    await resetTable();
  });

  test("inserts valid rows and rejects invalid ones", async () => {
    const csv = [
      "supplier,product_name,cost,date,invoice_id",
      "Acme,Tomatoes,10.5,2025-09-01,INV-1",
      "BadCo,Tomatoes,-1,2025-09-01,INV-2",
      "Beta,,12,2025/09/01,INV-3",
    ].join("\n");

    const res = await request(app)
      .post("/invoices")
      .set("Content-Type", "text/csv")
      .send(csv);

    expect(res.status).toBe(201);
    expect(res.body.inserted).toBe(1);
    expect(res.body.failed).toBe(2);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });
});


