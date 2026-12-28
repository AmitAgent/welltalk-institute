/** Indigo is done, soft indigo is left. The words beside it always say the same thing. */
export function Progress({
  done,
  total,
  text,
}: {
  done: number;
  total: number;
  /** For example "8 of 14 shared". */
  text: string;
}) {
  const percent = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-24 gap-y-8">
      <div
        aria-hidden="true"
        className="h-24 min-w-[10rem] flex-1 overflow-hidden rounded-control bg-indigo-soft"
      >
        <div className="h-full bg-indigo" style={{ width: `${percent}%` }} />
      </div>
      <span className="min-w-[8.5rem] tabular-nums">{text}</span>
    </div>
  );
}

/** One tick per student, for a teacher working through a class. */
export const Ticks = ({
  done,
  total,
  text,
}: {
  done: number;
  total: number;
  text: string;
}) => (
  <div className="flex flex-col gap-12">
    <p>{text}</p>
    <div aria-hidden="true" className="flex gap-4">
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={`h-8 flex-1 rounded-control ${index < done ? "bg-indigo" : "bg-indigo-soft"}`}
        />
      ))}
    </div>
  </div>
);
