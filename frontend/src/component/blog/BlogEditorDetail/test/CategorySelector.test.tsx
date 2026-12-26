/** @format */

import { useState, type ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ICategory } from "../../../../types/category.type";
import type { CategoryRecommendation } from "../../../../types/category-recommendation.type";

const { useCategoriesMock } = vi.hoisted(() => ({
  useCategoriesMock: vi.fn(),
}));

vi.mock("../../../../hook/search/useCategories", () => ({
  useCategories: useCategoriesMock,
}));

vi.mock("../../../../hook/shared/useDebounce", () => ({
  useDebounce: (value: unknown) => value,
}));

vi.mock("../../../../hook/shared/useIntersectionObserver", () => ({
  useIntersectionObserver: () => ({ lastElementRef: vi.fn() }),
}));

import CategorySelector from "../CategorySelector";

const availableCategories: ICategory[] = [
  { _id: "category-tech", name: "Technology" },
  { _id: "category-writing", name: "Writing" },
  { _id: "category-design", name: "Design" },
];

const aiCategory: CategoryRecommendation = {
  categoryId: "category-ai",
  name: "Applied AI",
  score: 0.824,
};

type SelectorProps = ComponentProps<typeof CategorySelector>;

interface StatefulSelectorProps extends Omit<
  SelectorProps,
  "selectedCategories" | "onChange"
> {
  initialSelected?: ICategory[];
}

function StatefulSelector({
  initialSelected = [],
  onSuggest = vi.fn(),
  ...props
}: StatefulSelectorProps) {
  const [selectedCategories, setSelectedCategories] = useState(initialSelected);

  return (
    <CategorySelector
      {...props}
      selectedCategories={selectedCategories}
      onChange={setSelectedCategories}
      onSuggest={onSuggest}
    />
  );
}

function renderSelector(props: Partial<SelectorProps> = {}) {
  const onChange = vi.fn();
  const rendered = render(
    <CategorySelector
      selectedCategories={[]}
      onChange={onChange}
      onSuggest={vi.fn()}
      {...props}
    />,
  );

  return { ...rendered, onChange };
}

function renderStatefulSelector(props: StatefulSelectorProps = {}) {
  return render(<StatefulSelector {...props} />);
}

describe("CategorySelector", () => {
  beforeEach(() => {
    useCategoriesMock.mockReset();
    useCategoriesMock.mockImplementation((search = "") => ({
      data: {
        pages: [
          {
            data: availableCategories.filter((category) =>
              category.name.toLowerCase().includes(search.toLowerCase()),
            ),
          },
        ],
      },
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isPending: false,
      isFetchingNextPage: false,
    }));
  });

  it("renders categories already selected by the user", () => {
    renderSelector({
      selectedCategories: [{ _id: "category-writing", name: "Writing" }],
    });

    expect(screen.getAllByText("Writing")).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "Writing" })).toBeChecked();
  });

  it("shows text-only suggestion chips without selecting them", () => {
    renderSelector({ recommendations: [aiCategory] });

    expect(screen.getByText("Suggested Categories")).toBeInTheDocument();
    expect(screen.getByText("Applied AI")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText(/confidence|probability|%/i)).toBeNull();
  });

  it("collapses suggestions independently from the full category list", async () => {
    const user = userEvent.setup();
    renderSelector({ recommendations: [aiCategory] });

    await user.click(
      screen.getByRole("button", { name: "Collapse suggestions" }),
    );

    expect(screen.queryByText("Applied AI")).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Technology" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Expand suggestions" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses the full category list independently from suggestions", async () => {
    const user = userEvent.setup();
    renderSelector({ recommendations: [aiCategory] });

    await user.click(
      screen.getByRole("button", { name: "Collapse categories" }),
    );

    expect(
      screen.queryByRole("checkbox", { name: "Technology" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Expand categories" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("adds a suggested category only after an explicit Add action", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSelector({ recommendations: [aiCategory] });

    await user.click(
      screen.getByRole("button", { name: "Add Applied AI" }),
    );

    expect(onChange).toHaveBeenCalledWith([
      { _id: aiCategory.categoryId, name: aiCategory.name },
    ]);
  });

  it("removes an explicitly selected suggested category", async () => {
    const user = userEvent.setup();
    renderStatefulSelector({
      initialSelected: [{ _id: aiCategory.categoryId, name: aiCategory.name }],
      recommendations: [aiCategory],
    });

    await user.click(
      screen.getByRole("button", { name: "Remove Applied AI" }),
    );

    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("preserves existing selections when recommendations arrive", () => {
    const existing = { _id: "category-writing", name: "Writing" };
    const { rerender, onChange } = renderSelector({
      selectedCategories: [existing],
      recommendations: undefined,
    });

    rerender(
      <CategorySelector
        selectedCategories={[existing]}
        onChange={onChange}
        recommendations={[aiCategory]}
        onSuggest={vi.fn()}
      />,
    );

    expect(screen.getAllByText("Writing")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not overwrite selections when recommendation results change", () => {
    const existing = { _id: "category-writing", name: "Writing" };
    const { rerender, onChange } = renderSelector({
      selectedCategories: [existing],
      recommendations: [aiCategory],
    });
    const nextRecommendation: CategoryRecommendation = {
      categoryId: "category-design",
      name: "Design",
      score: 0.71,
    };

    rerender(
      <CategorySelector
        selectedCategories={[existing]}
        onChange={onChange}
        recommendations={[nextRecommendation]}
        onSuggest={vi.fn()}
      />,
    );

    expect(screen.getAllByText("Writing")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Add Design" }),
    ).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can add a suggestion that is absent from the current query results", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSelector({ recommendations: [aiCategory] });

    expect(
      screen.queryByRole("checkbox", { name: "Applied AI" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Add Applied AI" }),
    );

    expect(onChange).toHaveBeenCalledWith([
      { _id: aiCategory.categoryId, name: aiCategory.name },
    ]);
  });

  it("keeps category search and ordinary selection working", async () => {
    const user = userEvent.setup();
    renderStatefulSelector();

    await user.type(
      screen.getByPlaceholderText("Search categories..."),
      "Writing",
    );
    const writingCheckbox = screen.getByRole("checkbox", { name: "Writing" });

    expect(
      screen.queryByRole("checkbox", { name: "Technology" }),
    ).not.toBeInTheDocument();
    await user.click(writingCheckbox);

    expect(writingCheckbox).toBeChecked();
    expect(screen.getAllByText("Writing")).toHaveLength(2);
  });

  it("enforces the 50-category limit for suggested categories", () => {
    const selected = Array.from({ length: 50 }, (_, index) => ({
      _id: `selected-${index}`,
      name: `Selected ${index}`,
    }));
    renderStatefulSelector({
      initialSelected: selected,
      recommendations: [aiCategory],
    });

    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toBeDisabled();
    expect(screen.getByText(/up to 50 categories/i)).toBeInTheDocument();
  });

  it("enforces the 50-category limit for ordinary search results", async () => {
    const user = userEvent.setup();
    const selected = Array.from({ length: 49 }, (_, index) => ({
      _id: `selected-${index}`,
      name: `Selected ${index}`,
    }));
    renderStatefulSelector({
      initialSelected: selected,
      recommendations: [aiCategory],
    });

    await user.click(screen.getByRole("checkbox", { name: "Technology" }));

    expect(screen.getByRole("checkbox", { name: "Technology" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Writing" }));
    expect(screen.getByRole("checkbox", { name: "Writing" })).not.toBeChecked();
  });

  it("allows selected suggestions to be removed at the 50-category limit", async () => {
    const user = userEvent.setup();
    const selected = [
      ...Array.from({ length: 49 }, (_, index) => ({
        _id: `selected-${index}`,
        name: `Selected ${index}`,
      })),
      { _id: aiCategory.categoryId, name: aiCategory.name },
    ];
    renderStatefulSelector({
      initialSelected: selected,
      recommendations: [aiCategory],
    });

    await user.click(
      screen.getByRole("button", { name: "Remove Applied AI" }),
    );

    expect(
      screen.getByRole("button", { name: "Add Applied AI" }),
    ).toBeEnabled();
    expect(screen.getAllByRole("button", { name: "✕" })).toHaveLength(49);
  });

  it("renders recommendation loading, empty, and error states", () => {
    const { rerender } = renderSelector({
      isRecommending: true,
      recommendations: undefined,
    });

    expect(
      screen.getByText("Generating category suggestions..."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Suggesting..." }),
    ).toBeDisabled();

    rerender(
      <CategorySelector
        selectedCategories={[]}
        onChange={vi.fn()}
        onSuggest={vi.fn()}
        recommendations={[]}
      />,
    );
    expect(
      screen.getByText("No category suggestions available."),
    ).toBeInTheDocument();

    rerender(
      <CategorySelector
        selectedCategories={[]}
        onChange={vi.fn()}
        onSuggest={vi.fn()}
        recommendationError={new Error("Recommendation failed")}
      />,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("retries recommendations through the supplied callback", async () => {
    const user = userEvent.setup();
    const onSuggest = vi.fn();
    renderSelector({
      recommendationError: new Error("Recommendation failed"),
      onSuggest,
    });

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(onSuggest).toHaveBeenCalledTimes(1);
  });
});
