import React, { useState } from "react";
import { StatusBadge, PageHeading, Panel, Table, Field } from "./Ui.jsx";

export default function EquipmentPage({ equipment, onSave, onArchive }) {
  const [editing, setEditing] = useState(null);
  const save = async (row) => {
    await onSave(editing.id, row);
    setEditing(null);
  };
  return (
    <>
      <PageHeading
        title="Equipment management"
        copy="Maintain inventory records and current availability."
        action={
          <button
            className="primary-btn"
            onClick={() =>
              setEditing({
                name: "",
                category: "Other",
                total: 1,
                available: 1,
                condition: "Good",
                status: "Available",
                location: "",
                description: "",
              })
            }
          >
            ＋ Add equipment
          </button>
        }
      />
      <Panel title="Active equipment">
        <Table
          headers={[
            "Equipment",
            "Category",
            "Available",
            "Condition",
            "Actions",
          ]}
        >
          {equipment.map((item) => (
            <tr key={item.id}>
              <td>
                <span className="table-primary">{item.name}</span>
                <span className="table-secondary">{item.location}</span>
              </td>
              <td>{item.category}</td>
              <td>
                {item.available} / {item.total}
              </td>
              <td>
                <StatusBadge>{item.condition}</StatusBadge>
              </td>
              <td>
                <button
                  className="secondary-btn"
                  onClick={() => setEditing(item)}
                >
                  Edit
                </button>{" "}
                <button className="danger-btn" onClick={() => onArchive(item)}>
                  Archive
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
      {editing && (
        <EquipmentEditor
          item={editing}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
    </>
  );
}

function EquipmentEditor({ item, onClose, onSave }) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal modal-wide" role="dialog" aria-modal="true">
        <header className="modal-head">
          <h2>{item.id ? "Edit equipment" : "Add equipment"}</h2>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              onSave(Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            {[
              "name",
              "category",
              "location",
              "total",
              "available",
              "condition",
              "status",
              "description",
            ].map((name) => (
              <Field key={name} label={name}>
                <input
                  name={name}
                  defaultValue={item[name] ?? ""}
                  type={
                    ["total", "available"].includes(name) ? "number" : "text"
                  }
                  required={["name", "location", "total", "available"].includes(
                    name,
                  )}
                />
              </Field>
            ))}
            <div className="form-actions full-width">
              <button type="button" className="secondary-btn" onClick={onClose}>
                Cancel
              </button>
              <button className="primary-btn">Save</button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
