import React, { useMemo, useState } from "react";
import {
  dateFmt,
  timeFmt,
  itemNames,
  availability,
  StatusBadge,
  PageHeading,
  Stat,
  Empty,
  Panel,
  Table,
  RequestTable,
  Field,
} from "./Ui.jsx";

export function RequestsPage({ requests, equipment, onOpen, onCancel }) {
  return (
    <>
      <PageHeading
        title="My requests"
        copy="Track review, release, and return status for your requests."
      />
      <div className="request-list">
        {requests.length ? (
          requests.map((r) => (
            <article className="request-card" key={r.id}>
              <div className="request-card-top">
                <div>
                  <div className="request-id">
                    {r.id} · submitted {dateFmt(r.submittedAt)}
                  </div>
                  <h3>{r.purpose}</h3>
                  <p className="request-card-sub">{itemNames(r, equipment)}</p>
                </div>
                <StatusBadge>{r.status}</StatusBadge>
              </div>
              <div className="request-meta">
                <span>
                  Borrow date<strong>{dateFmt(r.borrowDate)}</strong>
                </span>
                <span>
                  Expected return<strong>{dateFmt(r.dueDate)}</strong>
                </span>
                <span>
                  Reviewed by<strong>{r.reviewer || "Pending review"}</strong>
                </span>
              </div>
              <div className="form-actions">
                <button className="secondary-btn" onClick={() => onOpen(r)}>
                  Details
                </button>
                {r.status === "Pending" && (
                  <button className="danger-btn" onClick={() => onCancel(r)}>
                    Cancel request
                  </button>
                )}
              </div>
            </article>
          ))
        ) : (
          <Empty
            title="Your request list is clear"
            copy="When you request equipment, its review timeline appears here."
          />
        )}
      </div>
    </>
  );
}
export function HistoryPage({ requests, equipment, onOpen }) {
  const history = requests.filter((r) =>
    ["Returned", "Overdue", "Released", "Rejected", "Cancelled"].includes(
      r.status,
    ),
  );
  return (
    <>
      <PageHeading
        title="My history"
        copy="Your completed and active equipment records."
      />
      <Panel title="Borrowing history">
        <RequestTable
          requests={history}
          equipment={equipment}
          onOpen={onOpen}
        />
      </Panel>
    </>
  );
}
export function NotificationsPage({ notifications, onMarkRead, roster = [] }) {
  return (
    <>
      <PageHeading
        title="Notifications"
        copy="Updates from laboratory staff and your class workspace."
        action={
          <button className="secondary-btn" onClick={onMarkRead}>
            Mark all read
          </button>
        }
      />
      <Panel title="Recent activity">
        <div className="activity-list">
          {[...notifications, ...roster].map((n, i) => (
            <div className="activity-row" key={n.id || i}>
              <span className="activity-dot" />
              <div className="activity-copy">
                <strong>
                  {n.title || n.summary || n.message || "LabTrack update"}
                </strong>
                <span>{n.body || n.message || n.section || ""}</span>
              </div>
              <span className="activity-time">{timeFmt(n.created_at)}</span>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
