import React, { useState } from "react";
import { PageHeading, StatusBadge, Field } from "./Ui.jsx";

export default function NewRequestPage({
  equipment,
  onSubmit,
  initialEquipment,
  locked = false,
  presets = [],
  membership = null,
}) {
  const available = equipment.filter((item) => item.available > 0);
  const [equipmentId, setEquipmentId] = useState(
    initialEquipment || available[0]?.id || "",
  );
  const selected =
    available.find((item) => item.id === equipmentId) || available[0];
  const publishedPresets = presets.filter(
    (preset) => preset.status === "Published",
  );

  return (
    <>
      <PageHeading
        title="New borrowing request"
        copy="Tell the lab team what you need and when you’ll bring it back."
      />
      {membership?.group && (
        <div className="pm-info-banner">
          <span className="pm-banner-icon">i</span>
          <div>
            <strong>
              {membership.group.group_name ||
                membership.group.group_code ||
                "Assigned group"}
            </strong>
            <p>
              Signed in as {membership.membership_role || "Member"}. Group
              requests are recorded against this assignment.
            </p>
          </div>
        </div>
      )}
      <section className={`panel ${locked ? "pm-locked-panel" : ""}`}>
        <div className="panel-head">
          <div>
            <h2>{locked ? "Request form locked" : "Request details"}</h2>
            <p>
              {locked
                ? "Only the assigned Group Leader can submit while there are no unresolved group incidents."
                : "Quantities are checked against current available inventory."}
            </p>
          </div>
          <StatusBadge>{locked ? "View only" : "Group Leader submission"}</StatusBadge>
        </div>
        <div className="panel-body">
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit(Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            <Field label="Equipment" full>
              <select
                name="equipmentId"
                value={equipmentId}
                onChange={(e) => setEquipmentId(e.target.value)}
                disabled={locked}
              >
                {available.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name} · {item.available} available
                  </option>
                ))}
              </select>
            </Field>
            {publishedPresets.length > 0 && (
              <Field label="Material preset" full>
                <select name="presetId" defaultValue="" disabled={locked}>
                  <option value="">No preset selected</option>
                  {publishedPresets.map((preset) => (
                    <option value={preset.id} key={preset.id}>
                      {preset.name || preset.title}
                      {preset.required ? " · Required" : ""}
                    </option>
                  ))}
                </select>
                <small className="field-hint">
                  Published presets keep the Group Leader request aligned with
                  the class kit.
                </small>
              </Field>
            )}
            <Field label="Quantity">
              <input
                name="quantity"
                type="number"
                min="1"
                max={selected?.available || 1}
                defaultValue="1"
                required
                disabled={locked}
              />
              <small className="field-hint">
                Available now: {selected?.available || 0} units
              </small>
            </Field>
            <Field label="Purpose">
              <input
                name="purpose"
                required
                placeholder="e.g. CPE 311 · Experiment 04"
                disabled={locked}
              />
            </Field>
            <Field label="Borrow date">
              <input
                name="borrowDate"
                type="date"
                defaultValue={new Date().toISOString().slice(0, 10)}
                required
                disabled={locked}
              />
            </Field>
            <Field label="Expected return date">
              <input
                name="dueDate"
                type="date"
                defaultValue={new Date(Date.now() + 7 * 86400000)
                  .toISOString()
                  .slice(0, 10)}
                required
                disabled={locked}
              />
            </Field>
            <Field label="Notes for the lab team" full>
              <textarea name="notes" disabled={locked} />
            </Field>
            <div className="form-actions full-width">
              <button
                className="primary-btn"
                type="submit"
                disabled={locked || !available.length}
              >
                Submit request →
              </button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
