/**
 * What a parent agrees to. Each consent record names one of these versions, so a version is never changed or removed
 * once used: add a new one and make it current.
 */
export const CONSENT_WORDINGS = {
  "placeholder-1":
    "PLACEHOLDER. This is not legal text and must be replaced after legal advice. It will say what WellTalk records about the student, why, for how long, who sees it, and how a parent can withdraw consent.",
} as const;

export type WordingVersion = keyof typeof CONSENT_WORDINGS;
export const CURRENT_WORDING: WordingVersion = "placeholder-1";
