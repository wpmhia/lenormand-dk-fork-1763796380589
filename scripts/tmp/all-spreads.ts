import { buildNativeReading } from "@/lib/interpretation/narrative";

const cases: { spreadId: string; cardIds: number[]; question: string }[] = [
  { spreadId: "single-card", cardIds: [21], question: "Is my job application going to succeed?" },
  { spreadId: "daily-card", cardIds: [9], question: "What does today hold for me?" },
  { spreadId: "sentence-3", cardIds: [24, 21, 33], question: "Will we get back together?" },
  { spreadId: "sentence-5", cardIds: [24, 21, 33, 2, 25], question: "Will my relationship improve?" },
  { spreadId: "comprehensive", cardIds: [24, 12, 21, 8, 33, 2, 25, 31, 34], question: "Should I stay or leave?" },
];

for (const c of cases) {
  const r = await buildNativeReading({ spreadId: c.spreadId as never, question: c.question, cardIds: c.cardIds });
  console.log(`\n##### ${c.spreadId} | ${c.question} | direction=${r.plan.direction} | missing=${JSON.stringify(r.missing)}`);
  console.log("ANSWER:", r.answer);
  console.log("READING:", r.reading.slice(0, 700));
}

const gt = Array.from({ length: 36 }, (_, i) => i + 1);
const shuffled = [24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22, 15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1];
const gtReading = await buildNativeReading({ spreadId: "grand-tableau", question: "What is happening in my career and money situation?", cardIds: shuffled });
console.log(`\n##### grand-tableau | direction=${gtReading.plan.direction} | missing=${JSON.stringify(gtReading.missing)} | selected=${gtReading.plan.coverage.selected}`);
console.log("ANSWER:", gtReading.answer);
console.log("READING:", gtReading.reading.slice(0, 900));
