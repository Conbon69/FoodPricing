#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const axios = require("axios");

const BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";

async function importCsv(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    console.error(`File not found: ${abs}`);
    process.exit(1);
  }
  const csv = fs.readFileSync(abs, "utf8");
  try {
    const res = await axios.post(`${BASE_URL}/invoices`, csv, {
      headers: { "Content-Type": "text/csv" },
      maxBodyLength: Infinity,
    });
    console.log("Import result:");
    console.log(JSON.stringify(res.data, null, 2));
  } catch (err) {
    if (err.response) {
      console.error(`Error ${err.response.status}:`, JSON.stringify(err.response.data, null, 2));
    } else {
      console.error("Request failed:", err.message);
    }
    process.exit(1);
  }
}

async function listItems() {
  try {
    const res = await axios.get(`${BASE_URL}/line-items`);
    const rows = res.data;
    if (!Array.isArray(rows) || rows.length === 0) {
      console.log("No line items found.");
      return;
    }
    console.log(`Found ${rows.length} line items:`);
    for (const r of rows) {
      console.log(`- #${r.id} | ${r.date} | ${r.supplier} | ${r.product_name} | $${Number(r.cost).toFixed(2)} | ${r.invoice_id}`);
    }
  } catch (err) {
    if (err.response) {
      console.error(`Error ${err.response.status}:`, JSON.stringify(err.response.data, null, 2));
    } else {
      console.error("Request failed:", err.message);
    }
    process.exit(1);
  }
}

async function benchmarkProduct(product) {
  try {
    const res = await axios.get(`${BASE_URL}/benchmarks/${encodeURIComponent(product)}`);
    const data = res.data;
    console.log(`Benchmark for: ${data.product}`);
    console.log(`Average: $${Number(data.average_cost).toFixed(2)}`);
    console.log(`Recent:  $${Number(data.recent_cost).toFixed(2)}`);
    console.log(`20% Th.: $${Number(data.threshold_20pct).toFixed(2)}`);
    console.log(`Spike?:  ${data.is_spike ? "YES" : "no"}`);
    console.log("History:");
    for (const h of data.history || []) {
      console.log(`  - ${h.date} | $${Number(h.cost).toFixed(2)} | ${h.supplier} | ${h.invoice_id}`);
    }
  } catch (err) {
    if (err.response) {
      console.error(`Error ${err.response.status}:`, JSON.stringify(err.response.data, null, 2));
    } else {
      console.error("Request failed:", err.message);
    }
    process.exit(1);
  }
}

function printHelp() {
  console.log(`Usage: node cli.js <command> [args]\n\nCommands:\n  import <path_to_csv>    Import CSV invoice line items\n  list                    List all line items\n  benchmark <product>     Show benchmark for a product\n\nExamples:\n  node cli.js import ./sample.csv\n  node cli.js list\n  node cli.js benchmark "Tomatoes (case 25 lb)"\n\nEnvironment:\n  API_BASE_URL   Base URL of API (default: ${BASE_URL})\n`);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd || ["-h", "--help", "help"].includes(cmd)) {
    printHelp();
    return;
  }
  if (cmd === "import") {
    const file = args[0];
    if (!file) return printHelp();
    await importCsv(file);
    return;
  }
  if (cmd === "list") {
    await listItems();
    return;
  }
  if (cmd === "benchmark") {
    const product = args.join(" ").trim();
    if (!product) return printHelp();
    await benchmarkProduct(product);
    return;
  }
  printHelp();
}

main();


