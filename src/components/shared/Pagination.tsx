import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";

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
    <nav aria-label="Pages" className="grid grid-cols-3 items-center">
      <span>{page > 1 ? <Button asChild variant="outline"><Link href={`${basePath}?page=${page - 1}`}><ArrowLeft aria-hidden="true" />Newer</Link></Button> : null}</span>
      <span className="text-center text-muted tabular-nums">Page {page} of {pages}</span>
      <span className="text-end">{page < pages ? <Button asChild variant="outline"><Link href={`${basePath}?page=${page + 1}`}>Older<ArrowRight aria-hidden="true" /></Link></Button> : null}</span>
    </nav>
  );
}
