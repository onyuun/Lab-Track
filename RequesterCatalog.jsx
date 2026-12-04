import React, { useMemo, useState } from "react";
import { availability, StatusBadge, PageHeading, Empty } from "./Ui.jsx";

export default function CatalogPage({ equipment, onDetails, navigate }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [stock, setStock] = useState("All availability");
  const categories = [
    "All categories",
    ...new Set(equipment.map((e) => e.category)),
  ];
  const list = useMemo(
    () =>
      equipment.filter(
        (e) =>
          (!search ||
            `${e.name} ${e.category} ${e.description}`
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (category === "All categories" || category === e.category) &&
          (stock === "All availability" || availability(e) === stock),
      ),
    [equipment, search, category, stock],
  );
  return (
    <>
      <PageHeading
        title="Equipment catalog"
        copy="Browse what’s available, then make a request when you’re ready."
        action={
          <button className="primary-btn" onClick={() => navigate("request")}>
            ＋ New request
          </button>
        }
      />
      <div className="filter-bar">
        <div className="search-wrap">
          <input
            className="search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or category"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={stock} onChange={(e) => setStock(e.target.value)}>
          {["All availability", "Available", "Limited", "Unavailable"].map(
            (c) => (
              <option key={c}>{c}</option>
            ),
          )}
        </select>
        <span className="filter-count">
          {list.length} of {equipment.length} items
        </span>
      </div>
      <div className="equipment-grid">
        {list.map((item) => (
          <article className="equipment-card" key={item.id}>
            <div className="equipment-visual">
              <span className="equipment-symbol">{item.symbol || "□"}</span>
              <StatusBadge>{availability(item)}</StatusBadge>
            </div>
            <span className="equipment-category">{item.category}</span>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <div className="equipment-meta">
              <div>
                <span className="meta-label">Available</span>
                <span className="meta-value">
                  {item.available} / {item.total} units
                </span>
              </div>
              <div>
                <span className="meta-label">Condition</span>
                <span className="meta-value">{item.condition}</span>
              </div>
            </div>
            <div className="equipment-card-footer">
              <span>{item.location}</span>
              <button className="card-link" onClick={() => onDetails(item)}>
                View details →
              </button>
            </div>
          </article>
        ))}
      </div>
      {!list.length && (
        <Empty
          title="No equipment matched"
          copy="Try another keyword or clear a filter."
          action={
            <button
              className="secondary-btn"
              onClick={() => {
                setSearch("");
                setCategory("All categories");
                setStock("All availability");
              }}
            >
              Clear filters
            </button>
          }
        />
      )}
    </>
  );
}
