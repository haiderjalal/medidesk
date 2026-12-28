import type { ReactElement } from "react";

interface MoneyTableProps {
  heading: string;
  columns: string[];
  rows: { label: string; cells: string[] }[];
}

export function MoneyTable({ heading, columns, rows }: MoneyTableProps): ReactElement {
  if (rows.length === 0) return <p className="text-muted">Nothing in this period.</p>;
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full tabular-nums">
        <thead><tr className="border-b border-line text-xs text-muted"><th scope="col" className="py-2 text-start">{heading}</th>{columns.map((column) => <th key={column} scope="col" className="py-2 ps-3 text-end">{column}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-b border-line last:border-0">
              <th scope="row" className="py-2.5 text-start font-medium break-words">{row.label}</th>
              {row.cells.map((cell, position) => <td key={columns[position]} className="py-2.5 ps-3 text-end whitespace-nowrap">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
