/** @format */

import { useState, type Ref } from "react";
import { FaChevronDown, FaChevronUp, FaLayerGroup } from "react-icons/fa";
import { ICategory } from "../../../types/category.type";
import styles from "./BlogEditorDetail.module.scss";

interface CategoryListProps {
  search: string;
  onSearchChange: (search: string) => void;
  categories: ICategory[];
  selectedIds: string[];
  onToggle: (category: ICategory) => void;
  lastElementRef: Ref<HTMLDivElement>;
  isPending: boolean;
  isFetchingNextPage: boolean;
}

function CategoryList({
  search,
  onSearchChange,
  categories,
  selectedIds,
  onToggle,
  lastElementRef,
  isPending,
  isFetchingNextPage,
}: CategoryListProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <section className={styles.categoryListPanel}>
      <div className={styles.sectionHeader}>
        <div className={styles.sectionTitleGroup}>
          <FaLayerGroup aria-hidden="true" />
          <h4 className={styles.sectionTitle}>All Categories</h4>
        </div>
        <button
          type="button"
          className={styles.collapseButton}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? "Expand categories" : "Collapse categories"}
          aria-controls="category-list-content"
          onClick={() => setIsCollapsed((collapsed) => !collapsed)}>
          {isCollapsed ? <FaChevronDown /> : <FaChevronUp />}
        </button>
      </div>

      <div id="category-list-content" className={styles.categoryListContent}>
        {!isCollapsed && (
          <>
            <div className={styles.categorySearch}>
              <input
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Search categories..."
                className={`input ${styles.searchInput}`}
              />
            </div>

            <div className={styles.categories}>
              {categories.map((category) => {
                const selected = selectedIds.includes(category._id);

                return (
                  <div
                    className={`checkbox ${styles.categoryOption}`}
                    key={category._id}>
                    <input
                      id={category._id}
                      type="checkbox"
                      value={category._id}
                      checked={selected}
                      onChange={() => onToggle(category)}
                    />

                    <label htmlFor={category._id}>{category.name}</label>
                  </div>
                );
              })}

              <div ref={lastElementRef} style={{ height: "1px" }} />

              {(isPending || isFetchingNextPage) && <span>Loading...</span>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default CategoryList;
