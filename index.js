const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const { parse: parseCsv } = require("csv-parse/sync");

const app = express();

// Middleware: JSON for future extensibility
app.use(express.json());

// Serve static UI at /app
app.use("/app", express.static("public"));

// SQLite connection (reused across requests)
const DB_FILE = process.env.DATABASE_FILE || "data.db";
const db = new sqlite3.Database(DB_FILE);

// Ensure schema exists
db.serialize(() => {
  db.run(
    "CREATE TABLE IF NOT EXISTS line_items (\n      id INTEGER PRIMARY KEY,\n      supplier TEXT NOT NULL,\n      product_name TEXT NOT NULL,\n      cost REAL NOT NULL,\n      date TEXT NOT NULL,\n      invoice_id TEXT NOT NULL\n    )"
  );
});

// Helpers to work with sqlite3 using Promises
function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Health route
app.get("/", (req, res) => {
  res.send("Server is up");
});

// POST /invoices: Accept CSV body and insert valid rows
// Expected headers: supplier,product_name,cost,date,invoice_id
app.post(
  "/invoices",
  express.text({ type: ["text/csv", "application/csv", "text/plain"] }),
  async (req, res) => {
    try {
      const csvBody = (req.body || "").trim();
      if (!csvBody) {
        return res.status(400).json({ error: "Empty CSV payload" });
      }

      let records;
      try {
        records = parseCsv(csvBody, {
          columns: true,
          skip_empty_lines: true,
          trim: true,
        });
      } catch (e) {
        return res.status(400).json({ error: "Invalid CSV format", details: e.message });
      }

      if (!Array.isArray(records) || records.length === 0) {
        return res.status(400).json({ error: "No data rows found in CSV" });
      }

      // Field validation function
      function validate(row) {
        const errors = [];
        const supplier = typeof row.supplier === "string" ? row.supplier.trim() : "";
        const productName = typeof row.product_name === "string" ? row.product_name.trim() : "";
        const invoiceId = typeof row.invoice_id === "string" ? row.invoice_id.trim() : "";

        const cost = typeof row.cost === "number" ? row.cost : parseFloat(row.cost);
        const date = typeof row.date === "string" ? row.date.trim() : "";

        if (!supplier) errors.push("supplier is required");
        if (!productName) errors.push("product_name is required");
        if (!Number.isFinite(cost) || cost < 0) errors.push("cost must be a non-negative number");
        // Allow ISO 8601 dates. Basic sanity check
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push("date must be YYYY-MM-DD");
        if (!invoiceId) errors.push("invoice_id is required");

        return {
          valid: errors.length === 0,
          errors,
          value: { supplier, product_name: productName, cost, date, invoice_id: invoiceId },
        };
      }

      let inserted = 0;
      const errors = [];

      // Use a prepared statement for efficiency
      await new Promise((resolve, reject) => {
        db.serialize(() => {
          db.run("BEGIN TRANSACTION");
          const stmt = db.prepare(
            "INSERT INTO line_items (supplier, product_name, cost, date, invoice_id) VALUES (?, ?, ?, ?, ?)"
          );

          (async () => {
            for (let i = 0; i < records.length; i++) {
              const row = records[i];
              const v = validate(row);
              if (!v.valid) {
                errors.push({ row: i + 2, // +2 accounts for header row and 1-indexing
                  error: v.errors.join(", ") });
                continue;
              }
              const { supplier, product_name, cost, date, invoice_id } = v.value;
              try {
                await new Promise((res2, rej2) =>
                  stmt.run([supplier, product_name, cost, date, invoice_id], (err) =>
                    err ? rej2(err) : res2()
                  )
                );
                inserted += 1;
              } catch (e) {
                errors.push({ row: i + 2, error: e.message });
              }
            }
            stmt.finalize((finErr) => {
              if (finErr) {
                db.run("ROLLBACK", () => reject(finErr));
              } else {
                db.run("COMMIT", (commitErr) => (commitErr ? reject(commitErr) : resolve()));
              }
            });
          })();
        });
      });

      return res.status(201).json({ inserted, failed: errors.length, errors });
    } catch (err) {
      return res.status(500).json({ error: "Internal server error", details: err.message });
    }
  }
);

// GET /line-items: Return all records
app.get("/line-items", async (req, res) => {
  try {
    const rows = await dbAll(
      "SELECT id, supplier, product_name, cost, date, invoice_id FROM line_items ORDER BY date ASC, id ASC"
    );
    return res.json(rows);
  } catch (err) {
    return res.status(500).json({ error: "Internal server error", details: err.message });
  }
});

// GET /benchmarks/:product
// Computes average historical cost and flags if most recent cost exceeds average by > 20%
app.get("/benchmarks/:product", async (req, res) => {
  try {
    const product = String(req.params.product || "").trim();
    if (!product) return res.status(400).json({ error: "product parameter is required" });

    const rows = await dbAll(
      "SELECT supplier, product_name, cost, date, invoice_id FROM line_items WHERE product_name = ? ORDER BY date ASC, rowid ASC",
      [product]
    );
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: "No history for product", product });
    }

    const costs = rows.map((r) => Number(r.cost)).filter((c) => Number.isFinite(c));
    const sum = costs.reduce((a, b) => a + b, 0);
    const avg = costs.length ? sum / costs.length : 0;
    const recent = costs[costs.length - 1] || 0;
    const threshold = avg * 1.2;
    const isSpike = costs.length > 0 ? recent > threshold : false;

    const history = rows.map((r) => ({
      date: r.date,
      cost: Number(r.cost),
      supplier: r.supplier,
      invoice_id: r.invoice_id,
    }));

    return res.json({
      product,
      average_cost: Number(avg.toFixed(4)),
      recent_cost: Number(recent.toFixed(4)),
      threshold_20pct: Number(threshold.toFixed(4)),
      is_spike: isSpike,
      history,
    });
  } catch (err) {
    return res.status(500).json({ error: "Internal server error", details: err.message });
  }
});

const PORT = process.env.PORT || 3000;

// Export app for testing. Only start server if run directly.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    console.log(`Using SQLite database at ${DB_FILE}`);
  });
}

module.exports = { app, db };
