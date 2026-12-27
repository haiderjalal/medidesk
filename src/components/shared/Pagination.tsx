import Link from "next/link";
import type { ReactElement } from "react";

interface PaginationProps {
  basePath: string;
  page: number;
  pageSize: number;
  total: number;
}

export function Pagination({ basePath, page, pageSize, total }: PaginationProps): ReactElement | null {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between">
      {page > 1 ? <Link className="py-2 text-primary underline" href={`${basePath}?page=${page - 1}`}>Newer</Link> : <span />}
      <span className="text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link className="py-2 text-primary underline" href={`${basePath}?page=${page + 1}`}>Older</Link> : <span />}
    </nav>
  );
}
