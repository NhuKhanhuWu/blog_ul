/** @format */

import type { PropsWithChildren } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CategoryRecommendation,
  CategoryRecommendationRequest,
} from "../../../types/category-recommendation.type";

const { recommendCategoriesMock } = vi.hoisted(() => ({
  recommendCategoriesMock: vi.fn(),
}));

vi.mock("../../../api/category.api", () => ({
  recommendCategories: recommendCategoriesMock,
}));

import { useRecommendCategories } from "../useRecommendCategories";

const draft: CategoryRecommendationRequest = {
  title: "Draft title",
  content: [{ type: "paragraph", text: "Current draft content." }],
};

const recommendations: CategoryRecommendation[] = [
  { categoryId: "category-1", name: "Technology", score: 0.78 },
];

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

let queryClient: QueryClient;

function createWrapper() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("useRecommendCategories", () => {
  beforeEach(() => {
    recommendCategoriesMock.mockReset();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it("starts with no recommendations or error and is not pending", () => {
    const { result } = renderHook(() => useRecommendCategories(), {
      wrapper: createWrapper(),
    });

    expect(result.current.recommendations).toBeUndefined();
    expect(result.current.error).toBeNull();
    expect(result.current.isPending).toBe(false);
  });

  it("passes the supplied draft unchanged and exposes successful recommendations", async () => {
    recommendCategoriesMock.mockResolvedValue(recommendations);
    const { result } = renderHook(() => useRecommendCategories(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.suggest(draft));

    await waitFor(() =>
      expect(result.current.recommendations).toEqual(recommendations),
    );
    expect(recommendCategoriesMock).toHaveBeenCalledTimes(1);
    expect(recommendCategoriesMock.mock.calls[0]?.[0]).toBe(draft);
    expect(result.current.error).toBeNull();
    expect(result.current.isPending).toBe(false);
  });

  it("exposes pending state and ignores duplicate requests until success", async () => {
    const firstRequest = createDeferred<CategoryRecommendation[]>();
    recommendCategoriesMock
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce(recommendations);
    const { result } = renderHook(() => useRecommendCategories(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.suggest(draft);
      result.current.suggest(draft);
    });

    await waitFor(() =>
      expect(recommendCategoriesMock).toHaveBeenCalledTimes(1),
    );
    expect(result.current.isPending).toBe(true);

    await act(async () => {
      firstRequest.resolve(recommendations);
      await firstRequest.promise;
    });
    await waitFor(() =>
      expect(result.current.recommendations).toEqual(recommendations),
    );

    act(() => result.current.suggest(draft));
    await waitFor(() =>
      expect(recommendCategoriesMock).toHaveBeenCalledTimes(2),
    );
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });

  it("exposes an empty recommendation list as a successful result", async () => {
    recommendCategoriesMock.mockResolvedValue([]);
    const { result } = renderHook(() => useRecommendCategories(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.suggest(draft));

    await waitFor(() => expect(result.current.recommendations).toEqual([]));
    expect(result.current.error).toBeNull();
  });

  it("exposes failures and releases the request guard so the user can retry", async () => {
    const error = new Error("Recommendation failed");
    recommendCategoriesMock
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(recommendations);
    const { result } = renderHook(() => useRecommendCategories(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.suggest(draft));

    await waitFor(() => expect(result.current.error).toBe(error));
    expect(result.current.isPending).toBe(false);

    act(() => result.current.suggest(draft));
    await waitFor(() =>
      expect(recommendCategoriesMock).toHaveBeenCalledTimes(2),
    );
    await waitFor(() =>
      expect(result.current.recommendations).toEqual(recommendations),
    );
    expect(result.current.error).toBeNull();
  });
});
