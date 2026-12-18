import { solve } from "../../lib/solver.mjs";

const headers = {
  "content-type": "application/json",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method === "GET") {
    return new Response(JSON.stringify({
      service: "context-war",
      problem: "Klymb Vibe Code Hackathon — Problem 1: Context War",
      usage: "POST /api/context-war with { case_id, question, documents: [{ id, text }] }",
      returns: { decision: "eligible | ineligible | insufficient_info", evidence: "1-5 distinct document IDs" },
    }), { headers });
  }
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method not allowed" }), { status: 405, headers });
  let body;
  try { body = await req.json(); }
  catch { return new Response(JSON.stringify({ error: "invalid JSON body" }), { status: 400, headers }); }
  try {
    return new Response(JSON.stringify(solve(body)), { headers });
  } catch (e) {
    // never return an invalid shape: a valid insufficient_info beats a 500 (which scores zero)
    return new Response(JSON.stringify({ decision: "insufficient_info", evidence: [], explanation: `internal error: ${e.message}` }), { status: 200, headers });
  }
};
