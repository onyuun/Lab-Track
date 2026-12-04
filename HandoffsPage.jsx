import React from "react";
import { itemNames, StatusBadge, PageHeading, Panel, Table } from "./Ui.jsx";

export function ProcessingPage({ requests, equipment, onRelease, onReturn }) {
  const active = requests.filter((r) =>
    ["Approved", "Released"].includes(r.status),
  );
  return (
    <>
      <PageHeading
        title="Release & return"
        copy="Record equipment handoffs at the desk."
      />
      <Panel title="Awaiting handoff or return">
        <Table headers={["Request", "Borrower", "Items", "Status", "Action"]}>
          {active.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>{r.requester}</td>
              <td>{itemNames(r, equipment)}</td>
              <td>
                <StatusBadge>{r.status}</StatusBadge>
              </td>
              <td>
                {r.status === "Approved" ? (
                  <button className="primary-btn" onClick={() => onRelease(r)}>
                    Release
                  </button>
                ) : (
                  <button className="primary-btn" onClick={() => onReturn(r)}>
                    Process return
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}

export function OverduePage({ requests, equipment, onContact }) {
  const overdue = requests.filter(
    (r) =>
      r.status === "Overdue" ||
      (r.status === "Released" && new Date(r.dueDate) < new Date()),
  );
  return (
    <>
      <PageHeading
        title="Overdue monitor"
        copy="Follow up on borrowing records past their due date."
      />
      <Panel title="Overdue records">
        <Table
          headers={["Request", "Borrower", "Equipment", "Due date", "Action"]}
        >
          {overdue.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>{r.requester}</td>
              <td>{itemNames(r, equipment)}</td>
              <td>{r.dueDate}</td>
              <td>
                <button className="secondary-btn" onClick={() => onContact(r)}>
                  Contact borrower
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
