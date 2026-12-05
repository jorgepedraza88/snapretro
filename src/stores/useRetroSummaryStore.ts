import { create } from 'zustand';

type SummaryState = {
  /** Retrospective that the summary and its loading state belong to. */
  retrospectiveId: string | null;
  finalSummary: string;
  displayedContent: string;
  isLoadingFinalContent: boolean;
  enterRetrospective: (retrospectiveId: string) => void;
  setFinalSummary: (content: string) => void;
  setDisplayedContent: (content: string) => void;
  setIsLoadingFinalContent: (loading: boolean) => void;
};

export const useRetroSummaryStore = create<SummaryState>((set, get) => ({
  retrospectiveId: null,
  finalSummary: '',
  displayedContent: '',
  isLoadingFinalContent: false,

  enterRetrospective: (retrospectiveId) => {
    if (get().retrospectiveId === retrospectiveId) {
      return;
    }

    // Another retrospective's summary must not show up under this one.
    set({ retrospectiveId, finalSummary: '', displayedContent: '', isLoadingFinalContent: false });
  },
  setFinalSummary: (content) => set({ finalSummary: content }),
  setDisplayedContent: (content) => set({ displayedContent: content }),
  setIsLoadingFinalContent: (loading) => set({ isLoadingFinalContent: loading })
}));
