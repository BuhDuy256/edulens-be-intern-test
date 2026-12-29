import type { ExtractedFact, ExtractionResult } from "../../types/student.types.js";
import type { Extractor } from "./extractor.interface.js";

const UNCERTAIN_PATTERN =
  /\b(?:maybe|might|perhaps|possibly|not sure|thinking about)\b/i;
const CLAUSE_SPLIT_PATTERN = /[,;!?\n]+|\.(?:\s+|$)|\b(?:and|but)\b/i;
const LEADING_CONJUNCTION_PATTERN = /^(?:and|but|so|also|then)\b\s*/i;
const BUILT_PATTERN = /\b(?:built|created|developed|launched|made|designed)\s+(.+)$/i;
const SKILL_SEPARATOR_PATTERN = /\s+(?:in|using)\s+(.+)$/i;

function cleanValue(raw: string): string {
  let value = raw.trim().replace(/\s+/g, " ");
  value = value.replace(/^(?:a|an|the)\s+/i, "");
  return value.replace(/[.!?]+$/g, "").trim();
}

function pushFact(
  facts: ExtractedFact[],
  action: ExtractedFact["action"],
  category: ExtractedFact["category"],
  rawValue: string,
): void {
  const value = cleanValue(rawValue);
  if (value.length > 0) {
    facts.push({ action, category, value });
  }
}

function extractRemoveClause(clause: string, facts: ExtractedFact[]): boolean {
  const interestRemove =
    /\b(?:no longer interested in|lost interest in|not interested in|no longer into)\s+(.+)$/i.exec(
      clause,
    );
  if (interestRemove) {
    pushFact(facts, "remove", "interests", interestRemove[1]);
    return true;
  }

  const skillRemove =
    /\b(?:stopped using|no longer use|no longer know|forgot)\s+(.+)$/i.exec(clause);
  if (skillRemove) {
    pushFact(facts, "remove", "skills", skillRemove[1]);
    return true;
  }

  const goalRemove =
    /\b(?:no longer want|don't want|do not want|no longer aim for|no longer plan(?: to)?)\s+(?:to\s+)?(?:become\s+|be\s+)?(.+)$/i.exec(
      clause,
    );
  if (goalRemove) {
    pushFact(facts, "remove", "goals", goalRemove[1]);
    return true;
  }

  const experienceRemove =
    /\b(?:dropped|left|quit|stopped attending|withdrew from|no longer (?:in|part of))\s+(.+)$/i.exec(
      clause,
    );
  if (experienceRemove) {
    pushFact(facts, "remove", "experiences", experienceRemove[1]);
    return true;
  }

  return false;
}

function extractAddClause(clause: string, facts: ExtractedFact[]): void {
  const built = BUILT_PATTERN.exec(clause);
  if (built) {
    const remainder = built[1];
    const separator = SKILL_SEPARATOR_PATTERN.exec(remainder);
    if (separator) {
      const projectPart = remainder.slice(0, separator.index).trim();
      const skillPart = cleanValue(separator[1]);
      pushFact(facts, "add", "experiences", projectPart);
      if (skillPart.length > 0 && !/^\d{4}$/.test(skillPart)) {
        pushFact(facts, "add", "skills", skillPart);
      }
    } else {
      pushFact(facts, "add", "experiences", remainder);
    }
    return;
  }

  const goal =
    /\b(?:now\s+)?(?:want|wants|hope|hopes|aim|aims|plan|plans|would like)\s+(?:to\s+)?(?:become\s+|be\s+)?(.+)$/i.exec(
      clause,
    ) ?? /\b(?:my\s+)?goal is\s+(?:to\s+)?(.+)$/i.exec(clause);
  if (goal) {
    pushFact(facts, "add", "goals", goal[1]);
    return;
  }

  const interest =
    /\b(?:interested in|into|curious about|fascinated by|passionate about|enjoy|like|love)\s+(.+)$/i.exec(
      clause,
    );
  if (interest) {
    pushFact(facts, "add", "interests", interest[1]);
    return;
  }

  const skill =
    /\b(?:proficient in|experienced in|experienced with|familiar with|skilled in|good at|code in|program in|can use|use|know|learned|learning)\s+(.+)$/i.exec(
      clause,
    );
  if (skill) {
    pushFact(facts, "add", "skills", skill[1]);
    return;
  }

  const experience =
    /\b(?:joined|join|member of|part of|participated in|volunteered at|volunteered for|interned at|interned for|worked on|worked at|completed)\s+(.+)$/i.exec(
      clause,
    );
  if (experience) {
    pushFact(facts, "add", "experiences", experience[1]);
  }
}

export class RuleBasedExtractor implements Extractor {
  extract(note: string): Promise<ExtractionResult> {
    const facts: ExtractedFact[] = [];
    const clauses = note.split(CLAUSE_SPLIT_PATTERN);

    for (const rawClause of clauses) {
      const clause = rawClause
        .trim()
        .replace(LEADING_CONJUNCTION_PATTERN, "")
        .trim();
      if (clause.length === 0 || UNCERTAIN_PATTERN.test(clause)) {
        continue;
      }
      if (!extractRemoveClause(clause, facts)) {
        extractAddClause(clause, facts);
      }
    }

    return Promise.resolve({ facts });
  }
}
