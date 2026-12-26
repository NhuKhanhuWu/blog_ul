/** @format */

import type { PropsWithChildren } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  BlogDetailProps,
  ContentBlock,
} from "../../../../types/blog.type";
import type { ICategory } from "../../../../types/category.type";
import type { CategoryRecommendation } from "../../../../types/category-recommendation.type";

const {
  getContentMock,
  recommendCategoriesMock,
  reducerMock,
  saveDraftMock,
  useCategoriesMock,
} = vi.hoisted(() => ({
  getContentMock: vi.fn(),
  recommendCategoriesMock: vi.fn(),
  reducerMock: vi.fn(),
  saveDraftMock: vi.fn(),
  useCategoriesMock: vi.fn(),
}));

vi.mock("../../../../api/blog.api", () => ({
  saveDraft: saveDraftMock,
}));

vi.mock("../../../../api/category.api", () => ({
  getCategories: vi.fn(),
  recommendCategories: recommendCategoriesMock,
}));

vi.mock("../../../../hook/blog/useBlogEditorImages", () => ({
  useBlogEditorImages: () => ({
    editor: { document: [] },
    imageCounts: { embedded: 0, uploaded: 0 },
    getContent: getContentMock,
  }),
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

vi.mock("../../../../reducer/blogEditor.reducer", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("../../../../reducer/blogEditor.reducer")
    >();

  return {
    ...original,
    blogReducer: (
      state: Parameters<typeof original.blogReducer>[0],
      action: Parameters<typeof original.blogReducer>[1],
    ) => {
      reducerMock(state, action);
      return original.blogReducer(state, action);
    },
  };
});

import {
  BlogEditorProvider,
  useBlogEditorContext,
} from "../../../../context/BlogEditorContext";
import BlogEditorDetails from "../BlogEditorDetails";

const initialContent: ContentBlock[] = [
  { type: "paragraph", text: "Initial serialized content." },
];
const currentContent: ContentBlock[] = [
  { type: "paragraph", text: "The latest serialized editor content." },
];
const suggestion: CategoryRecommendation = {
  categoryId: "category-ai",
  name: "Applied AI",
  score: 0.824,
};
const ordinaryCategory: ICategory = {
  _id: "category-research",
  name: "Research",
};

const blog: BlogDetailProps = {
  _id: "blog-1",
  title: "Initial title",
  slug: "initial-title",
  authors: ["author-1"],
  userId: { username: "writer", avatar: "", slug: "writer" },
  categories: [],
  isDraft: true,
  isPrivate: false,
  content: initialContent,
  images: [],
  upVotes: 0,
  downVotes: 0,
  voteType: 0,
  totalCmts: 0,
  totalParentCmt: 0,
  createdAt: new Date("2025-01-01T00:00:00.000Z"),
  updatedAt: new Date("2025-01-01T00:00:00.000Z"),
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function EditorHarness() {
  const { blog: editorBlog, updateBlogField } = useBlogEditorContext();

  return (
    <>
      <label htmlFor="editor-title">Blog title</label>
      <input
        id="editor-title"
        value={editorBlog.title}
        onChange={(event) => updateBlogField("title", event.target.value)}
      />
      <BlogEditorDetails />
    </>
  );
}

let queryClient: QueryClient;

function renderEditor() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <BlogEditorProvider blog={blog}>{children}</BlogEditorProvider>
      </QueryClientProvider>
    );
  }

  return render(<EditorHarness />, { wrapper: Wrapper });
}

describe("BlogEditorDetails recommendation integration", () => {
  beforeEach(() => {
    localStorage.clear();
    getContentMock.mockReset();
    getContentMock.mockReturnValue(initialContent);
    recommendCategoriesMock.mockReset();
    recommendCategoriesMock.mockResolvedValue([]);
    reducerMock.mockClear();
    saveDraftMock.mockReset();
    saveDraftMock.mockResolvedValue(undefined);
    useCategoriesMock.mockReset();
    useCategoriesMock.mockImplementation((search = "") => ({
      data: {
        pages: [
          {
            data: [ordinaryCategory].filter((category) =>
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

  afterEach(() => {
    queryClient.clear();
    vi.useRealTimers();
  });

  it("uses the current title and serialized content when Suggest Categories is clicked", async () => {
    const user = userEvent.setup();
    renderEditor();

    const titleInput = screen.getByRole("textbox", { name: "Blog title" });
    await user.clear(titleInput);
    await user.type(titleInput, "Title at request time");
    getContentMock.mockClear();
    getContentMock.mockReturnValue(currentContent);
    reducerMock.mockClear();
    recommendCategoriesMock.mockResolvedValueOnce([suggestion]);

    await user.click(
      screen.getByRole("button", { name: "Suggest Categories" }),
    );

    await screen.findByText("Suggested Categories");
    expect(recommendCategoriesMock).toHaveBeenCalledTimes(1);
    expect(recommendCategoriesMock.mock.calls[0]?.[0]).toEqual({
      title: "Title at request time",
      content: currentContent,
    });
    expect(recommendCategoriesMock.mock.calls[0]?.[0].content).toBe(
      currentContent,
    );
    expect(recommendCategoriesMock.mock.calls[0]?.[0]).not.toHaveProperty(
      "blogId",
    );
    expect(getContentMock).toHaveBeenCalledTimes(1);
    expect(reducerMock).not.toHaveBeenCalled();
  });

  it("keeps pending and returned recommendations outside editor state and autosave", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const request = createDeferred<CategoryRecommendation[]>();
    recommendCategoriesMock.mockReturnValueOnce(request.promise);
    renderEditor();
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    reducerMock.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Suggest Categories" }));

    expect(
      await screen.findByText("Generating category suggestions..."),
    ).toBeInTheDocument();
    expect(recommendCategoriesMock).toHaveBeenCalledTimes(1);
    expect(reducerMock).not.toHaveBeenCalled();
    expect(setItemSpy).not.toHaveBeenCalled();

    await act(async () => {
      request.resolve([suggestion]);
      await request.promise;
    });

    expect(
      await screen.findByText("Suggested Categories"),
    ).toBeInTheDocument();
    expect(reducerMock).not.toHaveBeenCalled();
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(
      setTimeoutSpy.mock.calls.some(
        ([, delay]) => delay === 15_000 || delay === 60_000,
      ),
    ).toBe(false);
  });

  it("routes explicit category changes through editor persistence and autosave", async () => {
    vi.useFakeTimers();
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    renderEditor();

    fireEvent.click(screen.getByRole("checkbox", { name: "Research" }));

    expect(
      JSON.parse(localStorage.getItem("blog-editor:blog-1") ?? "{}").categories,
    ).toEqual([ordinaryCategory._id]);
    expect(setItemSpy).toHaveBeenCalled();
    expect(reducerMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        type: "SET_FIELD",
        field: "categories",
        value: [ordinaryCategory],
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock.mock.calls[0]?.[0]).toEqual({
      id: blog._id,
      title: blog.title,
      blogContent: initialContent,
      categories: [ordinaryCategory._id],
      isPrivate: blog.isPrivate,
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Research" }));
    expect(
      JSON.parse(localStorage.getItem("blog-editor:blog-1") ?? "{}").categories,
    ).toEqual([]);
    expect(
      screen.getByRole("checkbox", { name: "Research" }),
    ).not.toBeChecked();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(saveDraftMock).toHaveBeenCalledTimes(2);
    expect(saveDraftMock.mock.calls[1]?.[0].categories).toEqual([]);
  });
});
