"use client";

/**
 * Every landing page of the platform, walked page by page to the end: the platform has no
 * published filter (spec Waiting), and FR-002 lets the browser count or filter only a whole list.
 * Admins only; the platform refuses anyone else.
 */
import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { crmApi } from "@/lib/crm/api";
import type { WebForm } from "@/lib/crm/types";

const EVERY_MINUTE = 60_000;

export function useEveryLandingPage({ skip = false, poll = false } = {}) {
  const dispatch = useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();
  const [state, setState] = useState<{ pages?: WebForm[]; error?: unknown }>({});
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!poll) return;
    const timer = setInterval(() => setTick((n) => n + 1), EVERY_MINUTE);
    return () => clearInterval(timer);
  }, [poll]);

  useEffect(() => {
    if (skip) return;
    let live = true;
    void (async () => {
      const pages: WebForm[] = [];
      for (let page = 1; ; page++) {
        const request = dispatch(
          crmApi.endpoints.listWebForms.initiate({ page, page_size: 100 }, { forceRefetch: true }),
        );
        const { data, error } = await request;
        request.unsubscribe();
        if (!data) return live && setState((s) => ({ ...s, error }));
        pages.push(...data.results);
        if (!data.next_page) break;
      }
      if (live) setState({ pages });
    })();
    return () => {
      live = false;
    };
  }, [skip, dispatch, tick]);

  return { ...state, isLoading: !skip && !state.pages && !state.error };
}
