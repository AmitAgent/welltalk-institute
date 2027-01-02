import type { Activity, Group, Participant } from "./records";

/** One student or one group a note can be about. They stay two different things everywhere. */
export type TargetKind = "person" | "group";
export type Target = {
  kind: TargetKind;
  /** The participant's or the group's id in this activity. */
  id: string;
  name: string;
  /** "Group A, presenter" for a student, "One Student, Two Student" for a group. */
  detail: string;
  /**
   * Whether feedback is expected. In an individual activity from every student who took part; in a group activity
   * from every group, while notes about single members are welcome extras.
   */
  expected: boolean;
};

/** In the order a teacher works through them: a group, then its members. The absent are left out. */
export function targetsOf({
  mode,
  groups,
  people,
}: Pick<Activity, "mode"> & {
  groups: Group[];
  people: Participant[];
}): Target[] {
  const present = people.filter((person) => !person.absent);
  const person = (
    { id, name, presenter }: Participant,
    group: Group | null,
  ): Target => ({
    kind: "person",
    id,
    name,
    detail: [group?.name, presenter && "presenter"].filter(Boolean).join(", "),
    expected: mode === "individual" || !group,
  });
  return [
    ...groups.flatMap((group) => {
      const members = present.filter((p) => p.groupId === group.id);
      if (members.length === 0) return [];
      return [
        {
          kind: "group",
          id: group.id,
          name: group.name,
          detail: members.map((member) => member.name).join(", "),
          expected: true,
        } satisfies Target,
        ...members.map((member) => person(member, group)),
      ];
    }),
    ...present.filter((p) => !p.groupId).map((p) => person(p, null)),
  ];
}
