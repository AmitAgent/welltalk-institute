"use client";

import { CopyText } from "@/components/ui/copy-text";

export const BackupCodes = ({ codes }: { codes: string[] }) => (
  <div className="flex w-full flex-col gap-16">
    <p>
      Keep these somewhere safe, away from your phone. Each works once if you
      lose the phone. <strong>They are not shown again.</strong>
    </p>
    <ul
      data-secret
      className="grid grid-cols-2 gap-8 rounded-panel border border-line bg-surface p-16 font-semibold"
    >
      {codes.map((code) => (
        <li key={code}>{code}</li>
      ))}
    </ul>
    <CopyText
      label="All codes together"
      text={codes.join(" ")}
      button="Copy codes"
    />
  </div>
);
