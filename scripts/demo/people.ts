/** Invented people. The surname "Sample" says so on every screen. */
export const DIRECTOR = "Nandini Sample";
export const TEACHERS = { kavita: "Kavita Sample", rohan: "Rohan Sample" };

/** Kavita teaches the morning batch, Rohan the evening batch. */
export const MORNING = [
  "Aarav Sample",
  "Bhavna Sample",
  "Chirag Sample",
  "Divya Sample",
  "Eshan Sample",
  "Farah Sample",
  "Gurpreet Sample",
  /** Under 18, with a parent's consent. */
  "Harini Sample",
];
export const EVENING = [
  "Ishaan Sample",
  "Jyoti Sample",
  "Kabir Sample",
  "Lavanya Subramaniam Sample",
  "Manish Sample",
  "Neha Sample",
];
/** Came last week: "Not enough evidence yet". */
export const NEW = "Omkar Sample";
/** Under 18, and the parent's consent is still missing. */
export const NO_CONSENT = "Pooja Sample";
/** Not in a batch yet, and has not accepted the invitation. */
export const NO_BATCH = "Ritu Sample";

export type Words = {
  about: string;
  note: string;
  tags?: string[];
  mark?: number;
  /** Left out while the student still waits. */
  feedback?: { didWell: string; workOn: string; nextStep: string };
};
export type DemoActivity = {
  batch: "morning" | "evening";
  daysAgo: number;
  title: string;
  type: string;
  instructions: string;
  criteria: string[];
  marks: boolean;
  groups?: Record<string, string[]>;
  words: Words[];
};

export const ACTIVITIES: DemoActivity[] = [
  {
    batch: "morning",
    daysAgo: 26,
    title: "Introduce yourself in one minute",
    type: "Public speaking",
    instructions:
      "Stand in front of the class. Say your name, what you do, and one thing you enjoy.",
    criteria: ["Clear voice", "Grammar", "Content", "Eye contact"],
    marks: true,
    words: [
      {
        about: "Aarav Sample",
        note: "Good start, loud voice. Used 'I am having two brothers'. Finished in 30 sec.",
        tags: ["Clear voice", "Grammar"],
        mark: 6,
        feedback: {
          didWell:
            "Your voice reached the last row, Aarav, and you greeted everyone before you began.",
          workOn:
            'We say "I have two brothers", not "I am having two brothers". You also stopped after 30 seconds, with half your time left.',
          nextStep:
            'Write three sentences that start with "I have". Then speak for a full minute with a timer.',
        },
      },
      {
        about: "Bhavna Sample",
        note: "Very soft, class could not hear. Content lovely - talked about her grandmother's garden.",
        tags: ["Clear voice", "Content"],
        mark: 5,
        feedback: {
          didWell:
            "I loved hearing about your grandmother's garden. You chose small details, like the smell of the curry leaves.",
          workOn:
            "The back of the room could not hear you. Your words deserve to be heard.",
          nextStep:
            "At home, stand at one end of a room and ask someone at the other end to raise a hand whenever they cannot hear you.",
        },
      },
      {
        about: "Chirag Sample",
        note: "Funny, class laughed. Too fast. Swallowed the endings of words.",
        tags: ["Clear voice"],
        mark: 7,
        feedback: {
          didWell:
            "You made the whole class laugh with the story of your scooter, and nobody looked away.",
          workOn:
            'You spoke so fast that the ends of words were lost: we heard "work" when you said "worked".',
          nextStep:
            "Tell the scooter story again and take one breath after every sentence.",
        },
      },
      {
        about: "Divya Sample",
        note: "Well prepared, nice order: name, work, hobby. Read from paper all the time.",
        tags: ["Content", "Eye contact"],
        mark: 7,
        feedback: {
          didWell:
            "Your talk had a clear order. After your name and your work, the part about painting came at the right moment.",
          workOn:
            "You read almost every line, so we saw the top of your head more than your eyes.",
          nextStep:
            "Next time bring a card with only five words on it, and talk from those.",
        },
      },
      {
        about: "Eshan Sample",
        note: "Nervous, long silences, but did not give up and finished. Tense mixed.",
        tags: ["Grammar"],
        mark: 5,
        feedback: {
          didWell:
            "You lost your words twice and still finished. That takes courage, and the class clapped for it.",
          workOn:
            'You moved between "I work" and "I worked" when you spoke about your old job. That job is over, so use the past.',
          nextStep:
            "Write five things you did in your old job, each with a past verb. Read them aloud twice.",
        },
      },
      {
        about: "Farah Sample",
        note: "Excellent pronunciation. Only 3 sentences. Can do much more.",
        tags: ["Clear voice", "Content"],
        mark: 6,
        feedback: {
          didWell:
            'Every word was easy to understand. Your "th" and "v" sounds were exactly right.',
          workOn:
            "Three sentences were not enough for us. You mentioned that you bake, and then you sat down.",
          nextStep:
            "Answer three questions about your baking: what, for whom, and why do you enjoy it?",
        },
      },
      {
        about: "Gurpreet Sample",
        note: "Friendly, good eye contact. 'Myself Gurpreet'. Many 'actually'.",
        tags: ["Eye contact", "Grammar"],
        mark: 6,
        feedback: {
          didWell:
            "You looked at people on both sides of the room and smiled. It felt like a conversation.",
          workOn:
            'Begin with "I am Gurpreet" or "My name is Gurpreet". "Myself Gurpreet" is common here, but it is not correct English. I also counted "actually" nine times.',
          nextStep:
            'Record your first four sentences on your phone and listen for "actually". Say them again without it.',
        },
      },
      {
        about: "Harini Sample",
        note: "Youngest, very brave. Good question to the audience at the end. Articles missing.",
        tags: ["Content", "Grammar"],
        mark: 7,
        feedback: {
          didWell:
            "You ended with a question to the class, and three people wanted to answer. That is a clever way to finish.",
          workOn:
            'Small words went missing: "I play chess in evening" should be "in the evening".',
          nextStep:
            'Write down your day in six sentences and circle every "a", "an" and "the".',
        },
      },
    ],
  },
  {
    batch: "morning",
    daysAgo: 19,
    title: "Should phones be allowed in class?",
    type: "Debate",
    instructions:
      "Two teams. Five minutes to prepare, then three minutes for each side and one minute to answer.",
    criteria: ["Arguments", "Listening", "Teamwork"],
    marks: true,
    groups: {
      "Team For": [
        "Aarav Sample",
        "Bhavna Sample",
        "Chirag Sample",
        "Divya Sample",
      ],
      "Team Against": [
        "Eshan Sample",
        "Farah Sample",
        "Gurpreet Sample",
        "Harini Sample",
      ],
    },
    words: [
      {
        about: "Team For",
        note: "Strong points (dictionary, emergencies). All spoke at same time in the reply. Bhavna not given a chance.",
        tags: ["Arguments", "Teamwork"],
        mark: 7,
        feedback: {
          didWell:
            "You gave real reasons: a dictionary in your pocket, and a call from home in an emergency. The other team had to think hard.",
          workOn:
            "In the reply you all spoke at once, so your best answer was lost. Not everyone in the team got a turn.",
          nextStep:
            "Before the next debate, decide who answers first, second and third.",
        },
      },
      {
        about: "Team Against",
        note: "Listened well and answered the actual point. Few examples. Good 'I see your point, but'.",
        tags: ["Listening", "Arguments"],
        mark: 8,
        feedback: {
          didWell:
            '"I see your point, but ..." was polite and strong. You answered what the other team had really said.',
          workOn:
            "You told us that phones disturb a lesson, but you did not give us one example of it.",
          nextStep:
            'For your next opinion, add one sentence that starts with "For example, last week ...".',
        },
      },
    ],
  },
  {
    batch: "morning",
    daysAgo: 12,
    title: "At the railway station",
    type: "Role-play",
    instructions:
      "One of you has lost a bag. The others work at the station. Solve it politely.",
    criteria: ["Polite words", "Listening", "Acting"],
    marks: false,
    groups: {
      "Counter 1": ["Aarav Sample", "Farah Sample", "Harini Sample"],
      "Counter 2": ["Bhavna Sample", "Eshan Sample", "Gurpreet Sample"],
      "Counter 3": ["Chirag Sample", "Divya Sample"],
    },
    words: [
      {
        about: "Counter 1",
        note: "Natural, asked for details of the bag. 'Give me your name' - too direct.",
        tags: ["Listening", "Polite words"],
        feedback: {
          didWell:
            "You asked the traveller about the colour, the size and the platform. That is what a helpful person does.",
          workOn:
            '"Give me your name" sounds like an order. "Could I have your name, please?" is kinder and just as short.',
          nextStep:
            'Turn five orders you hear at home into questions with "could".',
        },
      },
      {
        about: "Counter 2",
        note: "Bhavna loud and clear this time! Scene stopped when bag was found, no ending.",
        tags: ["Acting"],
        feedback: {
          didWell:
            "All three of you were easy to hear, and the worried traveller was very believable.",
          workOn:
            "When the bag was found, everyone just stopped. A real conversation has a goodbye.",
          nextStep:
            "Practise three endings: say thank you, wish a safe journey, and say goodbye.",
        },
      },
      {
        about: "Counter 3",
        note: "Only two people, still kept it going 4 min. Interrupted each other.",
        tags: ["Listening", "Acting"],
        feedback: {
          didWell:
            "There were only two of you, and you kept the scene alive for four minutes without a script.",
          workOn: "You often began to speak before the other one had finished.",
          nextStep:
            "Play the scene again. Before you answer, repeat one word that your partner has just said.",
        },
      },
    ],
  },
  {
    batch: "morning",
    daysAgo: 5,
    title: "Introduce yourself to an interviewer",
    type: "Public speaking",
    instructions:
      "One minute. This time the listener wants to know what you can do.",
    criteria: ["Clear voice", "Grammar", "Content", "Eye contact"],
    marks: true,
    words: [
      {
        about: "Aarav Sample",
        note: "Full minute! 'I have' correct every time. Ended suddenly.",
        tags: ["Content", "Grammar"],
        mark: 8,
        feedback: {
          didWell:
            'You filled the whole minute, and "I have" was right every single time. You clearly practised.',
          workOn:
            'The end came suddenly: "that\'s it". An interviewer remembers your last sentence most.',
          nextStep:
            "Prepare one closing sentence about what you would like to do in the job, and learn only that one by heart.",
        },
      },
      {
        about: "Bhavna Sample",
        note: "Heard her in the last row. Big change. Look up more.",
        tags: ["Clear voice", "Eye contact"],
        mark: 7,
        feedback: {
          didWell:
            "I sat in the last row on purpose, Bhavna, and I heard every word. What a change in three weeks.",
          workOn:
            "Now that we can hear you, let us see your eyes too. You looked at the floor while you spoke about your work.",
          nextStep:
            "Choose three friends in different corners and tell one sentence to each of them.",
        },
      },
      {
        about: "Chirag Sample",
        note: "Slower, endings clear. Joke did not suit an interview.",
        tags: ["Clear voice", "Content"],
        mark: 7,
        feedback: {
          didWell:
            'You took your time, and now I can hear "worked", "helped" and "finished" to the last letter.',
          workOn:
            "The joke about your last boss was funny in class, but an interviewer may worry about it.",
          nextStep:
            "Keep your humour and change the topic: find one light sentence about yourself instead.",
        },
      },
      {
        about: "Divya Sample",
        note: "Card with five words, as we said. Natural. Next: a concrete example of her skill.",
        tags: ["Eye contact", "Content"],
        mark: 8,
        feedback: {
          didWell:
            "One small card, five words, and you spoke to us the whole time. It sounded like you, not like a paper.",
          workOn:
            'You said "I am organised". Many people say that, so help us believe it.',
          nextStep:
            "Add two sentences about one day when your planning helped somebody.",
        },
      },
      {
        about: "Eshan Sample",
        note: "Past tense mostly right. One long pause only. Speaks more freely.",
        tags: ["Grammar"],
        mark: 7,
      },
      {
        about: "Farah Sample",
        note: "Spoke for 50 sec with details about the baking order for a wedding. Very good.",
        tags: ["Content"],
        mark: 8,
      },
      {
        about: "Gurpreet Sample",
        note: "'I am Gurpreet' correct. 'Actually' only twice. Answer the question first, then the story.",
        tags: ["Grammar", "Content"],
        mark: 7,
      },
    ],
  },
  {
    batch: "evening",
    daysAgo: 24,
    title: "A story from my childhood",
    type: "Storytelling",
    instructions: "Two minutes. Where were you, what happened, how did it end?",
    criteria: ["Story", "Past tense", "Voice"],
    marks: true,
    words: [
      {
        about: "Ishaan Sample",
        note: "Great story of the kite on the temple roof. Present tense in the middle.",
        tags: ["Story", "Past tense"],
        mark: 7,
        feedback: {
          didWell:
            "When the kite landed on the roof, nobody in the room moved. You know how to make people wait.",
          workOn:
            'In the exciting part you changed to "he climb" and "he fall". Stay in the past: "he climbed", "he fell".',
          nextStep:
            "Tell the same story to a friend. Ask them to tap the table whenever they hear a present verb.",
        },
      },
      {
        about: "Jyoti Sample",
        note: "Short but complete: beginning, middle, end. Very flat voice.",
        tags: ["Story", "Voice"],
        mark: 6,
        feedback: {
          didWell:
            "Your story about the lost puppy had a beginning, a middle and an end. Many longer stories do not.",
          workOn:
            "Your voice stayed the same when the puppy was lost and when it came back. Let us hear the difference.",
          nextStep:
            'Read "He was gone" and "He was back!" aloud five times, once sad and once happy.',
        },
      },
      {
        about: "Kabir Sample",
        note: "Good words (terrified, enormous). Lost the thread, 2 stories at once.",
        tags: ["Story"],
        mark: 6,
        feedback: {
          didWell:
            '"Terrified" and "enormous" told us much more than "afraid" and "big". You have a good ear for words.',
          workOn:
            "The story of the snake and the story of the school trip got mixed, and we were lost for a while.",
          nextStep:
            "Write your next story in four short lines first: who, where, what happened, how it ended.",
        },
      },
      {
        about: "Lavanya Subramaniam Sample",
        note: "Best past tense in class. Translated one saying from Tamil, lovely. Too quiet at the end.",
        tags: ["Past tense", "Voice"],
        mark: 8,
        feedback: {
          didWell:
            "All your past verbs were right, and the saying you brought us from Tamil was the most beautiful moment of the evening.",
          workOn:
            "Your last sentence was almost a whisper, and it was the important one.",
          nextStep:
            "Say only the last sentence, three times, a little louder each time.",
        },
      },
      {
        about: "Manish Sample",
        note: "Did not want to come forward. Told it sitting. 5 sentences, all understandable.",
        tags: ["Story"],
        mark: 5,
        feedback: {
          didWell:
            "You did not want to speak at first, and then you told us five clear sentences. I understood all of them.",
          workOn:
            "Tell us a little more. How did you feel when you saw your father at the bus stop?",
          nextStep:
            'Add two sentences that begin with "I felt" and "I thought". You may stay seated next time too.',
        },
      },
      {
        about: "Neha Sample",
        note: "Lively, uses hands well. 'She don't', 'he don't'.",
        tags: ["Voice", "Past tense"],
        mark: 7,
        feedback: {
          didWell:
            "You showed us with your hands how big the mango was, and your voice had real joy in it.",
          workOn:
            'I heard "she don\'t like it" three times. For he and she it is "doesn\'t", and in a story "didn\'t".',
          nextStep:
            'Write six sentences about people in your family with "doesn\'t" or "didn\'t".',
        },
      },
    ],
  },
  {
    batch: "evening",
    daysAgo: 17,
    title: "Plan a class trip",
    type: "Group discussion",
    instructions:
      "You have one day and a small budget. Agree on a place and a plan in ten minutes.",
    criteria: ["Listening", "Agreeing and disagreeing", "Result"],
    marks: true,
    groups: {
      "Group 1": [
        "Ishaan Sample",
        "Jyoti Sample",
        "Lavanya Subramaniam Sample",
      ],
      "Group 2": ["Kabir Sample", "Manish Sample", "Neha Sample"],
    },
    words: [
      {
        about: "Group 1",
        note: "Everybody spoke. Decided in 6 min. Only 'yes yes', nobody disagreed.",
        tags: ["Listening", "Result"],
        mark: 7,
        feedback: {
          didWell:
            "All three of you spoke, and after six minutes you had a place, a time and a budget.",
          workOn:
            "Everyone said yes to everything. A good plan needs someone who asks, politely, whether it will work.",
          nextStep:
            'Practise two ways to disagree: "I am not sure about that" and "What if it rains?"',
        },
      },
      {
        about: "Group 2",
        note: "Lively, Neha led, asked Manish for his idea - very nice. No final decision.",
        tags: ["Agreeing and disagreeing"],
        mark: 7,
        feedback: {
          didWell:
            '"What do you think?" was the best question of the day. It brought a quiet idea to the table, and it was a good one.',
          workOn:
            "The ten minutes ended before you had decided. We still do not know where you are going.",
          nextStep:
            "Next time one person looks at the clock and asks for a decision two minutes before the end.",
        },
      },
    ],
  },
  {
    batch: "evening",
    daysAgo: 10,
    title: "Our two-minute podcast",
    type: "Podcast",
    instructions:
      "One of you asks, the others answer. Choose a topic from your own street.",
    criteria: ["Questions", "Voice", "Teamwork"],
    marks: false,
    groups: {
      "Team Chai": ["Ishaan Sample", "Manish Sample", "Neha Sample"],
      "Team Monsoon": [
        "Jyoti Sample",
        "Kabir Sample",
        "Lavanya Subramaniam Sample",
      ],
    },
    words: [
      {
        about: "Team Chai",
        note: "Topic: the tea seller. Open questions! Answers very short.",
        tags: ["Questions"],
        feedback: {
          didWell:
            '"What is the hardest part of your morning?" is a wonderful question. Nobody can answer it with yes or no.',
          workOn:
            "The answers were shorter than the questions. Listeners want the story behind them.",
          nextStep:
            "Answer the same three questions again, with at least three sentences each.",
        },
      },
      {
        about: "Team Monsoon",
        note: "Good opening sentence, sounded like real radio. Read from phone.",
        tags: ["Voice", "Teamwork"],
        feedback: {
          didWell:
            "Your opening line about the street that becomes a river sounded like real radio.",
          workOn:
            "After that you read from your phones, and we could hear it: the voices became flat.",
          nextStep:
            "Keep the first line written down, and only note three words for the rest.",
        },
      },
    ],
  },
  {
    batch: "evening",
    daysAgo: 2,
    title: "A day that surprised me",
    type: "Storytelling",
    instructions: "Two minutes. Keep the surprise until the end.",
    criteria: ["Story", "Past tense", "Voice"],
    marks: true,
    words: [
      {
        about: "Ishaan Sample",
        note: "Past tense right until the end. Told the surprise in the first sentence!",
        tags: ["Past tense", "Story"],
        mark: 8,
        feedback: {
          didWell:
            "Every verb stayed in the past this time, also in the exciting part. That was your goal, and you reached it.",
          workOn:
            "You told us about the surprise party in your first sentence, so we already knew the ending.",
          nextStep:
            'Start the story again with "It was an ordinary Tuesday", and see how long you can keep the secret.',
        },
      },
      {
        about: "Lavanya Subramaniam Sample",
        note: "Last sentence loud and clear. Paused before it. Very good.",
        tags: ["Voice", "Story"],
        mark: 9,
        feedback: {
          didWell:
            "You stopped for a second before the last sentence, and then we all heard it. That pause was perfect.",
          workOn:
            'The middle had many "and then". Your listeners would enjoy some other words there.',
          nextStep:
            'Tell the middle part again with "after that", "a little later" and "suddenly".',
        },
      },
      {
        about: "Jyoti Sample",
        note: "Voice went up at the surprise - new! Two past forms wrong (buyed, teached).",
        tags: ["Voice", "Past tense"],
        mark: 7,
      },
      {
        about: "Neha Sample",
        note: "'Doesn't' and 'didn't' right. Speaks over the end of her own sentences.",
        tags: ["Past tense"],
        mark: 7,
      },
    ],
  },
];
