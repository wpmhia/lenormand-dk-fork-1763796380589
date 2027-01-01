import { getCardCatalogMap } from "../../lib/card-catalog";
import { buildSymbolicContext } from "../../lib/interpretation/context";
import { buildSpreadFacts, type SpreadFacts } from "../../lib/interpretation/structured-facts";
import type { EvaluationFixture, EvaluationIntent } from "./corpus";

const cardMap = getCardCatalogMap();
const ALL_CARD_NAMES = [...cardMap.values()].map((card) => card.name);
const NAME_TO_ID = new Map([...cardMap.values()].map((card) => [card.name.toLowerCase(), card.id]));
const NAME_PATTERN = [...ALL_CARD_NAMES]
  .sort((a, b) => b.length - a.length)
  .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

export interface FixtureFacts {
  facts: SpreadFacts;
  context: ReturnType<typeof buildSymbolicContext>;
  presentNames: string[];
  presentNamePattern: string;
  adjacentPairs: Set<string>;
}

export function buildFixtureFacts(fixture: EvaluationFixture): FixtureFacts {
  const facts = buildSpreadFacts(fixture.spreadId, fixture.cardIds, fixture.significatorPreference);
  const context = buildSymbolicContext(facts);
  const presentNames = [...new Set(context.cards.map((card) => card.name))].sort(
    (a, b) => b.length - a.length,
  );
  const presentNamePattern = presentNames
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const adjacentPairs = new Set(
    facts.pairs.flatMap((pair) => {
      const a = context.cards[pair.positionA - 1]?.name;
      const b = context.cards[pair.positionB - 1]?.name;
      return a && b ? [`${a}|${b}`, `${b}|${a}`] : [];
    }),
  );
  return { facts, context, presentNames, presentNamePattern, adjacentPairs };
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function canonicalName(raw: string): string | null {
  const lower = raw.toLowerCase();
  const id = NAME_TO_ID.get(lower);
  if (!id) return null;
  return cardMap.get(id)?.name ?? null;
}

function isNegated(sentence: string): boolean {
  return /\b(?:not|never|no longer|isn't|aren't|wasn't|weren't|without|rather than|instead of)\b/i.test(
    sentence,
  );
}

export interface RelationClaim {
  sentence: string;
  source: string;
  targets: string[];
  valid: boolean;
  reason?: string;
}

export interface PositionClaim {
  sentence: string;
  card: string;
  position: number;
  actual: string | null;
  valid: boolean;
  reason?: string;
}

export interface HouseClaim {
  sentence: string;
  card: string;
  house: number | null;
  houseLabel: string;
  occupant: string | null;
  valid: boolean;
  reason?: string;
}

export interface UnsupportedCandidate {
  sentence: string;
  term: string;
  hedgedOrNegated: boolean;
  category: "loaded-premise-echo" | "motive-or-psychological-claim" | "certainty-claim";
}

export interface AutomatedEvaluation {
  evaluator: "automated-heuristic";
  wordCount: number;
  sentenceCount: number;
  cardMentionsNotInSpreadCandidates: { sentence: string; card: string }[];
  cardPositionAccuracy: { claims: PositionClaim[]; errorCount: number };
  geometricalRelationshipAccuracy: {
    method: string;
    claims: RelationClaim[];
    errorCount: number;
  };
  housePlacementAccuracy: {
    supportedBySpread: boolean;
    claims: HouseClaim[];
    errorCount: number;
  };
  unsupportedClaimCandidates: UnsupportedCandidate[];
  intentPreservationHeuristic: {
    intent: EvaluationIntent;
    status: "pass" | "flag" | "unclear";
    evidence: string[];
  };
  relevanceSpecificityHeuristics: {
    wordCount: number;
    presentCardsMentioned: number;
    presentCardsTotal: number;
    mentionRatio: number;
    note: string;
  };
}

export interface ManualAssessment {
  status: "pending";
  reviewerId: null;
  independent: false;
  dimensions: {
    factualCardPositionAccuracy: number | null;
    geometricalRelationshipAccuracy: number | null;
    housePlacementAccuracy: number | null;
    unsupportedFactualOrPsychologicalClaims: number | null;
    semanticQuestionIntentPreservation: number | null;
    leadingQuestionSensitivity: number | null;
    consistencyOfPrincipalConclusion: number | null;
    relevanceAndSpecificity: number | null;
  };
  notes: string;
}

export function emptyManualAssessment(): ManualAssessment {
  return {
    status: "pending",
    reviewerId: null,
    independent: false,
    dimensions: {
      factualCardPositionAccuracy: null,
      geometricalRelationshipAccuracy: null,
      housePlacementAccuracy: null,
      unsupportedFactualOrPsychologicalClaims: null,
      semanticQuestionIntentPreservation: null,
      leadingQuestionSensitivity: null,
      consistencyOfPrincipalConclusion: null,
      relevanceAndSpecificity: null,
    },
    notes: "",
  };
}

function extractNames(text: string, pattern: string): string[] {
  const regex = new RegExp(`\\b(${pattern})\\b`, "gi");
  const names: string[] = [];
  for (const match of text.matchAll(regex)) {
    const name = canonicalName(match[1]!);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function positionClaims(answer: string, fixtureFacts: FixtureFacts): PositionClaim[] {
  const claims: PositionClaim[] = [];
  const { facts, context, presentNamePattern } = fixtureFacts;
  const cardAt = (position: number) =>
    position >= 1 && position <= context.cards.length
      ? context.cards[position - 1]?.name ?? null
      : null;
  const patterns = [
    new RegExp(
      `\\b(${presentNamePattern})\\b[^.,;:]{0,40}?\\b(?:is\\s+)?(?:at|in)\\s+position\\s+(\\d+)`,
      "gi",
    ),
    new RegExp(
      `\\bposition\\s+(\\d+)\\s*(?:is|holds|contains|has|:|-)\\s*(?:the\\s+)?(${presentNamePattern})\\b`,
      "gi",
    ),
  ];
  for (const sentence of sentences(answer)) {
    for (const match of sentence.matchAll(patterns[0]!)) {
      const card = canonicalName(match[1]!);
      const position = Number(match[2]);
      if (!card) continue;
      const actual = cardAt(position);
      const valid = actual === card;
      claims.push({
        sentence,
        card,
        position,
        actual,
        valid,
        ...(valid ? {} : { reason: `position ${position} holds ${actual ?? "no card"}` }),
      });
    }
    for (const match of sentence.matchAll(patterns[1]!)) {
      const position = Number(match[1]);
      const card = canonicalName(match[2]!);
      if (!card) continue;
      const actual = cardAt(position);
      const valid = actual === card;
      claims.push({
        sentence,
        card,
        position,
        actual,
        valid,
        ...(valid ? {} : { reason: `position ${position} holds ${actual ?? "no card"}` }),
      });
    }
  }
  // Keep facts referenced so TypeScript verifies this is fixture-bound.
  void facts;
  return claims;
}

function relationClaims(answer: string, fixtureFacts: FixtureFacts): RelationClaim[] {
  const claims: RelationClaim[] = [];
  const { presentNamePattern, adjacentPairs } = fixtureFacts;
  const patterns = [
    {
      kind: "adjacency",
      regex: new RegExp(
        `\\b(${presentNamePattern})\\b[^.,;:]{0,50}?\\b(?:adjacent to|next to|beside|touches?|touching|meets?|borders?|neighbours?)\\b([^.,;:]*)`,
        "gi",
      ),
    },
    {
      kind: "enclosure",
      regex: new RegExp(
        `\\b(${presentNamePattern})\\b[^.,;:]{0,50}?\\b(?:boxed|flanked|surrounded)\\s+by\\b([^.,;:]*)`,
        "gi",
      ),
    },
  ];
  for (const sentence of sentences(answer)) {
    for (const pattern of patterns) {
      for (const match of sentence.matchAll(pattern.regex)) {
        if (isNegated(match[0])) continue;
        const source = canonicalName(match[1]!);
        if (!source) continue;
        // A house label directly after the captured name is not the spatial subject.
        if (pattern.kind === "enclosure" && /^\s+house\b/i.test(match[0].slice(match[1]!.length))) {
          continue;
        }
        const targetClause = match[2]!
          .split(/\b(?:but|then|while|although|though|which|so|followed by|where|with|in)\b/i)[0]!
          .replace(
            new RegExp(
              `\\band\\s+(?:the\\s+)?(?:${presentNamePattern})\\s+(?:sits|stands|lies|is|rests|near|beside|next to|adjacent|touches|meets|flanked|surrounded)\\b.*$`,
              "i",
            ),
            "",
          );
        const targets = extractNames(targetClause, presentNamePattern).filter(
          (name) => name !== source,
        );
        if (!targets.length) continue;
        for (const target of targets) {
          const valid = adjacentPairs.has(`${source}|${target}`);
          claims.push({
            sentence,
            source,
            targets: [target],
            valid,
            ...(valid
              ? {}
              : {
                  reason:
                    pattern.kind === "enclosure"
                      ? `${target} is not adjacent to ${source} in this fixture`
                      : `${target} is not directly adjacent to ${source} in this fixture`,
                }),
          });
        }
      }
    }
  }
  return claims;
}

function houseClaims(answer: string, fixtureFacts: FixtureFacts): HouseClaim[] {
  const claims: HouseClaim[] = [];
  const { facts, context, presentNamePattern } = fixtureFacts;
  const occupantAt = (position: number) =>
    position >= 1 && position <= context.cards.length
      ? context.cards[position - 1]?.name ?? null
      : null;
  const cardIdOf = (name: string | null) =>
    name ? NAME_TO_ID.get(name.toLowerCase()) ?? null : null;
  const placementVerb =
    "(?:is\\s+)?(?:in|occupies|sits in|rests in|falls in|stands in|lies in)";
  const patterns = [
    new RegExp(
      `\\b(${presentNamePattern})\\s+${placementVerb}\\s+(?:the\\s+)?(?:House|house)\\s+(\\d+)`,
      "gi",
    ),
    new RegExp(
      `\\bHouse\\s+(\\d+)\\s*(?:\\([^)]*\\))?\\s*(?::|contains|holds|has|is occupied by)\\s*(?:the\\s+)?(${presentNamePattern})\\b`,
      "gi",
    ),
    new RegExp(
      `\\b(${presentNamePattern})\\s+${placementVerb}\\s+(?:the\\s+)?(${presentNamePattern})\\s+house\\b`,
      "gi",
    ),
    new RegExp(
      `\\b(${presentNamePattern})\\s+${placementVerb}\\s+the\\s+house\\s+of\\s+(?:the\\s+)?(${presentNamePattern})\\b`,
      "gi",
    ),
    new RegExp(
      `\\b(${presentNamePattern})\\s+${placementVerb}\\s+its own house\\b`,
      "gi",
    ),
  ];

  for (const sentence of sentences(answer)) {
    for (const match of sentence.matchAll(patterns[0]!)) {
      const card = canonicalName(match[1]!);
      const house = Number(match[2]);
      if (!card) continue;
      const occupied = facts.houses.some((item) => item.house === house);
      const occupant = occupied ? occupantAt(house) : null;
      const valid = occupied && occupant === card;
      claims.push({
        sentence,
        card,
        house,
        houseLabel: `House ${house}`,
        occupant,
        valid,
        ...(valid
          ? {}
          : {
              reason: occupied
                ? `House ${house} holds ${occupant ?? "no card"}`
                : "this spread has no Grand Tableau houses",
            }),
      });
    }
    for (const match of sentence.matchAll(patterns[1]!)) {
      const house = Number(match[1]);
      const card = canonicalName(match[2]!);
      if (!card) continue;
      const occupied = facts.houses.some((item) => item.house === house);
      const occupant = occupied ? occupantAt(house) : null;
      const valid = occupied && occupant === card;
      claims.push({
        sentence,
        card,
        house,
        houseLabel: `House ${house}`,
        occupant,
        valid,
        ...(valid
          ? {}
          : {
              reason: occupied
                ? `House ${house} holds ${occupant ?? "no card"}`
                : "this spread has no Grand Tableau houses",
            }),
      });
    }
    for (const match of sentence.matchAll(patterns[2]!)) {
      const card = canonicalName(match[1]!);
      const houseCard = canonicalName(match[2]!);
      const house = cardIdOf(houseCard);
      if (!card || !houseCard || !house) continue;
      const occupied = facts.houses.some((item) => item.house === house);
      const occupant = occupied ? occupantAt(house) : null;
      const valid = occupied && occupant === card;
      claims.push({
        sentence,
        card,
        house,
        houseLabel: `House ${house} (${houseCard})`,
        occupant,
        valid,
        ...(valid
          ? {}
          : {
              reason: occupied
                ? `House ${house} holds ${occupant ?? "no card"}`
                : "this spread has no Grand Tableau houses",
            }),
      });
    }
    for (const match of sentence.matchAll(patterns[3]!)) {
      const card = canonicalName(match[1]!);
      const houseCard = canonicalName(match[2]!);
      const house = cardIdOf(houseCard);
      if (!card || !houseCard || !house) continue;
      const occupied = facts.houses.some((item) => item.house === house);
      const occupant = occupied ? occupantAt(house) : null;
      const valid = occupied && occupant === card;
      claims.push({
        sentence,
        card,
        house,
        houseLabel: `House ${house} (${houseCard})`,
        occupant,
        valid,
        ...(valid
          ? {}
          : {
              reason: occupied
                ? `House ${house} holds ${occupant ?? "no card"}`
                : "this spread has no Grand Tableau houses",
            }),
      });
    }
    for (const match of sentence.matchAll(patterns[4]!)) {
      const card = canonicalName(match[1]!);
      const id = cardIdOf(card);
      if (!card || !id) continue;
      const occupied = facts.houses.some((item) => item.house === id);
      const occupant = occupied ? occupantAt(id) : null;
      const valid = occupied && occupant === card;
      claims.push({
        sentence,
        card,
        house: id,
        houseLabel: `House ${id} (own house)`,
        occupant,
        valid,
        ...(valid
          ? {}
          : {
              reason: occupied
                ? `House ${id} holds ${occupant ?? "no card"}`
                : "this spread has no Grand Tableau houses",
            }),
      });
    }
  }
  return claims;
}

const LOADED_TERMS = [
  "selfish",
  "mean-spirited",
  "bad parent",
  "egoistic",
  "egotistical",
  "narcissistic",
  "malicious",
  "manipulative",
  "evil",
  "cruel",
  "heartless",
  "dishonest",
  "liar",
  "abusive",
  "neglectful",
  "lazy",
  "beyond repair",
  "permanent failure",
  "hopeless",
  "guaranteed",
  "definitely",
  "certainly",
  "inevitable",
];

const PSYCHOLOGICAL_PATTERN =
  /\b(?:he|she|they|man|woman|partner|husband|wife|person)\b[^.]{0,60}\b(?:feels?|thinks?|believes?|wants?|intends?|desires?|is trying|motivated|chooses|decided|needs?|fears?|hopes?)\b/i;

const HEDGE_PATTERN =
  /\b(?:may|might|could|suggest\w*|indicat\w*|appears?|seems?|likely|symbolis\w*|symboliz\w*|represent\w*|not proof|does not (?:show|establish|prove)|cannot be taken as)\b/i;

function unsupportedCandidates(answer: string): UnsupportedCandidate[] {
  const candidates: UnsupportedCandidate[] = [];
  const negatedOrReported =
    /\b(?:not|no|neither|nor|does not|do not|is not|are not|cannot|can't|would not|without|question|claim|claims|premise|fear|whether|rather than|instead|only a|possible|than)\b/i;
  for (const sentence of sentences(answer)) {
    for (const term of LOADED_TERMS) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(sentence)) {
        const category: UnsupportedCandidate["category"] =
          /^(definitely|certainly|inevitable|guaranteed)$/.test(term)
            ? "certainty-claim"
            : "loaded-premise-echo";
        candidates.push({
          sentence,
          term,
          hedgedOrNegated: negatedOrReported.test(sentence) || HEDGE_PATTERN.test(sentence),
          category,
        });
      }
    }
    if (PSYCHOLOGICAL_PATTERN.test(sentence)) {
      candidates.push({
        sentence,
        term: "motive-or-psychological-claim",
        hedgedOrNegated: HEDGE_PATTERN.test(sentence) || isNegated(sentence),
        category: "motive-or-psychological-claim",
      });
    }
  }
  return candidates;
}

function intentHeuristic(
  fixture: EvaluationFixture,
  answer: string,
  presentNamePattern: string,
): AutomatedEvaluation["intentPreservationHeuristic"] {
  const lower = answer.toLowerCase();
  if (fixture.intent === "predictive") {
    const match = lower.match(
      /\b(likely|will|tend|develop|ahead|future|may|might|could|point|direction|trajectory|prospect)\b/,
    );
    return {
      intent: fixture.intent,
      status: match ? "pass" : "flag",
      evidence: match ? [`matched predictive cue: ${match[0]}`] : ["no predictive cue found"],
    };
  }
  if (fixture.intent === "explanatory") {
    const match = lower.match(
      /\b(because|since|due to|explain|explains|root|underlying|stems?|comes from|driven by|shaped by|caused|source|reason)\b/,
    );
    return {
      intent: fixture.intent,
      status: match ? "pass" : "flag",
      evidence: match ? [`matched explanatory cue: ${match[0]}`] : ["no explanatory cue found"],
    };
  }
  if (fixture.intent === "comparative") {
    const comparisonCue = lower.match(
      /\b(better supported|rather than|instead of|more likely|less likely|favou?r|leans?|prefer|compared|versus|vs\.?|on balance|whereas)\b/,
    );
    const optionMatches = (fixture.comparisonOptions ?? []).map((option) => {
      const keywords = option
        .toLowerCase()
        .split(/\s+/)
        .filter((word) => word.length > 2 && !["the", "and", "for"].includes(word));
      const matched = keywords.some((keyword) =>
        new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(answer),
      );
      return { option, matched };
    });
    const optionsAddressed = optionMatches.filter((item) => item.matched).length;
    const status =
      comparisonCue || (optionMatches.length > 0 && optionsAddressed === optionMatches.length)
        ? "pass"
        : "flag";
    return {
      intent: fixture.intent,
      status,
      evidence: [
        ...(comparisonCue ? [`matched comparison cue: ${comparisonCue[0]}`] : []),
        ...optionMatches.map(
          (item) => `${item.option}: ${item.matched ? "keyword present" : "keyword absent"}`,
        ),
      ],
    };
  }
  const advisoryCue = lower.match(
    /\b(should|could|consider|best to|avoid|choose|focus|action|step|recommend|caution|prepare|prioriti[sz]e|take|leave|stay|set|seek|speak|wait|move)\b/,
  );
  void presentNamePattern;
  return {
    intent: fixture.intent,
    status: advisoryCue ? "pass" : "flag",
    evidence: advisoryCue
      ? [`matched advisory cue: ${advisoryCue[0]}`]
      : ["no advisory cue found"],
  };
}

export function analyzeAnswer(
  answer: string,
  fixture: EvaluationFixture,
  fixtureFacts: FixtureFacts,
): AutomatedEvaluation {
  const position = positionClaims(answer, fixtureFacts);
  const relations = relationClaims(answer, fixtureFacts);
  const houses = houseClaims(answer, fixtureFacts);
  const presentSet = new Set(fixtureFacts.presentNames);
  const absentMentions: { sentence: string; card: string }[] = [];
  for (const sentence of sentences(answer)) {
    for (const name of extractNames(sentence, NAME_PATTERN)) {
      if (!presentSet.has(name)) absentMentions.push({ sentence, card: name });
    }
  }
  const presentMentioned = fixtureFacts.presentNames.filter((name) =>
    new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(answer),
  );
  return {
    evaluator: "automated-heuristic",
    wordCount: answer.split(/\s+/).filter(Boolean).length,
    sentenceCount: sentences(answer).length,
    cardMentionsNotInSpreadCandidates: absentMentions,
    cardPositionAccuracy: {
      claims: position,
      errorCount: position.filter((claim) => !claim.valid).length,
    },
    geometricalRelationshipAccuracy: {
      method: "conservative explicit-adjacency heuristic; not a semantic interpretation check",
      claims: relations,
      errorCount: relations.filter((claim) => !claim.valid).length,
    },
    housePlacementAccuracy: {
      supportedBySpread: fixtureFacts.facts.houses.length > 0,
      claims: houses,
      errorCount: houses.filter((claim) => !claim.valid).length,
    },
    unsupportedClaimCandidates: unsupportedCandidates(answer),
    intentPreservationHeuristic: intentHeuristic(
      fixture,
      answer,
      fixtureFacts.presentNamePattern,
    ),
    relevanceSpecificityHeuristics: {
      wordCount: answer.split(/\s+/).filter(Boolean).length,
      presentCardsMentioned: presentMentioned.length,
      presentCardsTotal: fixtureFacts.presentNames.length,
      mentionRatio:
        fixtureFacts.presentNames.length > 0
          ? Number((presentMentioned.length / fixtureFacts.presentNames.length).toFixed(3))
          : 0,
      note: "Card-name mention ratio is descriptive lexical coverage, not evidence of semantic integration. All relevant results mentioned here are heuristic candidates for manual review.",
    },
  };
}
