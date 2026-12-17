import type { ReactNode } from "react";

/** A notice in place of a page: what went wrong, then the ways on (FR-253). */
export function ErrorNotice({
  eyebrow,
  title,
  body,
  children,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
      {eyebrow ? (
        <p className="text-xs font-semibold tracking-wider text-gray-500 uppercase">{eyebrow}</p>
      ) : null}
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      {body ? <p className="max-w-md text-sm text-gray-600">{body}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-3">{children}</div> : null}
    </section>
  );
}
