import React from "react";

export function DataTable({
  caption,
  columns,
  rows,
  getRowKey,
  emptyText = "Không có dữ liệu.",
  isRowExpandable,
  isRowExpanded,
  onToggleRow,
  renderExpandedRow,
}) {
  if (!rows || rows.length === 0) {
    return <p className="muted">{emptyText}</p>;
  }

  return (
    <div className="table-wrapper" role="region" aria-label={caption} tabIndex={0}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const rowKey = getRowKey ? getRowKey(row, idx) : idx;
            const expandable = Boolean(isRowExpandable?.(row, idx));
            const expanded = expandable && Boolean(isRowExpanded?.(row, idx));
            const rowClassName = expandable
              ? `is-clickable${expanded ? " is-expanded" : ""}`
              : undefined;

            const handleRowClick = expandable
              ? (e) => {
                  if (e.target.closest("button, a, input, select, label")) return;
                  onToggleRow?.(row, idx);
                }
              : undefined;

            const handleRowKeyDown = expandable
              ? (e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onToggleRow?.(row, idx);
                  }
                }
              : undefined;

            return (
              <React.Fragment key={rowKey}>
                <tr
                  className={rowClassName}
                  tabIndex={expandable ? 0 : undefined}
                  aria-expanded={expandable ? expanded : undefined}
                  onClick={handleRowClick}
                  onKeyDown={handleRowKeyDown}
                >
                  {columns.map((col, cIdx) => {
                    const content = col.render ? col.render(row, idx) : row[col.key];
                    if (cIdx === 0) {
                      return (
                        <th key={col.key} scope="row">
                          {content}
                        </th>
                      );
                    }
                    return (
                      <td key={col.key} data-label={col.label}>
                        {content}
                      </td>
                    );
                  })}
                </tr>
                {expanded && renderExpandedRow && (
                  <tr className="expanded-detail-row">
                    <td colSpan={columns.length}>{renderExpandedRow(row, idx)}</td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
