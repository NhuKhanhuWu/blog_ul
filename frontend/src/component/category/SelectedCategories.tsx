/** @format */

import { ICategory } from "../../types/category.type";
import styles from "./SelectedCategories.module.scss";

interface SelectedCategoriesProps {
  categories: ICategory[];
  onRemove: (id: string) => void;
  variant?: "default" | "summary";
}

function SelectedCategories({
  categories,
  onRemove,
  variant = "default",
}: SelectedCategoriesProps) {
  if (categories.length === 0) return null;

  return (
    <div
      className={`${styles.chips} ${
        variant === "summary" ? styles.summary : ""
      }`}>
      {categories.map((category) => (
        <div key={category._id} className={styles.chip}>
          <span>{category.name}</span>

          <button
            type="button"
            onClick={() => onRemove(category._id)}
            className={styles.removeBtn}>
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export default SelectedCategories;
