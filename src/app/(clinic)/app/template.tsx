import type { ReactElement, ReactNode } from "react";

/** Unlike a layout, this is new on every navigation, which replays the entrance. */
export default function PageTemplate({ children }: { children: ReactNode }): ReactElement {
  return <div className="animate-rise space-y-6">{children}</div>;
}
