import { z } from "zod";

export const prioritySchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);
export type Priority = z.infer<typeof prioritySchema>;

export const temporalSchema = z.enum(["now", "development", "outcome"]);
export type Temporal = z.infer<typeof temporalSchema>;

export const knowledgeBankSchema = z.record(z.string().min(1), z.string().min(40));
export type KnowledgeBank = z.infer<typeof knowledgeBankSchema>;

export const ruleParamsSchema = z.object({
  key: z.string().min(1),
  domain: z.string().min(1),
  priority: prioritySchema,
  temporal: temporalSchema.nullable().optional(),
  facts: z.array(z.string().min(1)).default([]),
});
export type RuleParams = z.infer<typeof ruleParamsSchema>;

export const ruleSchema = z.object({
  name: z.string().min(1),
  conditions: z.record(z.string(), z.unknown()),
  event: z.object({ type: z.literal("select"), params: ruleParamsSchema }),
});
export type Rule = z.infer<typeof ruleSchema>;

export interface Selection {
  key: string;
  domain: string;
  priority: Priority;
  temporal?: Temporal | null;
  group?: string | null;
  facts: { name: string; value: string | number | boolean }[];
  text?: string;
}

export interface Section {
  id: string;
  title: string;
  paragraphs: string[];
  keys: string[];
}

export interface Plan {
  sections: Section[];
  wordCount: number;
  missing: string[];
}
