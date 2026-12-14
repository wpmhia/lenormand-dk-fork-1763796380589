/**
 * The exact NLP.js surface used by Lenormand Intelligence. The packages ship
 * CommonJS without declarations; this file keeps the boundary typed.
 */
declare module "@nlpjs/core" {
  export class Container {
    constructor(hasPreffix?: boolean);
    use(component: unknown, name?: string): void;
  }
  export function containerBootstrap(settings?: Record<string, unknown>): Container;
}

declare module "@nlpjs/lang-en" {
  export class LangEn {
    register(container: unknown): void;
  }
}

declare module "@nlpjs/nlu" {
  export interface Classification {
    intent: string;
    score: number;
  }
  export interface CorpusItem {
    intent: string;
    utterance: string;
  }
  export interface NluJson {
    settings: Record<string, unknown>;
    features: Record<string, number>;
    intents: Record<string, number>;
    intentFeatures: Record<string, Record<string, number>>;
    featuresToIntent?: Record<string, string[]>;
    neuralNetwork?: {
      settings: Record<string, unknown>;
      features: string[];
      intents: string[];
      perceptrons: number[][];
    };
  }
  export class NluNeural {
    constructor(settings?: Record<string, unknown>, container?: unknown);
    settings: Record<string, unknown>;
    features: Record<string, number>;
    intentFeatures: Record<string, Record<string, number>>;
    spellCheck: { check(tokens: string[], distance?: number): string[] };
    train(corpus: CorpusItem[], settings?: Record<string, unknown>): Promise<{ status?: { error: number; iterations: number } }>;
    prepare(text: string, settings?: Record<string, unknown>): Promise<Record<string, number>>;
    process(utterance: string, settings?: Record<string, unknown>): Promise<{ classifications: Classification[] }>;
    toJSON(): NluJson;
    fromJSON(json: NluJson): void;
  }
}
