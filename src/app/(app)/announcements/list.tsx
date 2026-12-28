import { Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { momentText } from "@/lib/today";
import type { Access } from "@/modules/access";
import {
  listAnnouncements,
  type OwnAnnouncement,
} from "@/modules/announcements";
import { forText } from "./text";

const SHOWN = 3;

export const AnnouncementRows = ({ list }: { list: OwnAnnouncement[] }) => (
  <RowList>
    {list.map((one) => (
      <PersonRow
        key={one.id}
        name={one.title}
        href={`/announcements/${one.id}`}
        detail={`${forText(one.batchName)}. From ${one.by}, ${momentText(one.at)}.`}
        end={!one.opened && <Badge>New</Badge>}
      />
    ))}
  </RowList>
);

/** On every home: what is for this person now. Nothing at all when there is nothing. */
export async function NewAnnouncements({ access }: { access: Access }) {
  const list = await listAnnouncements(access);
  if (list.length === 0) return null;
  return (
    <Section
      title="Announcements"
      end={
        list.length > SHOWN && (
          <TextLink href="/announcements">{`See all ${list.length}`}</TextLink>
        )
      }
    >
      <AnnouncementRows list={list.slice(0, SHOWN)} />
    </Section>
  );
}
