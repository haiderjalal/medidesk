import type { ReactElement, ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <p className="text-center text-xl font-semibold text-primary">MediDesk</p>
      {children}
    </main>
  );
}
