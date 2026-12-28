import type { QuestionInput } from "@/modules/quizzes/questions";
import type { TaskInput } from "@/modules/practice";
import type { SectionInput } from "@/modules/resources";

/** Written for the demo. Not WellTalk's own material. */
export const PAST = "Past tense";
export const POLITE = "Polite requests";
/** Only in the quizzes that are open now. A question that another class still has to answer keeps its answer hidden. */
export const SMALL_TALK = "Small talk";
export const PHONE_CALLS = "Phone calls";

/** The right choice stands first here; the quiz shows them in another order. */
const choice = (
  topic: string,
  prompt: string,
  [right, ...wrong]: string[],
  explanation: string,
  place: number,
): QuestionInput => {
  const choices = [...wrong];
  choices.splice(place, 0, right!);
  return {
    kind: "mcq",
    topic,
    difficulty: "easy",
    prompt,
    choices,
    correct: place,
    example: "",
    explanation,
  };
};
const open = (
  topic: string,
  prompt: string,
  example: string,
  difficulty: "easy" | "medium" = "easy",
): QuestionInput => ({
  kind: "short_answer",
  topic,
  difficulty,
  prompt,
  choices: [],
  correct: null,
  example,
  explanation: "",
});

export const QUESTIONS: QuestionInput[] = [
  choice(
    PAST,
    "Yesterday I ... my grandmother.",
    ["visited", "visit", "have visit"],
    '"Yesterday" is finished, so the verb is in the past.',
    1,
  ),
  choice(
    PAST,
    "She ... the bus this morning, so she was late.",
    ["missed", "misses", "miss"],
    "The morning is over.",
    2,
  ),
  choice(
    PAST,
    "We ... dinner at nine last night.",
    ["ate", "eated", "eat"],
    '"Eat" changes to "ate". It does not take "-ed".',
    0,
  ),
  choice(
    PAST,
    "He ... know the answer, so he asked.",
    ["didn't", "doesn't", "don't"],
    'In the past, "do not" and "does not" both become "did not".',
    1,
  ),
  choice(
    PAST,
    "Where ... you go on Sunday?",
    ["did", "do", "was"],
    'A question about the past begins with "did", and the verb stays short: "go".',
    2,
  ),
  choice(
    PAST,
    "My father ... me to swim when I was six.",
    ["taught", "teached", "teach"],
    '"Teach" changes to "taught".',
    1,
  ),
  choice(
    PAST,
    "They ... a new phone last week.",
    ["bought", "buyed", "buy"],
    '"Buy" changes to "bought".',
    0,
  ),
  choice(
    PAST,
    "I ... very happy when I heard the news.",
    ["was", "were", "am"],
    '"I", "he" and "she" take "was".',
    2,
  ),
  choice(
    POLITE,
    "You want to borrow a pen from a stranger. You say:",
    ["Could I borrow your pen, please?", "Give me your pen.", "I want pen."],
    '"Could I" asks. It does not order.',
    1,
  ),
  choice(
    POLITE,
    "The music is too loud. What is polite?",
    ["Would you mind turning it down?", "Turn it down now.", "Why so loud?"],
    '"Would you mind" gives the other person a choice.',
    0,
  ),
  choice(
    POLITE,
    "You did not hear the speaker. You say:",
    ["Sorry, could you repeat that?", "What?", "Speak properly."],
    "It is your ear that missed it, not the speaker's fault.",
    2,
  ),
  choice(
    POLITE,
    "Someone says: Could you help me? You are busy. You say:",
    ["I'm sorry, I can't just now.", "No.", "Not my work."],
    "A short reason or a sorry keeps it friendly.",
    1,
  ),
  open(
    PAST,
    "Write one sentence about what you did last evening.",
    "I cooked rice and called my sister.",
  ),
  open(
    PAST,
    "Write one sentence about your first day in this class.",
    "I was nervous, but everybody smiled.",
    "medium",
  ),
  open(
    POLITE,
    "You want to leave class ten minutes early. Ask your teacher.",
    "Could I leave ten minutes early today, please?",
  ),
  open(
    POLITE,
    "Ask someone in a train to move their bag.",
    "Excuse me, would you mind moving your bag?",
    "medium",
  ),
  choice(
    SMALL_TALK,
    "A neighbour says: How are you? You say:",
    ["I'm fine, thank you. And you?", "Yes.", "Why do you ask?"],
    "Asking back keeps the talk alive.",
    1,
  ),
  choice(
    SMALL_TALK,
    "Which question is easy to answer for someone you have just met?",
    [
      "Have you come far today?",
      "How much do you earn?",
      "Why are you not married?",
    ],
    "Money and marriage are private for many people.",
    0,
  ),
  choice(
    SMALL_TALK,
    "Someone tells you about a good exam result. You say:",
    ["That's wonderful, well done!", "It was easy.", "Okay."],
    "Share the joy first.",
    2,
  ),
  choice(
    SMALL_TALK,
    "You have to leave a friendly talk. You say:",
    ["It was nice talking to you.", "Enough now.", "I go."],
    "One kind sentence closes a talk well.",
    1,
  ),
  open(
    SMALL_TALK,
    "Write one friendly question for a new classmate.",
    "What made you join this class?",
  ),
  choice(
    PHONE_CALLS,
    "You call an office. How do you begin?",
    [
      "Good morning, this is Asha Sample.",
      "Who is this?",
      "Give me the manager.",
    ],
    "Say who you are before you ask for anything.",
    1,
  ),
  choice(
    PHONE_CALLS,
    "The line is bad. You say:",
    ["Sorry, the line is not clear.", "Speak!", "What is your problem?"],
    "Blame the line, not the person.",
    0,
  ),
  choice(
    PHONE_CALLS,
    "The person you need is out. You say:",
    ["Could I leave a message?", "Call him now.", "Then leave it."],
    '"Could I" asks. It does not order.',
    2,
  ),
  choice(
    PHONE_CALLS,
    "You need a moment to find a pen. You say:",
    ["Could you hold on for a moment?", "Wait.", "Stop talking."],
    '"Hold on" means wait on the phone.',
    1,
  ),
  open(
    PHONE_CALLS,
    "Write the last sentence of a polite phone call.",
    "Thank you for your help. Goodbye.",
  ),
];

const item = (
  prompt: string,
  accepted: string,
  explanation = "",
): TaskInput["items"][number] => ({
  id: null,
  prompt,
  choices: [],
  correct: null,
  accepted,
  example: "",
  explanation,
});
export const PAST_PRACTICE: TaskInput = {
  kind: "grammar",
  title: "Say it in the past",
  topic: PAST,
  seconds: "60",
  items: [
    item("I go to the market.", "I went to the market.", "go, went"),
    item("She buys mangoes.", "She bought mangoes.", "buy, bought"),
    item("We see a film.", "We saw a film.", "see, saw"),
    item("He doesn't call me.", "He didn't call me.\nHe did not call me."),
    item("They are tired.", "They were tired.", "are, were"),
  ],
};
export const POLITE_PRACTICE: TaskInput = {
  kind: "sentence",
  title: "Build a polite question",
  topic: POLITE,
  seconds: "60",
  items: [
    item("", "Could you open the window please"),
    item("", "May I ask you a question"),
    item("", "Would you mind waiting a minute"),
  ],
};
export const SPEAKING_PRACTICE: TaskInput = {
  kind: "speaking",
  title: "Answer an interviewer",
  topic: "Interviews",
  seconds: "90",
  items: [
    {
      ...item("Tell me about something you are good at.", ""),
      example:
        "I am good at planning. Last year I planned my cousin's wedding dinner for eighty people.",
    },
    {
      ...item("What would you like to learn next?", ""),
      example:
        "I would like to speak more freely on the phone, because I still get nervous.",
    },
  ],
};

type Lesson = {
  title: string;
  level: string;
  description: string;
  sections: Pick<SectionInput, "kind" | "title" | "items">[];
};
export const POLITE_LESSON: Lesson = {
  title: "Polite requests",
  level: "Beginners",
  description:
    "We practised asking for help with could, may and would you mind, and saying no in a friendly way.",
  sections: [
    {
      kind: "notes",
      title: "What we did",
      items: [
        {
          text: "An order tells. A request asks.",
          more: '"Open the door" is an order. "Could you open the door, please?" is a request.',
        },
        {
          text: '"Would you mind" is followed by a verb with "-ing".',
          more: "Would you mind waiting a minute?",
        },
      ],
    },
    {
      kind: "vocabulary",
      title: "Words to keep",
      items: [
        { text: "borrow", more: "to take something and give it back later" },
        { text: "lend", more: "to give something for a short time" },
        { text: "a favour", more: "something kind that you do for a person" },
      ],
    },
    {
      kind: "role_play",
      title: "Try it with a friend",
      items: [
        {
          text: "At the railway station",
          more: "One of you has lost a bag. The other works at the counter and stays polite.",
        },
      ],
    },
  ],
};
export const PAST_LESSON: Lesson = {
  title: "Telling a story in the past",
  level: "Beginners",
  description:
    "We told stories from childhood and looked at past verbs that do not take -ed.",
  sections: [
    {
      kind: "grammar",
      title: "Verbs that change",
      items: [
        { text: "go, went", more: "We went to my uncle's village." },
        { text: "buy, bought", more: "She bought two kites." },
        { text: "teach, taught", more: "My father taught me to swim." },
      ],
    },
    {
      kind: "storytelling",
      title: "A story in four lines",
      items: [
        { text: "Who and where?", more: "I was seven, on my aunt's roof." },
        { text: "What happened?", more: "The kite got stuck on the temple." },
        { text: "What did you do?", more: "My cousin climbed up." },
        { text: "How did it end?", more: "We ran home before anyone saw us." },
      ],
    },
  ],
};

export const EVERYONE_NEWS = {
  title: "Sample: open practice evening",
  text: "This is a sample announcement.\n\nEverybody is welcome to an open practice evening. Bring one short story, true or invented, and tell it in two minutes.\n\nNobody has to speak. Listening is practice too.",
};
export const MORNING_NEWS = {
  title: "Sample: bring one object on Friday",
  text: "This is a sample announcement.\n\nPlease bring one small object from home that means something to you. You will tell the class about it for one minute.",
};
