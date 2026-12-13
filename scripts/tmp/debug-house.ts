import { buildNativeReading } from "@/lib/interpretation/narrative";
const shuffled = [24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22, 15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1];
const r = await buildNativeReading({ spreadId: "grand-tableau", question: "What is happening in my career and money situation?", cardIds: shuffled });
for (const s of r.sections) console.log(s.id, "->", s.keys.join(" | "));
const mv = r.sections.find((s) => s.id === "movement");
console.log("MOVEMENT PARAS:");
for (const [i, p] of (mv?.paragraphs ?? []).entries()) console.log(i, mv?.keys[i], "=>", p.slice(0, 60));
