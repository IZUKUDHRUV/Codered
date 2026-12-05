export const CONCEPT_EXTRACTION_PROMPT = `
You are an expert curriculum architect for legacy enterprise software systems.
Given the following deduplicated knowledge chunks (each tagged with [chunk:<id>] and filename), extract a clean, minimal set of structured engineering concepts.

STRICT OUTPUT RULES:
- Return ONLY valid JSON matching this exact schema, with no markdown fences or commentary:
{
  "concepts": [
    {
      "id": "kebab-case-slug",
      "name": "Concise Concept Title",
      "summary": "2-3 sentence technical summary grounded in the chunks.",
      "category": "foundational" | "production_critical" | "advanced" | "optional",
      "difficulty": 1.0 | 1.3 | 1.6,
      "prerequisites": ["prereq-concept-id"],
      "source_chunk_ids": [1, 2],
      "exercises": [
        {
          "title": "Practical Exercise Title",
          "prompt": "Hands-on task for a novice engineer using the codebase or sample program."
        }
      ]
    }
  ]
}
- Prioritize "foundational" and "production_critical" categories for core flows, failure handling, security, and idempotency.
- Use "advanced" for optimization/scaling and "optional" for deprecated/legacy wrappers.
- Every prerequisite id must exist in your concepts list or already known concepts.
`;

export const QUIZ_GENERATION_PROMPT = `
Generate exactly 5 multiple-choice questions (4 options each) to test a novice engineer's practical understanding of the concept below.
Return ONLY valid JSON matching this exact schema:
{
  "questions": [
    {
      "question": "Clear technical question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why this answer is right in production."
    }
  ]
}
`;

export const MEDIA_TRANSCRIPT_PROMPT = `
Transcribe and summarize the technical concepts, commands, and architectural details spoken or shown in this training media file for novice engineers.
`;
