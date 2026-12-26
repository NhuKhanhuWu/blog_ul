/** @format */

import { useCategorySelector } from "../../../hook/category/useCategorySelector";
import { ICategory } from "../../../types/category.type";
import { CategoryRecommendation } from "../../../types/category-recommendation.type";
import { FaCheckCircle } from "react-icons/fa";
import SelectedCategories from "../../category/SelectedCategories";
import CategoryList from "./CategoryList";
import CategorySuggestions from "./CategorySuggestions";
import styles from "./BlogEditorDetail.module.scss";

interface CategorySelectorProps {
  selectedCategories: ICategory[];
  onChange: (categories: ICategory[]) => void;
  maxSelected?: number;
  recommendations?: CategoryRecommendation[];
  recommendationError?: Error | null;
  isRecommending?: boolean;
  onSuggest?: () => void;
}

function CategorySelector({
  selectedCategories,
  onChange,
  maxSelected = 50,
  recommendations,
  recommendationError,
  isRecommending = false,
  onSuggest,
}: CategorySelectorProps) {
  const selectedIds = selectedCategories.map((category) => category._id);
  const {
    search,
    setSearch,
    categories,
    select,
    remove,
    canSelectMore,
    isPending,
    isFetchingNextPage,
    lastElementRef,
  } = useCategorySelector({
    selectedIds,
    maxSelected,
  });

  const handleToggle = (category: ICategory) => {
    const isSelected = selectedIds.includes(category._id);

    // Remove
    if (isSelected) {
      remove(category._id);

      onChange(selectedCategories.filter((item) => item._id !== category._id));

      return;
    }

    // Select
    if (!canSelectMore) return;

    const newIds = select(category);

    if (!newIds) return;

    onChange([...selectedCategories, category]);
  };

  const handleRemove = (id: string) => {
    remove(id);

    onChange(selectedCategories.filter((category) => category._id !== id));
  };

  return (
    <div className={styles.categorySelector}>
      {onSuggest && (
        <CategorySuggestions
          recommendations={recommendations}
          recommendationError={recommendationError}
          isRecommending={isRecommending}
          onSuggest={onSuggest}
          selectedIds={selectedIds}
          canSelectMore={canSelectMore}
          onToggle={handleToggle}
        />
      )}

      <CategoryList
        search={search}
        onSearchChange={setSearch}
        categories={categories}
        selectedIds={selectedIds}
        onToggle={handleToggle}
        lastElementRef={lastElementRef}
        isPending={isPending}
        isFetchingNextPage={isFetchingNextPage}
      />

      <div className={styles.selectedSummary}>
        <div className={styles.selectedStatus}>
          <FaCheckCircle aria-hidden="true" />
          <span>
            {selectedCategories.length === 0
              ? "No category selected"
              : `${selectedCategories.length} ${
                  selectedCategories.length === 1 ? "category" : "categories"
                } selected`}
          </span>
        </div>
        <SelectedCategories
          categories={selectedCategories}
          onRemove={handleRemove}
          variant="summary"
        />
      </div>

      {selectedIds.length >= maxSelected && (
        <p className="error-mgs">
          You can only select up to {maxSelected} categories.
        </p>
      )}
    </div>
  );
}

export default CategorySelector;
