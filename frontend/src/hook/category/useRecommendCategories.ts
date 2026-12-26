/** @format */

import { useCallback, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { recommendCategories } from "../../api/category.api";
import {
  CategoryRecommendation,
  CategoryRecommendationRequest,
} from "../../types/category-recommendation.type";

export function useRecommendCategories() {
  const requestInFlight = useRef(false);
  const {
    data: recommendations,
    error,
    isPending,
    mutate,
  } = useMutation<
    CategoryRecommendation[],
    Error,
    CategoryRecommendationRequest
  >({
    mutationFn: recommendCategories,
    meta: { disableToast: true },
  });

  const suggest = useCallback(
    (draft: CategoryRecommendationRequest) => {
      if (requestInFlight.current) return;

      requestInFlight.current = true;
      mutate(draft, {
        onSettled: () => {
          requestInFlight.current = false;
        },
      });
    },
    [mutate],
  );

  return {
    recommendations,
    error,
    isPending,
    suggest,
  };
}
