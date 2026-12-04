import React from "react";
import { PageHeading, Panel, Table, StatusBadge } from "./Ui.jsx";

export default function AdminApprovalsPage({ items, onResolve }) {
  return (
    <>
      <PageHeading
        title="Role approvals"
        copy="Review access requests. Applicants keep Student access until approved."
      />
      <Panel
        title="Pending requests"
        copy={`${items.length} request${items.length === 1 ? "" : "s"} awaiting review`}
      >
        <Table
          headers={["Applicant", "Requested access", "Request date", "Actions"]}
        >
          {items.map((row) => (
            <tr key={row.id}>
              <td>
                {row.display_name || "Unnamed applicant"}
                <span className="table-secondary">{row.email}</span>
              </td>
              <td>
                <StatusBadge>{row.requested_role}</StatusBadge>
              </td>
              <td>
                {row.created_at
                  ? new Date(row.created_at).toLocaleDateString()
                  : "—"}
              </td>
              <td>
                <div className="approval-actions">
                  <button
                    className="primary-btn"
                    onClick={() => onResolve(row, true)}
                  >
                    Approve
                  </button>
                  <button
                    className="danger-btn"
                    onClick={() => onResolve(row, false)}
                  >
                    Reject
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
