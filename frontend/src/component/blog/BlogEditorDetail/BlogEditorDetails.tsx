/** @format */
import { useBlogEditorContext } from "../../../context/BlogEditorContext";
import { useRecommendCategories } from "../../../hook/category/useRecommendCategories";
import styles from "./BlogEditorDetail.module.scss";
import CategorySelector from "./CategorySelector";
import { IoSettings } from "react-icons/io5";

function BlogEditorDetails() {
  const { blog, updateBlogField, getContent } = useBlogEditorContext();
  const { recommendations, error, isPending, suggest } =
    useRecommendCategories();

  const handleSuggestCategories = () => {
    suggest({
      title: blog.title,
      content: getContent(),
    });
  };

  return (
    <aside className={styles.sidebar}>
      <section>
        <CategorySelector
          selectedCategories={blog.categories}
          maxSelected={50}
          onChange={(categories) => updateBlogField("categories", categories)}
          recommendations={recommendations}
          recommendationError={error}
          isRecommending={isPending}
          onSuggest={handleSuggestCategories}
        />
      </section>

      <section>
        <div className={styles.sectionTitleGroup}>
          <IoSettings />
          <h4 className={styles.sectionTitle}>Publication settings</h4>
        </div>

        <div className={styles.setting}>
          <span>Visibility</span>

          <select
            value={blog.isPrivate ? "private" : "public"}
            onChange={(event) =>
              updateBlogField("isPrivate", event.target.value === "private")
            }>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </div>
      </section>
    </aside>
  );
}

export default BlogEditorDetails;
