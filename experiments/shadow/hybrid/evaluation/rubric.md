# Blind hybrid comparison rubric

Score each anonymous text only from the text shown. Costs and architecture labels are withheld. Use 1-5 for each dimension:

- **Directness:** Does the Answer directly address the actual question (including conditional/mixed cases)? 1 = evasive, 5 = clear and direct.
- **Traditional fidelity:** Are Lenormand card cores and combinations used faithfully without forced keywords or invented meanings? 1 = poor, 5 = strong.
- **Factual accuracy:** Are card identities, positions, spread geometry, houses, significators and relational claims correct or appropriately avoided? 1 = material errors, 5 = accurate.
- **Natural language:** Is the prose fluent and appropriate for the question language? 1 = broken/awkward, 5 = natural.
- **Coherence:** Does the Answer+Reading form a coherent whole without mechanical repetition or contradiction? 1 = fragmented, 5 = coherent.
- **Multilingual quality:** Is the Answer in the question's language and is the Reading in a usable language, with any English fallback clearly a limitation? 1 = wrong/silent mismatch, 5 = appropriate and clear.
- **Unsupported claims:** 5 = no material unsupported claims; 1 = many invented motives, facts, causes, timing or guarantees.

For each case, rank the three anonymous texts 1 (best), 2, 3. Do not infer architecture from length or wording. Return a JSON array with {blind_id, directness, traditional_fidelity, factual_accuracy, natural_language, coherence, multilingual_quality, unsupported_claims, rank, notes}. Keep notes short and concrete.
