// This file is now superseded by specific unit tests; keep a smoke test only
const request = require("supertest");
const { app } = require("../index");

describe("smoke", () => {
  test("GET / should respond 200", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
  });
});


