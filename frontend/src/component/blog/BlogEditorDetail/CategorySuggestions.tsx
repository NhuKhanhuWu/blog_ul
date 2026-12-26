/** @format */

import { useState } from "react";
import { FaChevronDown, FaChevronUp, FaStar, FaSyncAlt } from "react-icons/fa";
import { CategoryRecommendation } from "../../../types/category-recommendation.type";
import { ICategory } from "../../../types/category.type";
import { getErrorMessage } from "../../../utils/core/get-error-message";
import styles from "./BlogEditorDetail.module.scss";

interface CategorySuggestionsProps {
  recommendations?: CategoryRecommendation[];
  recommendationError?: Error | null;
  isRecommending: boolean;
  onSuggest: () => void;
  selectedIds: string[];
  canSelectMore: boolean;
  onToggle: (category: ICategory) => void;
}

interface CategoryChipProps extends Pick<
  CategorySuggestionsProps,
  "selectedIds" | "canSelectMore" | "onToggle"
> {
  recommendation: CategoryRecommendation;
}

function CategoryChip({
  recommendation,
  selectedIds,
  canSelectMore,
  onToggle,
}: CategoryChipProps) {
  const category: ICategory = {
    _id: recommendation.categoryId,
    name: recommendation.name,
  };
  const selected = selectedIds.includes(category._id);

  return (
    <button
      type="button"
      className={`${styles.recommendation} ${
        selected ? styles.recommendationSelected : ""
      }`}
      aria-pressed={selected}
      aria-label={`${selected ? "Remove" : "Add"} ${category.name}`}
      disabled={!selected && !canSelectMore}
      onClick={() => onToggle(category)}>
      <span>{category.name}</span>
      <span className={styles.recommendationAction}>+</span>
    </button>
  );
}

function CategorySuggestions({
  recommendations,
  recommendationError,
  isRecommending,
  onSuggest,
  selectedIds,
  canSelectMore,
  onToggle,
}: CategorySuggestionsProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const haveSuggCtg =
    !isRecommending &&
    !recommendationError &&
    recommendations &&
    recommendations.length > 0;

  return (
    <section className={styles.recommendationPanel}>
      <div className={styles.sectionHeader}>
        <div className={styles.suggestionHeading}>
          <FaStar className={styles.suggestionIcon} aria-hidden="true" />
          <div>
            <div className={styles.suggestionTitle}>
              <h4>Suggested Categories</h4>
              <span
                className={styles.suggestionInfo}
                role="img"
                aria-label="Suggestions are based on your blog content"
                title="Suggestions are based on your blog content"></span>
            </div>
            <p>Based on your blog content</p>
          </div>
        </div>
        <div className={styles.sectionActions}>
          <button
            type="button"
            className={styles.refreshButton}
            aria-label={isRecommending ? "Suggesting..." : "Suggest Categories"}
            onClick={onSuggest}
            disabled={isRecommending}>
            <FaSyncAlt aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.collapseButton}
            aria-expanded={!isCollapsed}
            aria-label={
              isCollapsed ? "Expand suggestions" : "Collapse suggestions"
            }
            aria-controls="category-suggestions-content"
            onClick={() => setIsCollapsed((collapsed) => !collapsed)}>
            {isCollapsed ? <FaChevronDown /> : <FaChevronUp />}
          </button>
        </div>
      </div>

      <div
        id="category-suggestions-content"
        className={styles.suggestionsContent}>
        {!isCollapsed && (
          <>
            {isRecommending && (
              <p className={styles.recommendationStatus} aria-live="polite">
                Generating category suggestions...
              </p>
            )}

            {recommendationError && (
              <div className={styles.recommendationError} role="alert">
                <p>{getErrorMessage(recommendationError)}</p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={onSuggest}
                  disabled={isRecommending}>
                  Retry
                </button>
              </div>
            )}

            {!isRecommending && !recommendationError && !haveSuggCtg && (
              <p className={styles.recommendationStatus}>
                No category suggestions available.
              </p>
            )}

            {haveSuggCtg && (
              <div className={styles.recommendations}>
                {recommendations.map((recommendation) => (
                  <CategoryChip
                    key={recommendation.categoryId}
                    canSelectMore={canSelectMore}
                    onToggle={onToggle}
                    recommendation={recommendation}
                    selectedIds={selectedIds}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default CategorySuggestions;
