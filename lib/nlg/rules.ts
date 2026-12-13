import { Engine } from "json-rules-engine";
import type { Rule, RuleParams, Selection } from "./schema";

export type Facts = Record<string, string | number | boolean | null | undefined>;

function resolve(template: string, facts: Facts): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = facts[name];
    return value === null || value === undefined ? "" : String(value);
  });
}

export async function evaluateRules(rules: Rule[], facts: Facts): Promise<Selection[]> {
  const engine = new Engine(rules as unknown as ConstructorParameters<typeof Engine>[0]);
  const selections: Selection[] = [];

  engine.on("success", (event: { params?: RuleParams }) => {
    const params = event.params;
    if (!params) return;
    const key = resolve(params.key, facts);
    if (!key) return;
    selections.push({
      key,
      domain: params.domain,
      priority: params.priority,
      temporal: params.temporal ?? null,
      facts: params.facts
        .filter((name) => facts[name] !== null && facts[name] !== undefined)
        .map((name) => ({ name, value: facts[name] as string | number | boolean })),
    });
  });

  await engine.run(facts);
  return selections;
}
