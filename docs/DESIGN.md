# Design system

Screens to follow are in `docs/design/`: open the `.png` files. The `.dc.html` files beside them hold the exact sizes and colours; they are references, not code to copy.

## Idea

A marked transcript. The reader always sees who said what.

- **Solid indigo outline:** teacher feedback, approved.
- **Dashed grey outline and a written label:** AI wording or AI practice feedback.
- **Blush highlight:** the teacher's own original words.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| brand | #E00B0B | Primary buttons, active menu item, phone headers |
| brand-link | #B80C0C | Links; hover #8F0A0A |
| brand-soft | #FFE4E0 | Highlights, selected chips |
| indigo | #3B3F8F | Progress, approved feedback |
| indigo-soft | #D3D5EC | Remaining part of a progress bar |
| ink | #1F1A1A | Text |
| ink-muted | #5F5858 | Secondary text, AI dashed outline |
| line | #EADFDD | Dividers |
| control-line | #8C8080 | Field and chip borders |
| paper | #FFFBFA | Page background |
| surface | #FFFFFF | Panels |
| error | #8A4B00 | Form errors only, always with words |

Red is the brand, so it never means error or low performance. The logo red itself is brighter than `brand`; do not use it behind white text.

## Type and space

- Headings: Anek Latin with Anek Devanagari, 600. Text: Inter with a Devanagari fallback. Serve fonts from the app.
- Sizes 14, 16, 18, 22, 28, 32, 40. Body text is at least 16 px on phones.
- Space 4, 8, 12, 16, 24, 40. Corners 10 for controls, 14 for panels. Use lines, not shadows.

## Role homes

| Role | First | Then |
| --- | --- | --- |
| Teacher | Unfinished activity with one button to continue | Drafts to approve, next activities |
| Director | What needs a decision | What is happening in each batch, what changed |
| Student | One next step from the teacher | To do, newest feedback, earlier feedback |

## Screen sizes

- Design student and note-entry screens at 390 px first. Bottom bar, one main action within thumb reach.
- Tablet: student list beside the note. Desktop: side menu.
- Tap targets at least 44 px. Text contrast at least 4.5:1.

- On phones the main task comes before "New activity" and other ways to start something new.
- A button directly under the red header is outline, not solid red.

## Words

- Headlines state facts from data, such as "30 of 39 students have feedback". Never an opinion, such as "Feedback is reaching most students".

## Motion

Short transitions on save, approve and next student. None when the device asks for reduced motion.

## Avoid

Walls of statistic cards, gradients, glass effects, decorative AI graphics, charts without reliable data, emoji as icons.
