/** @format */

import type { PropsWithChildren } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ICategoriesResponse } from "../../../types/category.type";

const { getCategoriesMock } = vi.hoisted(() => ({
  getCategoriesMock: vi.fn(),
}));

vi.mock("../../../api/category.api", () => ({
  getCategories: getCategoriesMock,
}));

import { useCategories } from "../useCategories";

let queryClient: QueryClient;

function createWrapper() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

describe("useCategories", () => {
  beforeEach(() => {
    getCategoriesMock.mockReset();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it("fetches the first page and then the next page without skipping", async () => {
    const firstPage: ICategoriesResponse = {
      status: "success",
      totalResult: 30,
      hasNext: true,
      data: [],
    };
    const secondPage: ICategoriesResponse = {
      ...firstPage,
      hasNext: false,
    };
    getCategoriesMock
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage);

    const { result } = renderHook(() => useCategories(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(getCategoriesMock).toHaveBeenNthCalledWith(
        1,
        0,
        expect.anything(),
        undefined,
      );
      expect(result.current.data?.pages).toHaveLength(1);
    });

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => {
      expect(getCategoriesMock).toHaveBeenNthCalledWith(
        2,
        1,
        expect.anything(),
        undefined,
      );
      expect(result.current.data?.pages).toHaveLength(2);
    });
    expect(result.current.hasNextPage).toBe(false);
  });
});
