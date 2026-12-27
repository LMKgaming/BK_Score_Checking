import React from "react";

export function DataTable({ caption, columns, rows, getRowKey, emptyText = "Không có dữ liệu." }) {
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
          {rows.map((row, idx) => (
            <tr key={getRowKey ? getRowKey(row, idx) : idx}>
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
          ))}
        </tbody>
      </table>
    </div>
  );
}
