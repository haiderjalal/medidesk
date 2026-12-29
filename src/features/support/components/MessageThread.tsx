import type { ReactElement } from "react";

import type { SupportThread } from "@/features/support/repositories/support.repository";
import { formatDateTime } from "@/lib/dates/format";
import { cn } from "@/lib/utils";

export function MessageThread({ messages, timezone }: { messages: SupportThread["messages"]; timezone: string }): ReactElement {
  return (
    <ol className="space-y-4">
      {messages.map((message) => (
        <li key={message.id} className={cn("max-w-2xl rounded-2xl border border-line p-4", message.from_support ? "bg-background" : "ms-auto bg-surface")}>
          <p className="text-xs text-muted">{message.author}, <time dateTime={message.created_at}>{formatDateTime(message.created_at, timezone)}</time></p>
          <p dir="auto" className="mt-1.5 leading-relaxed break-words whitespace-pre-wrap">{message.body}</p>
        </li>
      ))}
    </ol>
  );
}
