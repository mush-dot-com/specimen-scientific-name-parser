// Fold only one-code-unit width variants. Do not apply whole-string NFKC:
// it changes the length of some ligatures/combining sequences, breaking spans.
function foldWidth(text) {
  return text.replace(/[\uFF01-\uFF5E\u3000]/g, c =>
    c === "\u3000" ? " " : String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
}

const SEP = String.raw`[ \t]+`;
const EPITHET = String.raw`[a-z]{2,}(?:-[a-z]+)*`;
const END = String.raw`(?![\p{Script=Latin}\p{M}\d_-])`;
// Global/sticky regex objects are created per call, never shared across runs.
const HEAD = [
  String.raw`(?<![\p{Script=Latin}\p{M}\d_.-])(?<genus>[A-Z][a-z]+|[A-Z]\.)`, SEP,
  "(?:(?<qualifier>cf\\.|aff\\.)" + SEP + ")?",
  "(?<species>spp?\\.|" + EPITHET + ")", END,
].join("");
const SUBSPECIES = new RegExp("^" + SEP + "(subsp\\.)" + SEP + "(" + EPITHET + ")" + END, "u");
const ROLE = /^[ \t]+(?:leg|det|coll)\./i;
const OTHER_RANK = new RegExp("^" + SEP + "(?:subsp|ssp|var|subvar|forma|f|subgen)\\.(?:" + SEP + EPITHET + END + ")?", "u");
// Deliberately small grammar: an author surname with optional initials or
// particles, optionally paired with another surname; a 4-digit year is required.
const SURNAME = String.raw`(?:[A-Z]\.[ \t]*){0,3}(?:(?:de|van|von|der|la|le)[ \t]+){0,2}\p{Lu}[\p{L}\p{M}’'-]+`;
const AUTHOR = SURNAME + "(?:" + SEP + "(?:&|et|and)" + SEP + SURNAME + ")?";
const CITATION = AUTHOR + String.raw`(?:[ \t]*,[ \t]*|[ \t]+)\d{4}(?![\p{L}\p{M}\d])`;
// Keep unrecognised authority-shaped tails for manual review rather than
// reporting a successful prefix and leaving its year to another parser.
const SUSPECT_AUTHORITY = new RegExp("^" + SEP + "(" + AUTHOR + ")(?:[ \\t]*,[ \\t]*[0-9?]+[a-z]?|[ \\t]*\\([0-9?]+\\)|(?=[ \\t]*(?:$|[;|\\r\\n])))", "u");
const COMPOSITE_AUTHOR = new RegExp("^" + SEP + AUTHOR + SEP + "(?:in|ex|et[ \\t]+al\\.)" + "(?:" + SEP + SURNAME + ")?(?:[ \\t]*,[ \\t]*\\d{4})?", "u");
const HYBRID_TAIL = new RegExp("^" + SEP + "(?:×|x)" + SEP + "(?:(?<genus>[A-Z][a-z]+|[A-Z]\\.)" + SEP + ")?(?:(?:cf\\.|aff\\.)" + SEP + ")?(?<species>spp?\\.|" + EPITHET + ")" + END, "u");
const TRAILING_HYBRID = new RegExp("^" + SEP + "(?:×(?![\\p{Script=Latin}\\p{M}\\d_-])|x(?=[ \\t]*(?:$|[;|\\r\\n])))", "u");
const AUTHORSHIP = new RegExp("^[ \\t]+(?:\\((" + CITATION + ")\\)|(" + CITATION + "))", "u");
const BARE_THIRD = new RegExp("^" + SEP + "(" + EPITHET + ")" + END, "u");
// These are prose separators rather than epithets in the offline prototype.
const CONNECTORS = new Set(["and", "or", "with", "from", "in", "at", "on", "was", "is", "has", "collected", "identified"]);
const NOT_EPITHETS = new Set(["cf", "aff", "sp", "spp", "leg", "det", "coll", "subsp", "ssp", "var", "species"]);
const NOT_GENERA = new Set(["The", "This", "That", "No", "Label", "Collector", "Locality"]);
function review(start, end, text, code) {
  return {start, end, raw:text.slice(start, end), status:"review", value:null, alternatives:[], warnings:[code]};
}

function consumeRank(folded, end) {
  const tail = folded.slice(end);
  const sub = SUBSPECIES.exec(tail);
  const other = OTHER_RANK.exec(tail);
  if (sub && !NOT_EPITHETS.has(sub[2]) && !CONNECTORS.has(sub[2])) {
    return { end: end + sub[0].length, rank: sub[1], infraspecific: sub[2], warning: null };
  }
  if (other) {
    return { end: end + other[0].length, rank: null, infraspecific: null, warning: "UNSUPPORTED_RANK" };
  }
  return { end, rank: null, infraspecific: null, warning: null };
}

function consumeAuthorship(folded, text, end, allowBareThird) {
  const tail = folded.slice(end);
  if (ROLE.test(tail)) return { end, authorship: null, warning: null };
  const citation = AUTHORSHIP.exec(tail);
  const suspectAuthority = COMPOSITE_AUTHOR.exec(tail) ?? SUSPECT_AUTHORITY.exec(tail);
  const third = allowBareThird ? BARE_THIRD.exec(tail) : null;
  if (citation) {
    const first = citation[0].search(/\S/);
    return {
      end: end + citation[0].length,
      authorship: text.slice(end + first, end + citation[0].length),
      warning: null,
    };
  }
  if (suspectAuthority) {
    return { end: end + suspectAuthority[0].length, authorship: null, warning: "UNSUPPORTED_AUTHORSHIP" };
  }
  if (third && !CONNECTORS.has(third[1]) && !NOT_EPITHETS.has(third[1])) {
    return { end: end + third[0].length, authorship: null, warning: "POSSIBLE_UNRANKED_EPITHET" };
  }
  if (/^[ \t]+\([ \t]*\p{Lu}/u.test(tail)) {
    const fragment = /^[ \t]+\([^);|\r\n]*\)?/u.exec(tail)[0];
    return {
      end: end + fragment.split(/[ \t]+(?:leg|det|coll)\./i, 1)[0].length,
      authorship: null,
      warning: "UNSUPPORTED_AUTHORSHIP",
    };
  }
  return { end, authorship: null, warning: null };
}

export function parseScientificNames(text) {
  if (typeof text !== "string") throw new TypeError("parseScientificNames expects a string");
  const folded = foldWidth(text);
  const head = new RegExp(HEAD, "gu");
  const hits = [];
  let m;
  while ((m = head.exec(folded))) {
    const {genus, qualifier = null, species} = m.groups;
    if (NOT_GENERA.has(genus) || NOT_EPITHETS.has(species) || CONNECTORS.has(species)) {
      // A discarded English word can precede a genuine candidate.
      head.lastIndex = m.index + genus.length;
      continue;
    }
    const start = m.index;
    let end = head.lastIndex;
    let warning = genus.endsWith(".") ? "ABBREVIATED_GENUS" : null;
    if (species === "sp." || species === "spp.") warning ??= "INCOMPLETE_NAME";
    let rank = null, infraspecific = null, authorship = null;
    // All optional parts must be contiguous and never cross a newline.
    const r1 = consumeRank(folded, end);
    end = r1.end;
    rank = r1.rank;
    infraspecific = r1.infraspecific;
    if (r1.warning) warning ??= r1.warning;

    const a1 = consumeAuthorship(folded, text, end, true);
    end = a1.end;
    authorship = a1.authorship;
    if (a1.warning) warning ??= a1.warning;

    // Recognize explicit hybrid formulas both with and without authorship on either parent.
    while (true) {
      const hybrid = HYBRID_TAIL.exec(folded.slice(end));
      if (!hybrid) break;
      const hg = hybrid.groups.genus ?? null;
      const hs = hybrid.groups.species;
      if ((hg && NOT_GENERA.has(hg)) || NOT_EPITHETS.has(hs) || CONNECTORS.has(hs)) break;
      warning ??= "UNSUPPORTED_HYBRID";
      end += hybrid[0].length;
      end = consumeRank(folded, end).end;
      end = consumeAuthorship(folded, text, end, false).end;
    }

    // Preserve a dangling hybrid marker in review rather than confirming only the first parent.
    const dangling = TRAILING_HYBRID.exec(folded.slice(end));
    if (dangling) {
      warning ??= "UNSUPPORTED_HYBRID";
      end += dangling[0].length;
    }

    head.lastIndex = end;
    if (warning) {
      hits.push(review(start, end, text, warning));
    } else {
      const canonical = [genus, species, rank, infraspecific].filter(Boolean).join(" ");
      hits.push({start, end, raw:text.slice(start, end), status:"parsed",
        value:{genus,species,infraspecific,rank,qualifier,authorship,canonical}, alternatives:[], warnings:[]});
    }
  }
  return {hits};
}
