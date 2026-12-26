import test from "node:test";
import assert from "node:assert/strict";
import {parseScientificNames as parse} from "specimen-scientific-name-parser";

function check(text) {
  const result = parse(text);
  assert.deepEqual(parse(text), result, "deterministic");
  let cursor = 0;
  for (const h of result.hits) {
    assert.ok(h.start >= cursor && h.end > h.start);
    assert.equal(text.slice(h.start, h.end), h.raw);
    cursor = h.end;
    assert.deepEqual(h.alternatives, []);
    if (h.status === "review") { assert.equal(h.value, null); assert.ok(h.warnings.length); }
    else { assert.equal(h.status, "parsed"); assert.deepEqual(h.warnings, []); }
  }
  return result.hits;
}
function one(text) { const hits = check(text); assert.equal(hits.length, 1); return hits[0]; }
test("binomial has null absent fields and stable schema", () => {
  assert.deepEqual(one("Papilio machaon").value, {genus:"Papilio",species:"machaon",infraspecific:null,
    rank:null,qualifier:null,authorship:null,canonical:"Papilio machaon"});
});
for (const qualifier of ["cf.", "aff."]) test("qualifier " + qualifier, () => {
  const h = one("Determination: Carabus " + qualifier + " auratus");
  assert.equal(h.value.qualifier, qualifier);
  assert.equal(h.value.canonical, "Carabus auratus");
});
for (const [text, expected] of [
  ["Papilio machaon Linnaeus, 1758","Linnaeus, 1758"],
  ["Pieris rapae (Linnaeus, 1758)","(Linnaeus, 1758)"],
  ["Carabus auratus (A. Müller & Dupont, 1891)","(A. Müller & Dupont, 1891)"],
]) test("authorship: " + text, () => {
  const hit = one(text); assert.equal(hit.value.authorship, expected); assert.equal(hit.raw, text);
});
test("explicit rank only", () => {
  const h = one("Papilio machaon subsp. hippocrates");
  assert.equal(h.value.infraspecific, "hippocrates"); assert.equal(h.value.rank, "subsp.");
  assert.equal(h.value.canonical, h.raw);
});
for (const [s, code] of [["Papilio sp.","INCOMPLETE_NAME"],["P. machaon","ABBREVIATED_GENUS"],
  ["Carabus auratus var. testaceus","UNSUPPORTED_RANK"],["Papilio machaon subsp.","UNSUPPORTED_RANK"],
  ["Papilio machaon hippocrates","POSSIBLE_UNRANKED_EPITHET"],
  ["Pieris rapae (Linnaeus, 1758","UNSUPPORTED_AUTHORSHIP"]]) {
  test("review, not a partial success: " + s, () => {
    const h = one(s); assert.equal(h.status,"review"); assert.deepEqual(h.warnings,[code]); assert.equal(h.raw,s);
  });
}
for (const role of ["leg.","det.","coll."]) test("stop before " + role, () => {
  const hits = check("Carabus auratus " + role + " A. Example, 1988");
  assert.equal(hits.length,1); assert.equal(hits[0].raw,"Carabus auratus"); assert.equal(hits[0].value.authorship,null);
});
test("never borrow an author from another line", () => {
  const [h] = check("Pieris rapae\r\nLinnaeus, 1758"); assert.equal(h.value.authorship,null);
});
test("UTF-16 offsets; width folding; CRLF; mixed scripts; multiple names", () => {
  const input = "📌e\u0301：Ｐｉｅｒｉｓ　ｒａｐａｅ　（Ｌｉｎｎａｅｕｓ，　１７５８）\r\n採集：Carabus auratus; P. machaon";
  const [a,b,c] = check(input); assert.equal(a.start,5); assert.equal(a.value.canonical,"Pieris rapae");
  assert.equal(a.value.authorship,"（Ｌｉｎｎａｅｕｓ，　１７５８）");
  assert.equal(b.value.canonical,"Carabus auratus"); assert.equal(c.status,"review");
});
test("same-line conjunction retains both independent names", () => {
  assert.deepEqual(check("Papilio xuthus and Pieris rapae").map(h=>h.raw),["Papilio xuthus","Pieris rapae"]);
});
test("non-names, no partial word matches, empty input", () => {
  for (const s of ["", " \t\r\n", "Tokyo Station; No. 1985", "12Papilio machaon", "Carabus auratus234"]) assert.deepEqual(check(s),[]);
});
test("type errors", () => { for (const x of [null,12,[],{}]) assert.throws(()=>parse(x),TypeError); });

test("damaged or undated author strings are not successful prefixes", () => {
  for (const name of ["Carabus auratus Demo", "Carabus auratus Demo, 186?", "Carabus auratus Demo (1800)"]) {
    const h=one(name); assert.equal(h.raw,name); assert.deepEqual(h.warnings,["UNSUPPORTED_AUTHORSHIP"]);
  }
});
test("broken author stops before collector marker", () => {
  const h=one("Carabus auratus (Demo, 1770 leg. A. Example");
  assert.equal(h.status,"review"); assert.equal(h.raw,"Carabus auratus (Demo, 1770");
});

test("complex attribution and hybrid are kept as review spans", () => {
  for (const [s,code] of [
    ["Papilio machaon Linnaeus in Example, 1758","UNSUPPORTED_AUTHORSHIP"],
    ["Carabus auratus × Carabus testaceus","UNSUPPORTED_HYBRID"]]) {
    const h=one(s); assert.equal(h.raw,s); assert.deepEqual(h.warnings,[code]);
  }
});
test("spec examples: Papilio cf./aff. machaon and subsp. with authorship", () => {
  const cf = one("Papilio cf. machaon");
  assert.equal(cf.value.canonical, "Papilio machaon");
  assert.equal(cf.value.qualifier, "cf.");
  assert.equal(cf.value.authorship, null);
  const aff = one("Papilio aff. machaon");
  assert.equal(aff.value.canonical, "Papilio machaon");
  assert.equal(aff.value.qualifier, "aff.");
  const sub1 = one("Papilio cf. machaon subsp. hippocrates Linnaeus, 1758");
  assert.equal(sub1.value.canonical, "Papilio machaon subsp. hippocrates");
  assert.equal(sub1.value.qualifier, "cf.");
  assert.equal(sub1.value.rank, "subsp.");
  assert.equal(sub1.value.infraspecific, "hippocrates");
  assert.equal(sub1.value.authorship, "Linnaeus, 1758");
  const sub2 = one("Papilio machaon subsp. hippocrates (Linnaeus, 1758)");
  assert.equal(sub2.value.canonical, "Papilio machaon subsp. hippocrates");
  assert.equal(sub2.value.authorship, "(Linnaeus, 1758)");
});
test("role boundaries after authorship and sp.", () => {
  const a = one("Papilio machaon Linnaeus, 1758 leg. A. Example");
  assert.equal(a.raw, "Papilio machaon Linnaeus, 1758");
  assert.equal(a.value.authorship, "Linnaeus, 1758");
  const b = one("Pieris rapae (Linnaeus, 1758) det. B. Example");
  assert.equal(b.raw, "Pieris rapae (Linnaeus, 1758)");
  assert.equal(b.value.authorship, "(Linnaeus, 1758)");
  const c = one("Papilio machaon subsp. hippocrates coll. C. Example");
  assert.equal(c.raw, "Papilio machaon subsp. hippocrates");
  assert.equal(c.value.infraspecific, "hippocrates");
  const d = one("Papilio sp. leg. A. Example");
  assert.equal(d.raw, "Papilio sp.");
  assert.equal(d.status, "review");
  assert.deepEqual(d.warnings, ["INCOMPLETE_NAME"]);
});
test("malformed year counts in authorship never return partial success", () => {
  for (const s of ["Papilio machaon Linnaeus, 17589", "Papilio machaon Linnaeus, 58"]) {
    const h = one(s);
    assert.equal(h.status, "review", s);
    assert.equal(h.raw, s);
    assert.deepEqual(h.warnings, ["UNSUPPORTED_AUTHORSHIP"]);
  }
});
test("abbreviated genus with qualifier/authorship and incomplete qualified species", () => {
  const a = one("P. cf. machaon");
  assert.equal(a.status, "review");
  assert.deepEqual(a.warnings, ["ABBREVIATED_GENUS"]);
  const b = one("Papilio cf. sp.");
  assert.equal(b.status, "review");
  assert.deepEqual(b.warnings, ["INCOMPLETE_NAME"]);
  const c = one("P. machaon (Linnaeus, 1758)");
  assert.equal(c.status, "review");
  assert.equal(c.raw, "P. machaon (Linnaeus, 1758)");
  assert.deepEqual(c.warnings, ["ABBREVIATED_GENUS"]);
});
test("fullwidth qualifier name, long unmatched input, and documented prose limitation", () => {
  const fw = one("Ｐａｐｉｌｉｏ　ｃｆ．　ｍａｃｈａｏｎ");
  assert.equal(fw.value.canonical, "Papilio machaon");
  assert.equal(fw.value.qualifier, "cf.");
  assert.deepEqual(check("Tokyo Station 1985; ".repeat(1000)), []);
  // Known limitation documented in README: plain capitalized English pair shares binomial syntax.
  const prose = one("Summer garden");
  assert.equal(prose.status, "parsed");
  assert.equal(prose.value.canonical, "Summer garden");
});
test("authored hybrid formulas are single review hits without parsed parents", () => {
  for (const s of [
    "Carabus auratus Linnaeus, 1758 × Carabus testaceus",
    "Carabus auratus (Example, 1901) × Carabus testaceus (Other, 1902)",
    "Carabus auratus Linnaeus, 1758 x Carabus testaceus (Other, 1902)",
    "Carabus auratus x Carabus testaceus",
    "Carabus auratus subsp. alpha (Example, 1901) × Carabus testaceus subsp. beta (Other, 1902)",
  ]) {
    const h = one(s);
    assert.equal(h.status, "review", s);
    assert.equal(h.value, null, s);
    assert.equal(h.raw, s, s);
    assert.deepEqual(h.warnings, ["UNSUPPORTED_HYBRID"], s);
    assert.deepEqual(h.alternatives, [], s);
  }
});
test("authored hybrid stops at semicolon, newline, and collector markers", () => {
  const semi = check("Carabus auratus Linnaeus, 1758 × Carabus testaceus; Papilio machaon");
  assert.equal(semi.length, 2);
  assert.equal(semi[0].status, "review");
  assert.equal(semi[0].raw, "Carabus auratus Linnaeus, 1758 × Carabus testaceus");
  assert.deepEqual(semi[0].warnings, ["UNSUPPORTED_HYBRID"]);
  assert.equal(semi[1].status, "parsed");
  assert.equal(semi[1].raw, "Papilio machaon");

  const nl = check("Carabus auratus (Example, 1901) × Carabus testaceus (Other, 1902)\r\nPieris rapae");
  assert.equal(nl.length, 2);
  assert.equal(nl[0].status, "review");
  assert.equal(nl[0].raw, "Carabus auratus (Example, 1901) × Carabus testaceus (Other, 1902)");
  assert.deepEqual(nl[0].warnings, ["UNSUPPORTED_HYBRID"]);
  assert.equal(nl[1].status, "parsed");
  assert.equal(nl[1].raw, "Pieris rapae");

  const role = one("Carabus auratus Linnaeus, 1758 × Carabus testaceus leg. A. Example");
  assert.equal(role.status, "review");
  assert.equal(role.raw, "Carabus auratus Linnaeus, 1758 × Carabus testaceus");
  assert.deepEqual(role.warnings, ["UNSUPPORTED_HYBRID"]);
});
test("non-hybrid ASCII x does not swallow unrelated names or conjunctions", () => {
  const hits = check("Papilio machaon x and Pieris rapae");
  assert.deepEqual(hits.map(h => h.raw), ["Papilio machaon", "Pieris rapae"]);
  assert.deepEqual(hits.map(h => h.status), ["parsed", "parsed"]);
});
test("emoji, fullwidth, and CRLF with authored hybrid preserve exact UTF-16 spans", () => {
  const hybrid = "Ｃａｒａｂｕｓ　ａｕｒａｔｕｓ　Ｌｉｎｎａｅｕｓ，　１７５８　×　Ｃａｒａｂｕｓ　ｔｅｓｔａｃｅｕｓ";
  const text = "📌e\u0301\r\n" + hybrid + "\r\nPapilio machaon";
  const hits = check(text);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].raw, hybrid);
  assert.equal(hits[0].status, "review");
  assert.deepEqual(hits[0].warnings, ["UNSUPPORTED_HYBRID"]);
  assert.equal(hits[1].raw, "Papilio machaon");
  assert.equal(hits[1].status, "parsed");
});
test("issue #1: trailing hybrid marker stays in a single review span", () => {
  for (const s of [
    "Carabus auratus ×",
    "Carabus auratus Linnaeus, 1758 ×",
    "Carabus auratus (Example, 1901) ×",
    "Carabus auratus x",
  ]) {
    const h = one(s);
    assert.equal(h.raw, s, s);
    assert.equal(h.status, "review", s);
    assert.equal(h.value, null, s);
    assert.deepEqual(h.warnings, ["UNSUPPORTED_HYBRID"], s);
    assert.deepEqual(h.alternatives, [], s);
  }

  for (const sep of ["; ", "\r\n"]) {
    const hits = check("Carabus auratus ×" + sep + "Papilio machaon");
    assert.equal(hits.length, 2, JSON.stringify(sep));
    assert.equal(hits[0].raw, "Carabus auratus ×");
    assert.equal(hits[0].status, "review");
    assert.deepEqual(hits[0].warnings, ["UNSUPPORTED_HYBRID"]);
    assert.equal(hits[1].raw, "Papilio machaon");
    assert.equal(hits[1].status, "parsed");
  }

  const role = one("Carabus auratus × leg. A. Example");
  assert.equal(role.raw, "Carabus auratus ×");
  assert.equal(role.status, "review");
  assert.deepEqual(role.warnings, ["UNSUPPORTED_HYBRID"]);

  const complete = one("Carabus auratus × Carabus testaceus");
  assert.equal(complete.status, "review");
  assert.deepEqual(complete.warnings, ["UNSUPPORTED_HYBRID"]);

  const uni = "📌e\u0301\r\nＣａｒａｂｕｓ　ａｕｒａｔｕｓ　×\r\nPapilio machaon";
  const uh = check(uni);
  assert.equal(uh.length, 2);
  assert.equal(uh[0].raw, "Ｃａｒａｂｕｓ　ａｕｒａｔｕｓ　×");
  assert.equal(uh[0].status, "review");
  assert.deepEqual(uh[0].warnings, ["UNSUPPORTED_HYBRID"]);
  assert.equal(uh[1].raw, "Papilio machaon");
  assert.equal(uh[1].status, "parsed");
});
