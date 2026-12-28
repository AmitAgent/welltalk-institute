import type { Route } from "next";
import { localOnly } from "@/app/dev/local-only";
import { Logo, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink, TextLink } from "@/components/ui/button";
import { FeedbackPanel, OriginalNote } from "@/components/ui/feedback-panel";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Progress, Ticks } from "@/components/ui/progress";
import { EmptyState, Loading } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import {
  DialogDemo,
  ErrorDemo,
  PendingDemo,
  SlowDemo,
  ToastDemo,
} from "./demos";

const COLOURS = [
  ["bg-brand text-surface", "brand"],
  ["bg-brand-link text-surface", "brand-link"],
  ["bg-brand-soft", "brand-soft"],
  ["bg-indigo text-surface", "indigo"],
  ["bg-indigo-soft", "indigo-soft"],
  ["bg-ink text-surface", "ink"],
  ["bg-ink-muted text-surface", "ink-muted"],
  ["bg-line", "line"],
  ["bg-control-line", "control-line"],
  ["bg-paper", "paper"],
  ["bg-surface", "surface"],
  ["bg-error text-surface", "error"],
];

const DEBATE = {
  title: "Debate: phones in class",
  didWell: "Your content was good, and you spoke with confidence.",
  workOn: "There were some grammar mistakes.",
};

export default function ComponentsPage() {
  localOnly();
  return (
    <main className="mx-auto flex max-w-[72rem] flex-col gap-40 px-16 py-40">
      <header className="flex flex-col items-start gap-12">
        <Logo />
        <h1 className="text-40">Components</h1>
        <Badge tone="draft">Sample data only</Badge>
        <p>For local development. Every name and sentence here is invented.</p>
      </header>

      <Section title="Colours">
        <ul className="grid grid-cols-2 gap-12 tablet:grid-cols-4 desktop:grid-cols-6">
          {COLOURS.map(([look, name]) => (
            <li
              key={name}
              className={`rounded-control border border-line p-12 ${look}`}
            >
              {name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <p className="font-heading text-40 font-semibold">
          Speak, then improve
        </p>
        <p lang="hi" className="font-heading text-28 font-semibold">
          बोलिए, फिर बेहतर कीजिए
        </p>
        <p className="text-18">Text at 18. Inter, with Noto for Hindi.</p>
        <p lang="hi">आपने आत्मविश्वास से बात की।</p>
        <p className="text-14">Small labels at 14.</p>
      </Section>

      <div className="grid gap-40 desktop:grid-cols-2">
        <Section title="Buttons">
          <div className="flex flex-wrap gap-12">
            <Button>Approve</Button>
            <Button variant="secondary">Edit</Button>
            <Button variant="quiet">Reject</Button>
            <Button variant="ai">Draft feedback from this note</Button>
            <Button unavailable>Not available</Button>
            <Button size="large">Continue notes</Button>
            <ButtonLink variant="secondary" href="/">
              A link
            </ButtonLink>
            <TextLink href="/">A text link</TextLink>
            <PendingDemo />
          </div>
        </Section>

        <Section title="Badges">
          <div className="flex flex-wrap gap-12">
            <Badge tone="draft">Draft</Badge>
            <Badge>Awaiting approval</Badge>
            <Badge tone="approved">Approved</Badge>
            <Badge tone="approved">Shared</Badge>
            <Badge>Completed</Badge>
          </div>
        </Section>

        <Section title="Fields and select">
          <TextField label="Student name" autoComplete="off" />
          <TextField
            label="Activity title"
            error="Give the activity a title so students can recognise it."
          />
          <TextField
            label="Phone"
            type="tel"
            optional
            hint="Used only to contact the student."
          />
          <TextArea
            label="What did you notice?"
            defaultValue="Content good, grammar mistakes, confidence good."
          />
          <Select label="Batch" defaultValue="">
            <option value="" disabled>
              Choose a batch
            </option>
            <option>Sample batch A</option>
            <option>Sample batch B</option>
          </Select>
          <Select label="Teacher" error="Choose a teacher for this batch.">
            <option value="">Choose a teacher</option>
            <option>Teacher 1</option>
          </Select>
        </Section>

        <Section title="People">
          <RowList>
            <PersonRow
              name="Student 1"
              detail="Sample batch A"
              href={"/dev/shells/director/students" as Route}
              end={<Badge tone="approved">Shared</Badge>}
            />
            <PersonRow
              name="Student 2"
              detail="Has not signed in"
              end={<Button variant="secondary">Send link</Button>}
            />
            <PersonRow
              name="A student with a very long name that has to wrap on a phone"
              detail="a.very.long.sample.address.without.spaces@example.com"
              end={<Badge tone="draft">Draft</Badge>}
            />
          </RowList>
          <Progress done={8} total={14} text="8 of 14 shared" />
          <Progress done={0} total={0} text="No students yet" />
          <Ticks done={8} total={14} text="8 of 14 students have a note." />
        </Section>
      </div>

      <Section title="Feedback: who said it is always visible">
        <div className="grid items-start gap-24 desktop:grid-cols-3">
          <FeedbackPanel
            {...DEBATE}
            source={{
              kind: "teacher",
              approvedBy: "Teacher 1",
              aiHelped: true,
            }}
            date="28 Dec"
          />
          <FeedbackPanel
            {...DEBATE}
            source={{ kind: "ai-draft" }}
            nextStep="Say your main argument again in three short sentences."
            actions={
              <>
                <Button variant="secondary">Edit</Button>
                <Button variant="quiet">Write my own</Button>
              </>
            }
          />
          <FeedbackPanel
            source={{ kind: "ai-practice" }}
            title="Practice: introduce yourself"
            date="27 Dec"
            workOn="Pause between sentences."
          />
        </div>
        <p>
          The teacher&apos;s own words:{" "}
          <OriginalNote>
            content good, grammar mistakes, confidence good
          </OriginalNote>
        </p>
      </Section>

      <Section title="Tabs">
        <Tabs
          label="Batch"
          tabs={[
            { key: "students", label: "Students", content: "14 students." },
            { key: "teachers", label: "Teachers", content: "1 teacher." },
            { key: "history", label: "History", content: "No changes yet." },
          ]}
        />
      </Section>

      <Section title="Dialog and toast">
        <div className="flex flex-wrap gap-12">
          <DialogDemo />
          <ToastDemo />
        </div>
      </Section>

      <div className="grid gap-40 desktop:grid-cols-2">
        <Section title="Loading">
          <Loading slowAfterMs={2_147_483_647} />
        </Section>
        <Section title="Slow network">
          <SlowDemo />
        </Section>
        <Section title="Empty">
          <EmptyState
            title="No activities yet"
            action={<Button>New activity</Button>}
          >
            Create the first one for this batch. It takes a title and a date.
          </EmptyState>
        </Section>
        <Section title="Error">
          <ErrorDemo />
        </Section>
      </div>

      {(["director", "teacher", "student"] as const).map((role) => (
        <Section
          key={role}
          title={`Shell: ${role}`}
          end={
            <ButtonLink
              variant="secondary"
              href={`/dev/shells/${role}` as Route}
            >
              Open {role} full size
            </ButtonLink>
          }
        >
          <iframe
            title={`${role} shell at phone size`}
            src={`/dev/shells/${role}`}
            loading="lazy"
            className="h-[52.75rem] w-full max-w-[390px] border border-line"
          />
          <iframe
            title={`${role} shell at desktop size`}
            src={`/dev/shells/${role}`}
            loading="lazy"
            className="hidden h-[45rem] w-full border border-line desktop:block"
          />
        </Section>
      ))}
    </main>
  );
}
