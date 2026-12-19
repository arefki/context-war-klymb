// Context War solver — Klymb Vibe Code Hackathon, Problem 1.
// Deterministic: classify authority, resolve corrections/conflicts,
// evaluate requirements, return the smallest proving evidence set (<=5 IDs).

const NUM_WORDS = { zero:0, no:0, none:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10 };
const num = (s) => {
  if (s == null) return null;
  s = String(s).trim().toLowerCase().replace(/,/g, "");
  if (s in NUM_WORDS) return NUM_WORDS[s];
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- input normalisation ----------
export function normaliseInput(body) {
  const b = body && typeof body === "object" ? (body.case && typeof body.case === "object" ? body.case : body) : {};
  const caseId = b.case_id ?? b.caseId ?? b.id ?? b.caseID ?? null;
  const question = String(b.question ?? b.query ?? b.prompt ?? "");
  let raw = b.documents ?? b.docs ?? b.records ?? b.packet ?? b.context ?? [];
  const docs = [];
  const push = (id, text) => {
    text = String(text ?? "").trim();
    if (!text) return;
    if (!id) { const m = text.match(/^\[?(D\d+)\]?\s*[:.\-]\s*/i); if (m) { id = m[1].toUpperCase(); text = text.slice(m[0].length); } }
    docs.push({ id: id ? String(id) : `D${docs.length + 1}`, text });
  };
  if (Array.isArray(raw)) {
    for (const d of raw) {
      if (typeof d === "string") push(null, d);
      else if (d && typeof d === "object") {
        const id = d.id ?? d.doc_id ?? d.document_id ?? d.docId ?? d.record_id ?? d.name ?? null;
        const parts = [d.title, d.type, d.source, d.date, d.text ?? d.content ?? d.body ?? d.value ?? d.description]
          .filter((x) => x != null && String(x).trim() !== "");
        // keep structured fields readable for the parser
        const extra = Object.entries(d)
          .filter(([k, v]) => !["id","doc_id","document_id","docId","record_id","name","title","type","source","date","text","content","body","value","description"].includes(k)
            && (typeof v === "string" || typeof v === "number" || typeof v === "boolean"))
          .map(([k, v]) => `${k}: ${v}`);
        push(id, [...parts, ...extra].join(". "));
      }
    }
  } else if (raw && typeof raw === "object") {
    for (const [id, v] of Object.entries(raw)) push(id, typeof v === "string" ? v : (v?.text ?? v?.content ?? JSON.stringify(v)));
  }
  return { caseId, question, docs };
}

// ---------- authority ----------
function classify(doc) {
  const t = doc.text.toLowerCase();
  const isDraft = /\b(draft|proposed|tentative|unapproved|not yet approved|preliminary)\b/.test(t);
  const isStale = /\b(expired|superseded|withdrawn|outdated|old|previous)\s+(policy|criteria|rules)\b/.test(t) || /\bpolicy\b[^.]{0,20}\b(expired|withdrawn|no longer (valid|applies))\b/.test(t);
  const isUpdatedPolicy = /\b(updated|revised|latest|new)\s+(policy|criteria|rules)\b/.test(t);
  const isFinal = /\b(final|approved|official policy|policy \(final\)|revised policy|updated policy|current policy)\b/.test(t);
  const isCorrection = /\b(correction|corrected|amended|amendment|rectified|supersedes|replaces the earlier|revised record|updated record)\b/.test(t);
  const isMessage = /\b(whatsapp|chat message|group chat|rumou?r|hearsay|friend (said|says|told)|senior (said|says|told)|heard that|social media|forwarded message|someone said|a student claims|claims that|message from a)\b/.test(t);
  const isPolicy = /\b(policy|eligibility|eligible if|requirements?|criteria|drive rules|selection criteria|shortlisting|must have|must be|requires?|minimum|at least|cut-?off)\b/.test(t)
    && !/\b(transcript|marksheet|student record|registrar)\b/.test(t);
  const isOfficial = /\b(official|registrar|transcript|marksheet|placement office|verified|certificate|university record|college record|erp record|system record)\b/.test(t);
  let authority = 60;
  if (isMessage) authority = 10;
  else if (isDraft || isStale) authority = 20;
  else if (isUpdatedPolicy) authority = 95;
  else if (isCorrection) authority = 100;
  else if (isFinal || isOfficial) authority = 90;
  else if (isPolicy) authority = 80;
  const dateM = doc.text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/) || doc.text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
  let date = null;
  if (dateM) date = dateM[1].length === 4 ? `${dateM[1]}-${dateM[2].padStart(2,"0")}-${dateM[3].padStart(2,"0")}` : `${dateM[3]}-${dateM[2].padStart(2,"0")}-${dateM[1].padStart(2,"0")}`;
  const supersedes = [...doc.text.matchAll(/\b(?:supersedes|replaces|corrects|amends)\s+(?:record\s+|document\s+)?(D\d+)\b/gi)].map((m) => m[1].toUpperCase());
  return { ...doc, isDraft, isStale, isUpdatedPolicy, isFinal, isCorrection, isMessage, isPolicy, isOfficial, authority, date, supersedes };
}

// ---------- attribute lexicon ----------
const NUM_ATTRS = [
  ["cgpa", /\b(c?gpa|grade point average)\b/i],
  ["tenth", /\b(10th|class\s*(10|x)|sslc|ssc|secondary school)\b/i],
  ["twelfth", /\b(12th|class\s*(12|xii)|hsc|higher secondary)\b/i],
  ["attendance", /\battendance\b/i],
  ["backlogs", /\b(active\s+)?(backlogs?|arrears?|standing arrears?)\b/i],
  ["aptitude", /\baptitude\b/i],
  ["coding_score", /\b(coding|programming)\s+(test\s+)?score\b/i],
  ["test_score", /\b(test|assessment|exam)\s+score\b/i],
  ["graduation_year", /\b(graduat\w+|batch|class of|passing out)\b/i],
  ["gap_years", /\bgap\b/i],
  ["offers", /\b(offers?\s+(received|in hand)|placement offers?|job offers?)\b/i],
  ["internship_months", /\binternship\b/i],
  ["credits", /\bcredits?\b/i],
  ["age", /\bage\b/i],
  ["percentage", /\b(percentage|aggregate|overall marks|marks)\b/i],
];
const BRANCHES = ["CSE","IT","ECE","EEE","ME","CE","AI","DS","AIML","CS","ISE","ETE","BT","CHE","AE","EE","EC","IS"];
const BRANCH_NAMES = { "computer science":"CSE","information technology":"IT","electronics and communication":"ECE","electronics":"ECE","electrical":"EEE","mechanical":"ME","civil":"CE","artificial intelligence":"AI","data science":"DS","biotechnology":"BT","chemical":"CHE" };
const DEGREES = ["B.Tech","M.Tech","B.E","M.E","BCA","MCA","B.Sc","M.Sc","BBA","MBA","PhD","B.Com","M.Com"];
const SKILLS = ["Java","Python","JavaScript","TypeScript","C++","C#","Go","Rust","SQL","React","Node","AWS","Azure","GCP","Machine Learning","Data Structures","DSA","HTML","CSS","Kotlin","Swift","PHP","Ruby","MongoDB","Docker","Kubernetes","Excel","Tableau","Power BI","Figma","AutoCAD","MATLAB","Linux","Git"];

function clauses(text) {
  // protect decimals (7.0) and degree abbreviations (B.Tech) from sentence splitting
  const safe = text.replace(/(\d)\.(\d)/g, "$1<dot>$2").replace(/\b([BM])\.(Tech|E|Sc|Com)\b/g, "$1<dot>$2");
  return safe.split(/[.;\n]+/).flatMap((s) => s.split(/\band\b(?=\s+(?:a\s+|an\s+|the\s+|no\s+|zero\s+|minimum|at\s|must|only|graduat|attendance|cgpa|gpa|backlog))/i))
    .map((s) => s.replace(/<dot>/g, ".").trim()).filter(Boolean);
}

function comparator(clause) {
  const t = clause.toLowerCase();
  // "students with CGPA below 7.0 are ineligible" states a floor, not a ceiling
  if (/\b(ineligible|not eligible|rejected|disqualified|barred|cannot apply|will not be (considered|shortlisted))\b/.test(t)) {
    if (/\b(below|less than|under|fewer than)\b/.test(t)) return ">=";
    if (/\b(more than|above|over|greater than|exceeds?)\b/.test(t)) return "<=";
  }
  if (/\b(at least|minimum|min\.?|no less than|or above|or higher|>=|≥|not below|above or equal)\b/.test(t)) return ">=";
  if (/\b(more than|greater than|above|over|>|exceeds?)\b/.test(t)) return ">";
  if (/\b(at most|maximum|max\.?|no more than|not more than|up to|or below|or less|<=|≤)\b/.test(t)) return "<=";
  if (/\b(less than|below|under|<|fewer than)\b/.test(t)) return "<";
  if (/\b(exactly|equal to|=)\b/.test(t)) return "==";
  return null;
}


// number nearest the attribute keyword, ignoring digits inside the keyword itself (the "12" in "12th")
function pickNumber(clause, re) {
  const kw = clause.match(re);
  if (!kw) return null;
  const kwStart = kw.index, kwEnd = kw.index + kw[0].length;
  let best = null, bestDist = 1e9;
  for (const m of clause.matchAll(/(\d+(?:\.\d+)?)/g)) {
    if (m.index >= kwStart && m.index < kwEnd) continue;
    const d = Math.abs(m.index - kwStart);
    if (d < bestDist) { bestDist = d; best = num(m[1]); }
  }
  if (best == null) {
    for (const m of clause.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/gi)) {
      const d = Math.abs(m.index - kwStart);
      if (d < bestDist) { bestDist = d; best = num(m[1]); }
    }
  }
  return best;
}

function extractRequirements(doc) {
  const reqs = [];
  for (const clause of clauses(doc.text)) {
    const t = clause.toLowerCase();
    // branch restriction
    if (/\b(branch|branches|department|stream|discipline|open to|only for)\b/.test(t)) {
      const found = new Set();
      for (const b of BRANCHES) if (new RegExp(`\\b${b}\\b`).test(clause)) found.add(b);
      for (const [name, code] of Object.entries(BRANCH_NAMES)) if (t.includes(name)) found.add(code);
      if (found.size) reqs.push({ attr: "branch", op: "in", value: [...found], docId: doc.id, raw: clause });
    }
    // degree restriction
    if (/\b(degree|programme|program|only|open to|students? of)\b/.test(t)) {
      const found = DEGREES.filter((d) => new RegExp(`\\b${esc(d)}\\b`, "i").test(clause));
      if (found.length && /\b(only|open to|eligible|degree|programme|program)\b/.test(t)) {
        reqs.push({ attr: "degree", op: "in", value: found.map((d) => d.toLowerCase()), docId: doc.id, raw: clause });
      }
    }
    // boolean / status requirements
    const boolReq = (attr, value) => reqs.push({ attr, op: "is", value, docId: doc.id, raw: clause });
    if (/\b(no|zero|without|must not have|not have|free of)\b[^.]{0,30}\b(disciplinary|discipline|suspension|debarred|misconduct)\b/.test(t)
        || /\b(disciplinary|debarred)\b[^.]{0,20}\b(not allowed|ineligible|disqualif)/.test(t)) { boolReq("disciplinary", false); continue; }
    if (/\b(not (already )?placed|unplaced|no (prior|existing|previous) offer|must not (already )?have an offer|already placed[^.]{0,25}(ineligible|not eligible|cannot|can't|barred))\b/.test(t)) { boolReq("placed", false); continue; }
    if (/\b(final[- ]year|final semester)\b/.test(t) && /\b(only|must|eligible|open)\b/.test(t)) { boolReq("final_year", true); continue; }
    if (/\b(completed|must have|required|mandatory)\b[^.]{0,30}\binternship\b/.test(t) && !/\b(month|week)/.test(t)) { boolReq("internship_done", true); continue; }
    if (/\b(no|zero|without)\b[^.]{0,15}\bgap\b/.test(t)) { reqs.push({ attr: "gap_years", op: "<=", value: 0, docId: doc.id, raw: clause }); continue; }
    // skill / certification requirement
    const skillM = clause.match(/\b(?:must (?:know|have|be proficient in)|proficiency in|knowledge of|skilled in|certified in|certification in|experience (?:in|with))\s+([A-Za-z+#. ]{2,30})/i);
    if (skillM) {
      const skill = SKILLS.find((s) => skillM[1].toLowerCase().includes(s.toLowerCase())) || skillM[1].trim().replace(/\s+(is|are|required).*$/i, "");
      if (skill) { reqs.push({ attr: `skill:${skill.toLowerCase()}`, op: "is", value: true, docId: doc.id, raw: clause }); continue; }
    }
    if (/\b(no|never|without)\b[^.]{0,20}\b(history of|past)\b[^.]{0,15}\b(backlog|arrear)/.test(t)
        || /\b(backlog|arrear) history\b[^.]{0,15}\b(not allowed|ineligible)/.test(t)) { boolReq("backlog_history", false); continue; }
    if (/\b(throughout|in all (academics|academic records))\b/.test(t)) {
      const v = pickNumber(clause, /throughout|academics/i);
      if (v != null) for (const attr of ["tenth", "twelfth", "percentage"]) reqs.push({ attr, op: ">=", value: v, docId: doc.id, raw: clause });
      continue;
    }
    // numeric requirements: every attribute named in the clause, value nearest its keyword
    const cmp = comparator(clause);
    const nums = [...clause.matchAll(/(\d+(?:\.\d+)?)\s*(%|percent)?/g)];
    for (const [attr, re] of NUM_ATTRS) {
      if (!re.test(clause)) continue;
      if (attr === "backlogs" && /\b(no|zero|without|nil)\b[^.]{0,20}\b(backlog|arrear)/.test(t)) {
        reqs.push({ attr, op: "<=", value: 0, docId: doc.id, raw: clause }); continue;
      }
      if (attr === "gap_years" && /\b(no|zero|without)\b[^.]{0,15}\bgap\b/.test(t)) continue; // handled above
      let value = pickNumber(clause, re);
      if (value == null) continue;
      if (attr === "graduation_year" && (value < 2020 || value > 2040)) continue;
      if (attr === "cgpa" && value > 10.5 && value <= 100 && /%|percent/.test(t)) value = value / 10;
      if (attr === "cgpa" && (value <= 0 || value > 10.5)) continue;
      if (attr === "internship_months" && /\bweek/.test(t)) value = Math.round(value / 4 * 10) / 10;
      const op = cmp || (attr === "graduation_year" ? "==" : ">=");
      reqs.push({ attr, op, value, docId: doc.id, raw: clause });
    }
  }
  // dedupe same attr+op+value
  const seen = new Set();
  return reqs.filter((r) => { const k = `${r.attr}|${r.op}|${JSON.stringify(r.value)}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

function extractFacts(doc) {
  const facts = [];
  const add = (attr, value, raw) => { if (value != null && value !== "") facts.push({ attr, value, docId: doc.id, authority: doc.authority, date: doc.date, correction: doc.isCorrection, raw }); };
  for (const clause of clauses(doc.text)) {
    const t = clause.toLowerCase();
    // numeric facts: attribute near a number
    for (const [attr, re] of NUM_ATTRS) {
      if (!re.test(clause)) continue;
      if (attr === "backlogs") {
        if (/\b(no|zero|nil|without|none)\b[^.]{0,25}\b(backlog|arrear)/.test(t) || /\b(backlog|arrear)s?\s*[:=]?\s*(none|zero|nil|0)\b/.test(t)) { add(attr, 0, clause); continue; }
        const m = clause.match(/(\d+|one|two|three|four|five)\s+(?:active\s+)?(?:backlogs?|arrears?)/i) || clause.match(/(?:backlogs?|arrears?)\s*[:=]?\s*(\d+|one|two|three|four|five)/i);
        if (m) { add(attr, num(m[1]), clause); continue; }
      }
      if (attr === "offers") {
        if (/\b(no|zero|none)\b[^.]{0,20}\boffers?\b/.test(t)) { add(attr, 0, clause); continue; }
        const m = clause.match(/(\d+|one|two|three)\s+(?:placement\s+|job\s+)?offers?/i);
        if (m) { add(attr, num(m[1]), clause); continue; }
      }
      if (attr === "gap_years") {
        if (/\b(no|zero|without)\b[^.]{0,15}\bgap\b/.test(t)) { add(attr, 0, clause); continue; }
        const m = clause.match(/(\d+|one|two|three)[- ]year\s+gap/i) || clause.match(/gap\s+(?:of\s+)?(\d+|one|two|three)\s+years?/i);
        if (m) { add(attr, num(m[1]), clause); continue; }
      }
      if (attr === "graduation_year") {
        const m = clause.match(/\b(20\d{2})\b/);
        if (m && /\b(graduat|batch|class of|passing)/i.test(clause)) { add(attr, num(m[1]), clause); continue; }
        continue;
      }
      if (attr === "internship_months") {
        const m = clause.match(/(\d+)\s*[- ]?month[^.]{0,20}internship/i) || clause.match(/internship[^.]{0,30}?(\d+)\s*months?/i);
        if (m) { add(attr, num(m[1]), clause); continue; }
        continue;
      }
      let best = pickNumber(clause, re);
      if (best != null) {
        if (attr === "cgpa" && best > 10.5 && best <= 100 && /%|percent/.test(t)) best = best / 10;
        if (attr === "cgpa" && (best <= 0 || best > 10.5)) continue;
        if ((attr === "attendance" || attr === "percentage" || attr === "tenth" || attr === "twelfth") && best > 100) continue;
        if (attr === "age" && (best < 15 || best > 60)) continue;
        add(attr, best, clause);
      }
    }
    // branch fact
    const branchField = clause.match(/\b(?:branch|department|stream|discipline)\s*[:=]?\s*([A-Za-z& ]{2,40})/i);
    let branch = null;
    if (branchField) {
      const v = branchField[1].trim().replace(/^(is|was|:|=)\s+/i, "");
      branch = BRANCHES.find((b) => new RegExp(`\\b${b}\\b`).test(v)) || Object.entries(BRANCH_NAMES).find(([n]) => v.toLowerCase().includes(n))?.[1] || null;
    }
    if (!branch) {
      const m = clause.match(new RegExp(`\\b(${BRANCHES.join("|")})\\s+(student|branch|department)\\b`));
      if (m) branch = m[1];
    }
    if (branch) add("branch", branch, clause);
    // degree fact
    const deg = DEGREES.find((d) => new RegExp(`\\b${esc(d)}\\b`, "i").test(clause));
    if (deg && /\b(student|degree|pursuing|enrolled|programme|program|final|year|batch|graduat)/i.test(clause)) add("degree", deg.toLowerCase(), clause);
    if (/\b(no|never|without|none)\b[^.]{0,20}\b(history of|past)?\s*(backlog|arrear)/.test(t) && /\b(history|never had|ever)\b/.test(t)) add("backlog_history", false, clause);
    else if (/\b(had|history of)\b[^.]{0,20}\b(backlog|arrear)/.test(t)) add("backlog_history", true, clause);
    // boolean facts
    if (/\b(no|none|nil|without|never)\b[^.]{0,25}\b(disciplinary|discipline|suspension|debarred|misconduct)\b/.test(t)
        || /\b(disciplinary|discipline)\s*(record|action|history)?\s*[:=]\s*(none|clean|nil|no)\b/.test(t)
        || /\bclean disciplinary\b/.test(t)) add("disciplinary", false, clause);
    else if (/\b(suspended|debarred|disciplinary action (was|has been) taken|found guilty of misconduct|active disciplinary)\b/.test(t)) add("disciplinary", true, clause);
    if (/\b(already placed|placed at|placed in|has (an?|one|two|\d+) (placement |job )?offer|offer from|accepted an offer)\b/.test(t)
        && !/\b(not|no|never|yet to be) placed\b/.test(t)) add("placed", true, clause);
    else if (/\b(not (yet )?placed|unplaced|no offers? (yet|so far)?|yet to be placed)\b/.test(t)) add("placed", false, clause);
    if (/\bfinal[- ]year\b/.test(t)) add("final_year", true, clause);
    else if (/\b(first|second|third)[- ]year\b/.test(t)) add("final_year", false, clause);
    if (/\b(completed|did|done|finished)\b[^.]{0,25}\binternship\b/.test(t) || /\binternship\s*[:=]\s*(completed|yes|done)\b/.test(t)) add("internship_done", true, clause);
    else if (/\b(no|never did|not done|without)\b[^.]{0,15}\binternship\b/.test(t)) add("internship_done", false, clause);
    // skills
    const skillList = clause.match(/\b(?:skills?|proficient in|knows|certified in|certification in|experience (?:in|with))\s*[:=]?\s*([^.;]+)/i);
    if (skillList) {
      for (const s of SKILLS) if (new RegExp(`\\b${esc(s)}\\b`, "i").test(skillList[1])) add(`skill:${s.toLowerCase()}`, true, clause);
      add("__skill_list__", true, clause);
    }
  }
  return facts;
}

// ---------- question parsing ----------
function parseQuestion(q) {
  let student = null;
  const sm = q.match(/\b(?:[Ii]s|[Dd]oes|[Cc]an|[Ww]ill|[Ss]hould)\s+([A-Z][a-z]+)\b/) || q.match(/\bstudent\s+(?:named\s+)?([A-Z][a-z]+)\b/) || q.match(/\b([A-Z][a-z]+)(?:'s| is| has)\b/);
  if (sm && !/^(The|This|That|Which|What|Does|Is|Can)$/.test(sm[1])) student = sm[1];
  let company = null;
  const cm = q.match(/\bfor\s+(?:the\s+)?([A-Z][A-Za-z0-9.&-]*(?:\s+[A-Z][A-Za-z0-9.&-]*)*?)\s+(?:drive|placement|role|company|recruitment|internship)\b/)
    || q.match(/\b([A-Z][A-Za-z0-9.&-]*)\s+(?:drive|placement drive)\b/)
    || q.match(/\beligible\s+for\s+([A-Z][A-Za-z0-9.&-]*)\b/);
  if (cm && !/^(The|A|This|Placement|Campus)$/i.test(cm[1])) company = cm[1].trim();
  return { student, company };
}

function docAboutOtherStudent(doc, student) {
  if (!student) return false;
  if (new RegExp(`\\b${esc(student)}\\b`).test(doc.text)) return false;
  const stop = /^(The|This|Official|Final|Draft|Policy|Correction|Note|Record|Placement|Registrar|University|College|Company|Eligibility|Student|Attendance|Branch|Department|Skills|Internship|Disciplinary)$/;
  for (const m of doc.text.matchAll(/\b([A-Z][a-z]+)(?:'s|\s+has|\s+is|\s+scored|\s+secured)\b/g)) {
    if (m[1] !== student && !stop.test(m[1])) return true;
  }
  const field = doc.text.match(/\bstudent\s*[:=]\s*([A-Z][a-z]+)\b/i);
  return !!(field && field[1] !== student);
}

function policyForOtherCompany(doc, company) {
  if (!company) return false;
  if (new RegExp(`\\b${esc(company)}\\b`, "i").test(doc.text)) return false;
  const names = [
    ...doc.text.matchAll(/\b([A-Z][A-Za-z0-9.&-]*)\s+(?:policy|eligibility criteria|drive|placement criteria|requirements|requires)\b/g),
    ...doc.text.matchAll(/\bpolicy\s*[:\-]\s*([A-Z][A-Za-z0-9.&-]*)\b/g),
    ...doc.text.matchAll(/\bfor\s+(?:the\s+)?([A-Z][A-Za-z0-9.&-]*)\s+(?:drive|placement)\b/g),
  ].map((m) => m[1]);
  return names.some((n) => n.toLowerCase() !== company.toLowerCase()
    && !/^(The|Final|Draft|Official|Placement|Campus|Company|Eligibility|Revised|Updated|Current)$/i.test(n));
}

// ---------- resolution ----------
function resolveFacts(facts, docsById) {
  // explicit supersession removes the superseded doc's facts
  const superseded = new Set();
  for (const d of docsById.values()) for (const id of d.supersedes) superseded.add(id);
  const byDocAttr = new Map();
  for (const f of facts) byDocAttr.set(`${f.docId}|${f.attr}`, f);
  const usable = [...byDocAttr.values()].filter((f) => f.authority >= 30 && !superseded.has(f.docId));
  const byAttr = new Map();
  for (const f of usable) { if (!byAttr.has(f.attr)) byAttr.set(f.attr, []); byAttr.get(f.attr).push(f); }
  const resolved = new Map(); // attr -> {status:'ok'|'conflict', fact?, conflicts?}
  for (const [attr, list] of byAttr) {
    const topAuth = Math.max(...list.map((f) => f.authority));
    let top = list.filter((f) => f.authority === topAuth);
    // corrections beat same-tier non-corrections
    if (top.some((f) => f.correction)) top = top.filter((f) => f.correction);
    // latest date wins among dated top-tier facts
    const dated = top.filter((f) => f.date);
    if (dated.length && dated.length === top.length) {
      const latest = dated.map((f) => f.date).sort().at(-1);
      top = top.filter((f) => f.date === latest);
    }
    const values = [...new Set(top.map((f) => JSON.stringify(f.value)))];
    if (values.length > 1) resolved.set(attr, { status: "conflict", conflicts: top });
    else resolved.set(attr, { status: "ok", fact: top[0] });
  }
  return resolved;
}

function check(req, fact) {
  const v = fact.value;
  switch (req.op) {
    case ">=": return v >= req.value;
    case ">": return v > req.value;
    case "<=": return v <= req.value;
    case "<": return v < req.value;
    case "==": return v === req.value;
    case "in": return req.value.includes(v);
    case "is": return v === req.value;
    default: return false;
  }
}

export function solve(body) {
  const { caseId, question, docs: rawDocs } = normaliseInput(body);
  const docs = rawDocs.map(classify);
  const docsById = new Map(docs.map((d) => [d.id, d]));
  const { student, company } = parseQuestion(question);

  const policyDocs = docs.filter((d) => d.isPolicy && !d.isMessage && !policyForOtherCompany(d, company));
  const finalPolicies = policyDocs.filter((d) => !d.isDraft && !d.isStale);
  const draftOnly = finalPolicies.length === 0 && policyDocs.length > 0;
  const activePolicies = draftOnly ? policyDocs : finalPolicies;

  let requirements = [];
  for (const d of activePolicies) requirements.push(...extractRequirements(d));
  // conflicting requirements for same attr from different policies: strictest wins
  // only when one is final/updated; equal-authority conflict -> keep both, flag later.
  const reqByAttr = new Map();
  for (const r of requirements) { if (!reqByAttr.has(r.attr)) reqByAttr.set(r.attr, []); reqByAttr.get(r.attr).push(r); }
  requirements = [];
  const reqConflicts = [];
  for (const [attr, list] of reqByAttr) {
    const uniq = [...new Map(list.map((r) => [`${r.op}|${JSON.stringify(r.value)}`, r])).values()];
    if (uniq.length === 1) { requirements.push(uniq[0]); continue; }
    const auth = (r) => docsById.get(r.docId)?.authority ?? 0;
    const top = Math.max(...uniq.map(auth));
    const topReqs = uniq.filter((r) => auth(r) === top);
    if (topReqs.length === 1) requirements.push(topReqs[0]);
    else { requirements.push(topReqs[0]); reqConflicts.push({ attr, reqs: topReqs }); }
  }

  // policy documents state requirements, not student facts — never read facts from them
  const factDocs = docs.filter((d) => !docAboutOtherStudent(d, student) && !(d.isPolicy && !d.isCorrection));
  const allFacts = factDocs.flatMap(extractFacts);
  const resolved = resolveFacts(allFacts, docsById);
  const hasSkillList = resolved.get("__skill_list__")?.status === "ok";

  const evaluations = requirements.map((req) => {
    if (draftOnly) return { req, status: "unknown", why: "only a draft policy states this requirement" };
    if (reqConflicts.some((c) => c.attr === req.attr)) return { req, status: "conflict", why: "equal-authority policies disagree", conflictDocs: reqConflicts.find((c) => c.attr === req.attr).reqs.map((r) => r.docId) };
    const r = resolved.get(req.attr);
    if (!r) {
      if (req.attr.startsWith("skill:") && hasSkillList) {
        const listFact = resolved.get("__skill_list__").fact;
        return { req, status: "fail", fact: listFact, why: "official skill list does not include the required skill" };
      }
      return { req, status: "unknown", why: "no authoritative record proves this" };
    }
    if (r.status === "conflict") return { req, status: "conflict", why: "authoritative records disagree", conflictDocs: r.conflicts.map((f) => f.docId) };
    const pass = check(req, r.fact);
    return { req, status: pass ? "pass" : "fail", fact: r.fact, why: pass ? "requirement met" : "proven disqualifier" };
  });

  let decision, evidence = [], explanation;
  const fails = evaluations.filter((e) => e.status === "fail");
  const unknowns = evaluations.filter((e) => e.status === "unknown" || e.status === "conflict");

  if (requirements.length === 0) {
    decision = "insufficient_info";
    const pick = policyDocs[0] || docs.find((d) => /eligib|policy|criteria/i.test(d.text)) || docs[0];
    evidence = pick ? [pick.id] : [];
    explanation = "No authoritative policy requirement could be extracted from the packet, so eligibility cannot be proven either way.";
  } else if (fails.length) {
    decision = "ineligible";
    const f = fails[0];
    evidence = [...new Set([f.req.docId, f.fact.docId])];
    explanation = `Proven disqualifier: ${f.req.raw} — record ${f.fact.docId} shows ${f.req.attr} = ${JSON.stringify(f.fact.value)}. One proven disqualifier is enough.`;
  } else if (unknowns.length) {
    decision = "insufficient_info";
    const ids = [];
    for (const u of unknowns) {
      ids.push(u.req.docId);
      if (u.conflictDocs) ids.push(...u.conflictDocs);
    }
    evidence = [...new Set(ids)].slice(0, 5);
    explanation = unknowns.map((u) => `${u.req.attr}: ${u.why}`).join("; ") + ". No proven disqualifier, but eligibility is not proven.";
  } else {
    decision = "eligible";
    const ids = [];
    for (const e of evaluations) { ids.push(e.req.docId); }
    for (const e of evaluations) { ids.push(e.fact.docId); }
    evidence = [...new Set(ids)].slice(0, 5);
    explanation = `Every requirement in the authoritative policy is met by an authoritative record (${evaluations.map((e) => e.req.attr).join(", ")}). Drafts and unofficial messages were ignored.`;
  }

  // validity guard: 1-5 distinct known IDs, always
  evidence = [...new Set(evidence)].filter((id) => docsById.has(id)).slice(0, 5);
  if (!evidence.length && docs.length) evidence = [docs[0].id];

  return {
    ...(caseId != null ? { case_id: caseId } : {}),
    decision,
    evidence,
    explanation,
    checks: evaluations.map((e) => ({ requirement: e.req.raw, attribute: e.req.attr, status: e.status, policy_doc: e.req.docId, record_doc: e.fact?.docId ?? null, why: e.why })),
  };
}
