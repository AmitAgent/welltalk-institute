import { Badge } from "@/components/ui/badge";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import type { OwnAssigned, OwnTask, OwnTry } from "@/modules/practice/student";
import { count } from "../batches/text";
import { PRACTICE_KIND_TEXT, practiceCountText } from "../practice/text";

const about = (task: OwnTask) =>
  `${PRACTICE_KIND_TEXT[task.kind]}, ${count(task.items, "question")}.`;

export const AssignedRows = ({ tasks }: { tasks: OwnAssigned[] }) => (
  <RowList>
    {tasks.map((task) => (
      <PersonRow
        key={task.id}
        name={task.title}
        href={`/my-practice/${task.id}`}
        detail={`From ${task.by}${task.dueOn ? `, until ${dayText(task.dueOn)}` : ""}. ${task.note ? `${task.note} ` : ""}${about(task)}`}
        end={task.done && <Badge>Done</Badge>}
      />
    ))}
  </RowList>
);
export const TaskRows = ({ tasks }: { tasks: OwnTask[] }) => (
  <RowList>
    {tasks.map((task) => (
      <PersonRow
        key={task.id}
        name={task.title}
        href={`/my-practice/${task.id}`}
        detail={`${task.topic}. ${about(task)}${task.lastDay ? ` Last done on ${dayText(task.lastDay)}.` : ""}`}
      />
    ))}
  </RowList>
);
export const TryRows = ({ tries }: { tries: OwnTry[] }) => (
  <RowList>
    {tries.map((one) => (
      <PersonRow
        key={one.id}
        name={one.title}
        href={`/my-practice/tries/${one.id}`}
        detail={`${dayText(one.day)}. ${practiceCountText(one.counts)}.`}
      />
    ))}
  </RowList>
);
