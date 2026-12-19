import { test } from "node:test";
import assert from "node:assert/strict";
import { solve } from "../lib/solver.mjs";

const run = (question, docs) => solve({ case_id: "T", question, documents: docs.map(([id, text]) => ({ id, text })) });
const eqSet = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());

test("official demo: eligible, minimal evidence D1 D3 D5", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs."],
    ["D2", "Draft policy: Nexa requires a CGPA of at least 7.5."],
    ["D3", "Official record: Asha has a 7.2 CGPA."],
    ["D4", "WhatsApp message: a friend said Asha will surely get in."],
    ["D5", "Registrar record: Asha has no active backlogs."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D3", "D5"]);
});

test("proven disqualifier alone: ineligible with policy + fact only", () => {
  const r = run("Is Rohan eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs and attendance of at least 75%."],
    ["D2", "Official transcript: Rohan has a CGPA of 6.4."],
    ["D3", "Official record: Rohan has no active backlogs."],
    // attendance missing on purpose: disqualifier still decides
  ]);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D2"]);
});

test("correction replaces earlier record and flips answer", () => {
  const r = run("Is Meera eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record: Meera has a CGPA of 6.8."],
    ["D3", "Correction: Meera's corrected CGPA is 7.4. This supersedes D2."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D3"]);
});

test("misleading message cannot override official record", () => {
  const r = run("Is Kabir eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires zero active backlogs."],
    ["D2", "Official record: Kabir has 2 active backlogs."],
    ["D3", "WhatsApp group chat: a senior said Kabir's backlogs were cleared, trust me."],
  ]);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D2"]);
});

test("unofficial claim of a fact is not evidence: insufficient", () => {
  const r = run("Is Sara eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "WhatsApp message: Sara told a friend her CGPA is 8.9."],
  ]);
  assert.equal(r.decision, "insufficient_info");
  eqSet(r.evidence, ["D1"]);
});

test("equal-authority conflict: insufficient, cite policy + both records", () => {
  const r = run("Is Dev eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires attendance of at least 75%."],
    ["D2", "Official record: Dev has attendance of 82%."],
    ["D3", "Official record: Dev has attendance of 61%."],
  ]);
  assert.equal(r.decision, "insufficient_info");
  eqSet(r.evidence, ["D1", "D2", "D3"]);
});

test("missing evidence: insufficient, cite policy only", () => {
  const r = run("Is Ira eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs."],
    ["D2", "Official record: Ira has a CGPA of 8.1."],
  ]);
  assert.equal(r.decision, "insufficient_info");
  eqSet(r.evidence, ["D1"]);
});

test("draft-only policy cannot prove eligibility", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Draft policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record: Asha has a CGPA of 8.0."],
  ]);
  assert.equal(r.decision, "insufficient_info");
});

test("branch restriction: wrong branch is ineligible", () => {
  const r = run("Is Vikram eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa is open to CSE and IT branches only, with a CGPA of at least 7.0."],
    ["D2", "Official record: Vikram's branch is ME."],
    ["D3", "Official record: Vikram has a CGPA of 8.5."],
  ]);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D2"]);
});

test("other student's record is ignored", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record: Rohan has a CGPA of 9.1."],
    ["D3", "Official record: Asha has a CGPA of 6.9."],
  ]);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D3"]);
});

test("other company's stricter policy is ignored", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Final policy: Globex requires a CGPA of at least 9.0."],
    ["D3", "Official record: Asha has a CGPA of 7.2."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D3"]);
});

test("already placed + no-offer rule: ineligible", () => {
  const r = run("Is Tara eligible for the Nexa drive?", [
    ["D1", "Final policy: Students already placed are not eligible for the Nexa drive. A CGPA of at least 7.0 is required."],
    ["D2", "Official record: Tara is already placed at Globex."],
    ["D3", "Official record: Tara has a CGPA of 8.8."],
  ]);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D2"]);
});

test("skill requirement met from official skill list", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires proficiency in Java and a CGPA of at least 7.0."],
    ["D2", "Official record: Asha's skills: Java, Python, SQL."],
    ["D3", "Official record: Asha has a CGPA of 7.6."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D2", "D3"]);
});

test("graduation year requirement", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa is open to students graduating in 2027 with a CGPA of at least 7.0."],
    ["D2", "Official record: Asha is graduating in 2026."],
    ["D3", "Official record: Asha has a CGPA of 8.0."],
  ]);
  assert.equal(r.decision, "ineligible");
});

test("string documents and map documents both parse", () => {
  const a = solve({ question: "Is Asha eligible for the Nexa drive?", documents: [
    "D1: Final policy: Nexa requires a CGPA of at least 7.0.",
    "D2: Official record: Asha has a CGPA of 7.2.",
  ]});
  assert.equal(a.decision, "eligible");
  const b = solve({ caseId: "X1", question: "Is Asha eligible for the Nexa drive?", documents: {
    D1: "Final policy: Nexa requires a CGPA of at least 7.0.",
    D2: "Official record: Asha has a CGPA of 6.2.",
  }});
  assert.equal(b.decision, "ineligible");
  assert.equal(b.case_id, "X1");
});

test("evidence always 1-5 distinct known IDs", () => {
  const r = run("Is Asha eligible?", [["D1", "Some unrelated note about the canteen menu."]]);
  assert.equal(r.decision, "insufficient_info");
  assert.ok(r.evidence.length >= 1 && r.evidence.length <= 5);
});

test("30-document packet with noise: still minimal evidence", () => {
  const docs = [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs."],
    ["D2", "Draft policy: Nexa requires a CGPA of at least 8.5."],
  ];
  for (let i = 3; i <= 28; i++) docs.push([`D${i}`, `Notice: canteen menu for day ${i}, library hours, bus schedule update ${i}.`]);
  docs.push(["D29", "Official transcript: Asha has a CGPA of 7.9."]);
  docs.push(["D30", "Registrar record: Asha has no active backlogs."]);
  const r = run("Is Asha eligible for the Nexa drive?", docs);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D29", "D30"]);
});

test("10th/12th percentage and aptitude requirements", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires at least 60% in 10th and at least 60% in 12th."],
    ["D2", "Official record: Asha scored 88% in 10th."],
    ["D3", "Official record: Asha scored 54% in 12th."],
  ]);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D3"]);
});

test("disciplinary requirement with clean record", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires no disciplinary action and a CGPA of at least 7.0."],
    ["D2", "Official record: Asha has no disciplinary action."],
    ["D3", "Official record: Asha has a CGPA of 7.3."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D2", "D3"]);
});

test("correction without the word supersedes still wins", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires attendance of at least 75%."],
    ["D2", "Official record: Asha has attendance of 70%."],
    ["D3", "Corrected official record: Asha has attendance of 81%."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D3"]);
});

test("dated official records resolve by recency", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record dated 2026-01-10: Asha has a CGPA of 6.8."],
    ["D3", "Official record dated 2026-06-10: Asha has a CGPA of 7.4."],
  ]);
  assert.equal(r.decision, "eligible");
  eqSet(r.evidence, ["D1", "D3"]);
});

// --- Saturday hardening round: phrasing traps found by probing, fixed in parser ---
test("disqualifier phrasing states a floor: below X are ineligible", () => {
  const ok = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Students with a CGPA below 7.0 are ineligible for Nexa."],
    ["D2", "Official record: Asha has a CGPA of 7.2."],
  ]);
  assert.equal(ok.decision, "eligible"); eqSet(ok.evidence, ["D1", "D2"]);
  const bad = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Students with attendance below 75% will be rejected by Nexa."],
    ["D2", "Official record: Asha has attendance of 70%."],
  ]);
  assert.equal(bad.decision, "ineligible"); eqSet(bad.evidence, ["D1", "D2"]);
  const many = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Students with more than 1 active backlog are ineligible for Nexa."],
    ["D2", "Official record: Asha has 2 active backlogs."],
  ]);
  assert.equal(many.decision, "ineligible");
});

test("symbol, cut-off and or-above phrasings", () => {
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa eligibility: CGPA >= 7.5."],
    ["D2", "Official record: Asha CGPA: 7.6."],
  ]).decision, "eligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: The Nexa CGPA cut-off is 7.5."],
    ["D2", "Official record: Asha has a CGPA of 7.2."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires attendance not below 75%."],
    ["D2", "Official record: Asha has attendance of 80%."],
  ]).decision, "eligible");
});

test("number-word limits: gap year and placement offers", () => {
  const gap = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa allows a gap of at most one year in education."],
    ["D2", "Official record: Asha has a 2-year gap."],
  ]);
  assert.equal(gap.decision, "ineligible"); eqSet(gap.evidence, ["D1", "D2"]);
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa allows at most one placement offer."],
    ["D2", "Official record: Asha has 2 placement offers."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa allows no more than 1 active backlog."],
    ["D2", "Official record: Asha has two active backlogs."],
  ]).decision, "ineligible");
});

test("aptitude, degree, age, internship-months, final-year attributes", () => {
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires an aptitude score of at least 60."],
    ["D2", "Official record: Asha scored an aptitude score of 72."],
  ]).decision, "eligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa is open to B.Tech degree students only."],
    ["D2", "Official record: Asha is an MCA student."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires age at most 24."],
    ["D2", "Official record: Asha age is 26."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires an internship of at least 3 months."],
    ["D2", "Official record: Asha completed a 2 month internship."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa is open to final-year students only."],
    ["D2", "Official record: Asha is a third-year student."],
  ]).decision, "ineligible");
});

test("SSC/HSC, aggregate percentage, throughout academics, CGPA percent scale", () => {
  const ssc = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires at least 60% in SSC and at least 60% in HSC."],
    ["D2", "Official record: Asha scored 88% in SSC."],
    ["D3", "Official record: Asha scored 54% in HSC."],
  ]);
  assert.equal(ssc.decision, "ineligible"); eqSet(ssc.evidence, ["D1", "D3"]);
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires an overall percentage of at least 65%."],
    ["D2", "Official record: Asha has an aggregate of 70%."],
  ]).decision, "eligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires at least 60% throughout academics."],
    ["D2", "Official record: Asha scored 88% in 10th and 54% in 12th."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record: Asha has a CGPA of 72%."],
  ]).decision, "eligible");
});

test("updated policy beats final, expired policy is ignored, equal finals conflict", () => {
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Updated policy: Nexa requires a CGPA of at least 7.5."],
    ["D3", "Official record: Asha has a CGPA of 7.2."],
  ]).decision, "ineligible");
  const expired = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Expired policy: Nexa requires a CGPA of at least 9.0."],
    ["D2", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D3", "Official record: Asha has a CGPA of 7.2."],
  ]);
  assert.equal(expired.decision, "eligible"); eqSet(expired.evidence, ["D2", "D3"]);
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Final policy: Nexa requires a CGPA of at least 7.5."],
    ["D3", "Official record: Asha has a CGPA of 7.2."],
  ]).decision, "insufficient_info");
});

test("amended record, correction that lowers, cleared backlog in one document", () => {
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record: Asha has a CGPA of 6.8."],
    ["D3", "Amended record: Asha has a CGPA of 7.4."],
  ]).decision, "eligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Official record: Asha has a CGPA of 7.4."],
    ["D3", "Correction: Asha's corrected CGPA is 6.5. This supersedes D2."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires zero active backlogs."],
    ["D2", "Official record: Asha had 1 active backlog, now cleared. Active backlogs: 0."],
  ]).decision, "eligible");
});

test("backlog history is not proven by no active backlogs; skill absent from list fails", () => {
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires no history of backlogs."],
    ["D2", "Official record: Asha has no active backlogs."],
  ]).decision, "insufficient_info");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires proficiency in Java."],
    ["D2", "Official record: Asha's skills: Python, SQL."],
  ]).decision, "ineligible");
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires candidates certified in AWS."],
    ["D2", "Official record: Asha is certified in AWS."],
  ]).decision, "eligible");
});

test("rumour policy and draft transcript carry no authority; policy split across documents", () => {
  const r = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "WhatsApp message: Nexa requires a CGPA of at least 9.0, a senior said."],
    ["D3", "Official record: Asha has a CGPA of 7.2."],
  ]);
  assert.equal(r.decision, "eligible"); eqSet(r.evidence, ["D1", "D3"]);
  assert.equal(run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Draft transcript: Asha has a CGPA of 9.0."],
  ]).decision, "insufficient_info");
  const split = run("Is Asha eligible for the Nexa drive?", [
    ["D1", "Final policy: Nexa requires a CGPA of at least 7.0."],
    ["D2", "Final policy: Nexa requires zero active backlogs."],
    ["D3", "Official record: Asha has a CGPA of 7.2."],
    ["D4", "Registrar record: Asha has no active backlogs."],
  ]);
  assert.equal(split.decision, "eligible"); eqSet(split.evidence, ["D1", "D2", "D3", "D4"]);
});

test("alternative input formats: records field, wrapped case, structured fields", () => {
  assert.equal(solve({ case_id: "A", question: "Is Asha eligible for the Nexa drive?", records: [
    { id: "D1", content: "Final policy: Nexa requires a CGPA of at least 7.0." },
    { id: "D2", content: "Official record: Asha has a CGPA of 7.2." },
  ]}).decision, "eligible");
  assert.equal(solve({ case: { case_id: "B", question: "Is Asha eligible for the Nexa drive?", documents: [
    { id: "D1", text: "Final policy: Nexa requires a CGPA of at least 7.0." },
    { id: "D2", text: "Official record: Asha has a CGPA of 6.0." },
  ]}}).decision, "ineligible");
  assert.equal(solve({ question: "Is Asha eligible for the Nexa drive?", documents: [
    { id: "D1", type: "Final policy", text: "Nexa requires a CGPA of at least 7.0." },
    { id: "D2", type: "Official record", student: "Asha", cgpa: 7.2 },
  ]}).decision, "eligible");
});

test("30-document packet, second noise shape: other students, companies, drafts, rumours", () => {
  const docs = [["D1", "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs."]];
  for (let i = 2; i <= 26; i++) {
    const noise = [
      `Draft policy: Nexa requires a CGPA of at least 9.${i % 10}.`,
      `Official record: Rohan has a CGPA of 9.9.`,
      `Final policy: Globex requires a CGPA of at least 9.5.`,
      `WhatsApp message: a friend said Asha has 5 active backlogs.`,
      `Notice: placement talk schedule update ${i}.`,
    ][i % 5];
    docs.push([`D${i}`, noise]);
  }
  docs.push(["D27", "Official record: Asha has a CGPA of 6.6."]);
  docs.push(["D28", "Registrar record: Asha has no active backlogs."]);
  docs.push(["D29", "Notice: canteen menu."]);
  docs.push(["D30", "Notice: library hours."]);
  const r = run("Is Asha eligible for the Nexa drive?", docs);
  assert.equal(r.decision, "ineligible");
  eqSet(r.evidence, ["D1", "D27"]);
});
