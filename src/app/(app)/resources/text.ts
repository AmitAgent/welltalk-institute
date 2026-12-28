import type { ResourceSection, SectionKind } from "@/modules/resources";

export const KIND_TEXT: Record<SectionKind, string> = {
  notes: "Lesson notes",
  vocabulary: "Vocabulary",
  grammar: "Grammar",
  speaking: "Speaking prompts",
  role_play: "Role-play",
  debate: "Debate",
  interview: "Interview",
  storytelling: "Storytelling",
  real_life: "Real-life situations",
};

export const isAiHelped = (sections: ResourceSection[]) =>
  sections.some((section) => section.items.some((item) => item.by === "ai"));

/** Source, author, version and date, wherever material is shown. */
export const aboutLines = (about: {
  batchName: string;
  level: string | null;
  by: string;
  version: number;
  date: string;
  source: string | null;
  aiHelped: boolean;
}) => [
  [about.batchName, about.level].filter(Boolean).join(", "),
  `By ${about.by}. Version ${about.version}, ${about.date}.`,
  ...(about.source ? [`From ${about.source}.`] : []),
  ...(about.aiHelped
    ? [`Drafted with help from AI, checked by ${about.by}.`]
    : []),
];
