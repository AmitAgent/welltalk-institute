/** Label and value, one under the other. A missing value says so. */
export const Facts = ({
  facts,
}: {
  facts: (readonly [label: string, value: string | null | undefined])[];
}) => (
  <dl className="grid gap-x-24 gap-y-12 tablet:grid-cols-[max-content_1fr]">
    {facts.map(([label, value]) => (
      <div key={label} className="tablet:contents">
        <dt className="text-ink-muted">{label}</dt>
        <dd className="[overflow-wrap:anywhere]">{value || "Not recorded"}</dd>
      </div>
    ))}
  </dl>
);
