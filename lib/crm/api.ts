/**
 * RTK Query slice for the ibl.ai CRM API (`/dm/api/crm/…`).
 *
 * Every request carries the signed-in user's DM session token
 * (`Authorization: Token <dm_token>`), exactly like the OS talks to the Data
 * Manager. The platform is inferred from the token — there is no
 * `?platform_key=` — and a switch signs in again, which reloads the app.
 */
import {
  createApi,
  fetchBaseQuery,
  type BaseQueryApi,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import config from "@/lib/iblai/config";
import { LOCAL_STORAGE_KEYS, redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { signInIfSessionEnded } from "@/lib/iblai/session-check";
import { readCurrentTenantKey, tenantKeyFromPath } from "@/lib/iblai/tenant";
import { staleWriteRefusal } from "@/lib/iblai/tenant-follow";
import { retryThrottled, throttleWaitMs } from "@/lib/iblai/throttle";
import { CRM_APP, SCOPE_MISSING, isOwnRecords } from "@/lib/crm/app";
import { detailOf } from "@/lib/crm/detail";
import { sampleSession, sampleVisitor } from "@/lib/recruit/sample/mode";
import { NOT_FOUND, sampleResponse } from "@/lib/recruit/sample/respond";
import messages from "@/messages/en.json";
import type {
  Activity,
  ActivityInput,
  ActivityListParams,
  CrmApiError,
  CrmMember,
  CrmOverview,
  CrmSearch,
  Deal,
  DealBoard,
  DealBoardParams,
  DealInput,
  DealListParams,
  LeadSource,
  LeadSourceInput,
  LeadSourceListParams,
  MemberListParams,
  Organization,
  OrganizationInput,
  OrganizationListParams,
  Paginated,
  Person,
  PersonInput,
  PersonInviteRequest,
  PersonInviteResponse,
  PersonListParams,
  PersonMergeRequest,
  PersonMergeResponse,
  Pipeline,
  PipelineInput,
  PipelineListParams,
  PipelineStage,
  PipelineStageInput,
  Tag,
  TagAttachResponse,
  TagInput,
  TagListParams,
  WebForm,
  WebFormInput,
  WebFormListParams,
  WebFormSubmission,
} from "@/lib/crm/types";
import { openHouseUpgrade } from "@/store/upgrade-reason";

export const CRM_TAG_TYPES = [
  "Person",
  "Organization",
  "Pipeline",
  "LeadSource",
  "Deal",
  "Activity",
  "Tag",
  "WebForm",
] as const;

type TagType = (typeof CRM_TAG_TYPES)[number];

const LIST = "LIST";

function listTags<T extends { id: string | number }>(type: TagType, results?: T[]) {
  return [{ type, id: LIST }, ...(results ?? []).map((r) => ({ type, id: r.id }))];
}

/** Strip undefined / empty params so the URL only carries real filters. */
function cleanParams<T extends object>(params?: T) {
  if (!params) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = v as string | number | boolean;
  }
  return out;
}

const fetchQuery = fetchBaseQuery({
  baseUrl: `${config.dmUrl()}/api/crm`,
  prepareHeaders: (headers) => {
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN)
        : null;
    if (token) headers.set("Authorization", `Token ${token}`);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return headers;
  },
});

/** Every CRM call, asked again while the platform throttles it. */
const rawBaseQuery: typeof fetchQuery = (args, api, extra) =>
  retryThrottled(
    () => fetchQuery(args, api, extra),
    ({ error, meta }) =>
      error?.status === 429
        ? throttleWaitMs(meta?.response?.headers.get("Retry-After"), detailOf(error.data))
        : undefined,
  );

type Extra = Parameters<typeof rawBaseQuery>[2];

const SCOPE_REFUSAL: FetchBaseQueryError = { status: "CUSTOM_ERROR", error: SCOPE_MISSING };

// Each platform's answer for this visit, in memory only: undefined once it echoes recruit's scope.
const scopeChecks = new Map<string, Promise<FetchBaseQueryError | undefined>>();

/** Asks the platform, once a visit and before anything else, whether it keeps recruit's records apart. */
function scopeRefusal(platform: string, api: BaseQueryApi, extra: Extra) {
  let check = scopeChecks.get(platform);
  if (!check) {
    check = (async () => {
      const { data, error } = await rawBaseQuery(
        { url: "/overview/", params: { app: CRM_APP } },
        api,
        extra,
      );
      // A failed ask is asked again; a refusal holds until a reload.
      const refused = (error?.data as { code?: unknown } | undefined)?.code;
      if (error && refused !== "app_scope_unavailable") scopeChecks.delete(platform);
      return error ?? (isOwnRecords("/overview/", data) ? undefined : SCOPE_REFUSAL);
    })();
    scopeChecks.set(platform, check);
  }
  return check;
}

/** Recruit's records only: `app` on every request, each once the platform has confirmed the scope. */
async function scopedQuery(request: FetchArgs, api: BaseQueryApi, extra: Extra, platform: string) {
  const refusal = await scopeRefusal(platform, api, extra);
  if (refusal) return { error: refusal };
  const result = await rawBaseQuery(
    { ...request, params: { ...request.params, app: CRM_APP } },
    api,
    extra,
  );
  if (result.error || isOwnRecords(request.url, result.data)) return result;
  scopeChecks.set(platform, Promise.resolve(SCOPE_REFUSAL));
  return { error: SCOPE_REFUSAL };
}

/** Normalize errors to `{ status, detail }` so the UI can show them where the user acted. */
const baseQuery: typeof rawBaseQuery = async (args, api, extra) => {
  const request = typeof args === "string" ? { url: args } : args;
  const pathname = typeof window !== "undefined" ? window.location.pathname : "";
  // The community platform runs on the sample: reads answer from it, a write opens the upgrade dialog.
  if (typeof window !== "undefined" && sampleSession(pathname)) {
    const data = sampleResponse(request.method ?? "GET", request.url, request.params, {
      now: new Date(),
      visitor: sampleVisitor(),
    });
    if (data !== undefined && data !== NOT_FOUND) return { data };
    if (data === undefined) openHouseUpgrade(api.dispatch);
    const error: CrmApiError = { status: data === NOT_FOUND ? 404 : "SAMPLE", detail: "" };
    return { error: error as unknown as FetchBaseQueryError };
  }
  // A tab left behind by a switch in another tab writes nothing (FR-S06).
  const stale = staleWriteRefusal(request.method, pathname);
  if (stale) return { error: stale as unknown as FetchBaseQueryError };
  const platform = tenantKeyFromPath(pathname) ?? readCurrentTenantKey();
  const result = await scopedQuery(request, api, extra, platform);
  if (!result.error) return result;
  const { status, data } = result.error;
  // Session expired: sign in again. The DM answers an ended session 403 too (auth-21).
  if (status === 401 && typeof window !== "undefined")
    redirectToAuthSpa(undefined, undefined, true);
  else if (status === 403 && typeof window !== "undefined") await signInIfSessionEnded();
  const detail =
    result.error.status === "CUSTOM_ERROR"
      ? result.error.error
      : status === "FETCH_ERROR"
        ? messages.crm.network
        : detailOf(data);
  const normalized: CrmApiError = { status, detail, data };
  return { error: normalized as unknown as FetchBaseQueryError };
};

export const crmApi = createApi({
  reducerPath: "crmApi",
  baseQuery,
  tagTypes: CRM_TAG_TYPES,
  keepUnusedDataFor: 60,
  endpoints: (builder) => ({
    // ------------------------------------------------------------- Persons
    listPersons: builder.query<Paginated<Person>, PersonListParams | void>({
      query: (params) => ({ url: "/persons/", params: cleanParams(params ?? undefined) }),
      providesTags: (res) => listTags("Person", res?.results),
    }),
    getPerson: builder.query<Person, string>({
      query: (id) => `/persons/${id}/`,
      providesTags: (_r, _e, id) => [{ type: "Person", id }],
    }),
    createPerson: builder.mutation<Person, PersonInput>({
      query: (body) => ({ url: "/persons/", method: "POST", body }),
      invalidatesTags: [{ type: "Person", id: LIST }],
    }),
    updatePerson: builder.mutation<Person, { id: string; body: PersonInput }>({
      query: ({ id, body }) => ({ url: `/persons/${id}/`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Person", id },
        { type: "Person", id: LIST },
      ],
    }),
    // A prospect's activities go with it.
    deletePerson: builder.mutation<void, string>({
      query: (id) => ({ url: `/persons/${id}/`, method: "DELETE" }),
      invalidatesTags: [
        { type: "Person", id: LIST },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    invitePerson: builder.mutation<
      PersonInviteResponse,
      { id: string; body?: PersonInviteRequest }
    >({
      query: ({ id, body }) => ({
        url: `/persons/${id}/invite/`,
        method: "POST",
        body: body ?? {},
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Person", id }],
    }),
    linkPersonUser: builder.mutation<Person, { id: string; user_id: number }>({
      query: ({ id, user_id }) => ({
        url: `/persons/${id}/link-user/`,
        method: "POST",
        body: { user_id },
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Person", id },
        { type: "Person", id: LIST },
      ],
    }),
    // The kept record gains the duplicates' tags; the duplicates turn inactive.
    mergePersons: builder.mutation<PersonMergeResponse, PersonMergeRequest>({
      query: (body) => ({ url: "/persons/merge/", method: "POST", body }),
      invalidatesTags: (_r, _e, { primary_id, duplicate_ids }) => [
        ...[primary_id, ...duplicate_ids].map((id) => ({ type: "Person" as const, id })),
        { type: "Person", id: LIST },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    attachPersonTag: builder.mutation<TagAttachResponse, { id: string; tag_id: number }>({
      query: ({ id, tag_id }) => ({
        url: `/persons/${id}/tags/`,
        method: "POST",
        body: { tag_id },
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Person", id },
        { type: "Person", id: LIST },
      ],
    }),
    detachPersonTag: builder.mutation<void, { id: string; tag_id: number }>({
      query: ({ id, tag_id }) => ({ url: `/persons/${id}/tags/${tag_id}/`, method: "DELETE" }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Person", id },
        { type: "Person", id: LIST },
      ],
    }),

    // ------------------------------------------------------- Organizations
    listOrganizations: builder.query<Paginated<Organization>, OrganizationListParams | void>({
      query: (params) => ({ url: "/organizations/", params: cleanParams(params ?? undefined) }),
      providesTags: (res) => listTags("Organization", res?.results),
    }),
    getOrganization: builder.query<Organization, string>({
      query: (id) => `/organizations/${id}/`,
      providesTags: (_r, _e, id) => [{ type: "Organization", id }],
    }),
    createOrganization: builder.mutation<Organization, OrganizationInput>({
      query: (body) => ({ url: "/organizations/", method: "POST", body }),
      invalidatesTags: [{ type: "Organization", id: LIST }],
    }),
    updateOrganization: builder.mutation<Organization, { id: string; body: OrganizationInput }>({
      query: ({ id, body }) => ({ url: `/organizations/${id}/`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Organization", id },
        { type: "Organization", id: LIST },
      ],
    }),
    // Its prospects and applications lose the school; its own activities go, the rest lose it.
    deleteOrganization: builder.mutation<void, string>({
      query: (id) => ({ url: `/organizations/${id}/`, method: "DELETE" }),
      invalidatesTags: [
        { type: "Organization", id: LIST },
        { type: "Person", id: LIST },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    attachOrganizationTag: builder.mutation<TagAttachResponse, { id: string; tag_id: number }>({
      query: ({ id, tag_id }) => ({
        url: `/organizations/${id}/tags/`,
        method: "POST",
        body: { tag_id },
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Organization", id },
        { type: "Organization", id: LIST },
      ],
    }),
    detachOrganizationTag: builder.mutation<void, { id: string; tag_id: number }>({
      query: ({ id, tag_id }) => ({
        url: `/organizations/${id}/tags/${tag_id}/`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Organization", id },
        { type: "Organization", id: LIST },
      ],
    }),

    // ----------------------------------------------------------- Pipelines
    listPipelines: builder.query<Paginated<Pipeline>, PipelineListParams | void>({
      query: (params) => ({ url: "/pipelines/", params: cleanParams(params ?? undefined) }),
      providesTags: (res) => listTags("Pipeline", res?.results),
    }),
    getPipeline: builder.query<Pipeline, number>({
      query: (id) => `/pipelines/${id}/`,
      providesTags: (_r, _e, id) => [{ type: "Pipeline", id }],
    }),
    createPipeline: builder.mutation<Pipeline, PipelineInput>({
      query: (body) => ({ url: "/pipelines/", method: "POST", body }),
      invalidatesTags: [{ type: "Pipeline", id: LIST }],
    }),
    updatePipeline: builder.mutation<Pipeline, { id: number; body: PipelineInput }>({
      query: ({ id, body }) => ({ url: `/pipelines/${id}/`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Pipeline", id },
        { type: "Pipeline", id: LIST },
      ],
    }),
    deletePipeline: builder.mutation<void, number>({
      query: (id) => ({ url: `/pipelines/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Pipeline", id: LIST }],
    }),
    listStages: builder.query<Paginated<PipelineStage>, { pipeline: number; page_size?: number }>({
      query: ({ pipeline, ...params }) => ({
        url: `/pipelines/${pipeline}/stages/`,
        params: cleanParams({ page_size: 100, ...params }),
      }),
      providesTags: (_r, _e, { pipeline }) => [{ type: "Pipeline", id: pipeline }],
    }),
    createStage: builder.mutation<PipelineStage, { pipeline: number; body: PipelineStageInput }>({
      query: ({ pipeline, body }) => ({
        url: `/pipelines/${pipeline}/stages/`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { pipeline }) => [
        { type: "Pipeline", id: pipeline },
        { type: "Pipeline", id: LIST },
      ],
    }),
    updateStage: builder.mutation<
      PipelineStage,
      { pipeline: number; id: number; body: PipelineStageInput }
    >({
      query: ({ pipeline, id, body }) => ({
        url: `/pipelines/${pipeline}/stages/${id}/`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { pipeline }) => [
        { type: "Pipeline", id: pipeline },
        { type: "Pipeline", id: LIST },
      ],
    }),
    deleteStage: builder.mutation<void, { pipeline: number; id: number }>({
      query: ({ pipeline, id }) => ({
        url: `/pipelines/${pipeline}/stages/${id}/`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { pipeline }) => [
        { type: "Pipeline", id: pipeline },
        { type: "Pipeline", id: LIST },
      ],
    }),
    // Every stage's id in its new place, saved in one transaction: all of it or none.
    reorderStages: builder.mutation<Pipeline, { pipeline: number; order: number[] }>({
      query: ({ pipeline, order }) => ({
        url: `/pipelines/${pipeline}/stages/reorder/`,
        method: "POST",
        body: { order },
      }),
      invalidatesTags: (_r, _e, { pipeline }) => [
        { type: "Pipeline", id: pipeline },
        { type: "Pipeline", id: LIST },
      ],
    }),

    // -------------------------------------------------------- Lead sources
    listLeadSources: builder.query<Paginated<LeadSource>, LeadSourceListParams | void>({
      query: (params) => ({
        url: "/lead-sources/",
        params: cleanParams({ page_size: 100, ...params }),
      }),
      providesTags: (res) => listTags("LeadSource", res?.results),
    }),
    getLeadSource: builder.query<LeadSource, number>({
      query: (id) => `/lead-sources/${id}/`,
      providesTags: (_r, _e, id) => [{ type: "LeadSource", id }],
    }),
    createLeadSource: builder.mutation<LeadSource, LeadSourceInput>({
      query: (body) => ({ url: "/lead-sources/", method: "POST", body }),
      invalidatesTags: [{ type: "LeadSource", id: LIST }],
    }),
    updateLeadSource: builder.mutation<LeadSource, { id: number; body: LeadSourceInput }>({
      query: ({ id, body }) => ({ url: `/lead-sources/${id}/`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "LeadSource", id },
        { type: "LeadSource", id: LIST },
      ],
    }),
    deleteLeadSource: builder.mutation<void, number>({
      query: (id) => ({ url: `/lead-sources/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "LeadSource", id: LIST }],
    }),

    // --------------------------------------------------------------- Deals
    listDeals: builder.query<Paginated<Deal>, DealListParams | void>({
      query: (params) => ({ url: "/deals/", params: cleanParams(params ?? undefined) }),
      providesTags: (res) => listTags("Deal", res?.results),
    }),
    /** A funnel's board: per stage the platform's count, totals, `has_more` and newest deals. */
    dealBoard: builder.query<DealBoard, DealBoardParams>({
      query: (params) => ({ url: "/deals/board/", params: cleanParams(params) }),
      providesTags: (res, _e, { pipeline }) => [
        ...listTags(
          "Deal",
          res?.stages?.flatMap((s) => s.deals),
        ),
        { type: "Pipeline", id: pipeline ?? LIST },
      ],
    }),
    getDeal: builder.query<Deal, number>({
      query: (id) => `/deals/${id}/`,
      providesTags: (_r, _e, id) => [{ type: "Deal", id }],
    }),
    createDeal: builder.mutation<Deal, DealInput>({
      query: (body) => ({ url: "/deals/", method: "POST", body }),
      invalidatesTags: [
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    updateDeal: builder.mutation<Deal, { id: number; body: DealInput }>({
      query: ({ id, body }) => ({ url: `/deals/${id}/`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Deal", id },
        { type: "Deal", id: LIST },
      ],
    }),
    deleteDeal: builder.mutation<void, number>({
      query: (id) => ({ url: `/deals/${id}/`, method: "DELETE" }),
      invalidatesTags: [
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    moveDealStage: builder.mutation<Deal, { id: number; stage_id?: number; stage_code?: string }>({
      query: ({ id, ...body }) => ({ url: `/deals/${id}/move-stage/`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Deal", id },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    markDealWon: builder.mutation<Deal, { id: number; stage_code?: string }>({
      query: ({ id, ...body }) => ({ url: `/deals/${id}/won/`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Deal", id },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    markDealLost: builder.mutation<Deal, { id: number; lost_reason: string; stage_code?: string }>({
      query: ({ id, ...body }) => ({ url: `/deals/${id}/lost/`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Deal", id },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),
    attachDealTag: builder.mutation<TagAttachResponse, { id: number; tag_id: number }>({
      query: ({ id, tag_id }) => ({ url: `/deals/${id}/tags/`, method: "POST", body: { tag_id } }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Deal", id },
        { type: "Deal", id: LIST },
      ],
    }),
    detachDealTag: builder.mutation<void, { id: number; tag_id: number }>({
      query: ({ id, tag_id }) => ({ url: `/deals/${id}/tags/${tag_id}/`, method: "DELETE" }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Deal", id },
        { type: "Deal", id: LIST },
      ],
    }),

    // ---------------------------------------------------------- Activities
    listActivities: builder.query<Paginated<Activity>, ActivityListParams | void>({
      query: (params) => ({ url: "/activities/", params: cleanParams(params ?? undefined) }),
      providesTags: (res) => listTags("Activity", res?.results),
    }),
    getActivity: builder.query<Activity, number>({
      query: (id) => `/activities/${id}/`,
      providesTags: (_r, _e, id) => [{ type: "Activity", id }],
    }),
    createActivity: builder.mutation<Activity, ActivityInput>({
      query: (body) => ({ url: "/activities/", method: "POST", body }),
      invalidatesTags: [{ type: "Activity", id: LIST }],
    }),
    updateActivity: builder.mutation<Activity, { id: number; body: ActivityInput }>({
      query: ({ id, body }) => ({ url: `/activities/${id}/`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Activity", id },
        { type: "Activity", id: LIST },
      ],
    }),
    deleteActivity: builder.mutation<void, number>({
      query: (id) => ({ url: `/activities/${id}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "Activity", id: LIST }],
    }),
    markActivityDone: builder.mutation<Activity, number>({
      query: (id) => ({ url: `/activities/${id}/done/`, method: "POST", body: {} }),
      invalidatesTags: (_r, _e, id) => [
        { type: "Activity", id },
        { type: "Activity", id: LIST },
      ],
    }),

    // ---------------------------------------------------------------- Tags
    listTags: builder.query<Paginated<Tag>, TagListParams | void>({
      query: (params) => ({
        url: "/tags/",
        params: cleanParams({ page_size: 100, ...params }),
      }),
      providesTags: (res) => listTags("Tag", res?.results),
    }),
    createTag: builder.mutation<Tag, TagInput>({
      query: (body) => ({ url: "/tags/", method: "POST", body }),
      invalidatesTags: [{ type: "Tag", id: LIST }],
    }),
    // A tag's chip shows on every record that holds it, lists and records alike.
    updateTag: builder.mutation<Tag, { id: number; body: TagInput }>({
      query: ({ id, body }) => ({ url: `/tags/${id}/`, method: "PATCH", body }),
      invalidatesTags: ["Tag", "Person", "Organization", "Deal"],
    }),
    deleteTag: builder.mutation<void, number>({
      query: (id) => ({ url: `/tags/${id}/`, method: "DELETE" }),
      invalidatesTags: ["Tag", "Person", "Organization", "Deal"],
    }),

    // ------------------------------------------------- Metadata, search, overview
    /** RFC 7386 merge into one record's `metadata`: `null` removes a key. */
    patchMetadata: builder.mutation<
      unknown,
      {
        kind: "persons" | "organizations" | "deals";
        id: string | number;
        patch: Record<string, unknown>;
      }
    >({
      query: ({ kind, id, patch }) => ({
        url: `/${kind}/${id}/metadata/`,
        method: "PATCH",
        body: patch,
      }),
      invalidatesTags: (_r, _e, { kind, id }) => {
        const type = ({ persons: "Person", organizations: "Organization", deals: "Deal" } as const)[
          kind
        ];
        return [
          { type, id },
          { type, id: LIST },
        ];
      },
    }),
    search: builder.query<CrmSearch, { q: string; limit?: number }>({
      query: (params) => ({ url: "/search/", params: cleanParams(params) }),
      providesTags: [
        { type: "Person", id: LIST },
        { type: "Organization", id: LIST },
        { type: "Deal", id: LIST },
      ],
    }),
    getOverview: builder.query<CrmOverview, { pipeline?: number } | void>({
      query: (params) => ({ url: "/overview/", params: cleanParams(params ?? undefined) }),
      providesTags: [
        { type: "Person", id: LIST },
        { type: "Organization", id: LIST },
        { type: "Deal", id: LIST },
        { type: "Activity", id: LIST },
      ],
    }),

    // ------------------------------------------------------------- Members
    /** One page of the platform's members matching `query` (counselor pickers search, never walk). */
    listMembers: builder.query<Paginated<CrmMember>, MemberListParams | void>({
      query: (params) => ({ url: "/members/", params: cleanParams(params ?? undefined) }),
    }),

    // ----------------------------------------------------------- Web forms
    listWebForms: builder.query<Paginated<WebForm>, WebFormListParams | void>({
      query: (params) => ({ url: "/web-forms/", params: cleanParams(params ?? undefined) }),
      providesTags: (res) => [
        { type: "WebForm", id: LIST },
        ...(res?.results ?? []).map((f) => ({ type: "WebForm" as const, id: f.slug })),
      ],
    }),
    getWebForm: builder.query<WebForm, string>({
      query: (slug) => `/web-forms/${encodeURIComponent(slug)}/`,
      providesTags: (_r, _e, slug) => [{ type: "WebForm", id: slug }],
    }),
    createWebForm: builder.mutation<WebForm, WebFormInput>({
      query: (body) => ({ url: "/web-forms/", method: "POST", body }),
      invalidatesTags: [{ type: "WebForm", id: LIST }],
    }),
    updateWebForm: builder.mutation<WebForm, { slug: string; body: WebFormInput }>({
      query: ({ slug, body }) => ({
        url: `/web-forms/${encodeURIComponent(slug)}/`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { slug }) => [
        { type: "WebForm", id: slug },
        { type: "WebForm", id: LIST },
      ],
    }),
    deleteWebForm: builder.mutation<void, string>({
      query: (slug) => ({ url: `/web-forms/${encodeURIComponent(slug)}/`, method: "DELETE" }),
      invalidatesTags: [{ type: "WebForm", id: LIST }],
    }),
    listWebFormSubmissions: builder.query<
      Paginated<WebFormSubmission>,
      { slug: string; page?: number; page_size?: number }
    >({
      query: ({ slug, ...params }) => ({
        url: `/web-forms/${encodeURIComponent(slug)}/submissions/`,
        params: cleanParams(params),
      }),
    }),
  }),
});

export const {
  useListPersonsQuery,
  useLazyListPersonsQuery,
  useGetPersonQuery,
  useCreatePersonMutation,
  useUpdatePersonMutation,
  useDeletePersonMutation,
  useInvitePersonMutation,
  useLinkPersonUserMutation,
  useMergePersonsMutation,
  useAttachPersonTagMutation,
  useDetachPersonTagMutation,
  useListOrganizationsQuery,
  useLazyListOrganizationsQuery,
  useGetOrganizationQuery,
  useCreateOrganizationMutation,
  useUpdateOrganizationMutation,
  useDeleteOrganizationMutation,
  useAttachOrganizationTagMutation,
  useDetachOrganizationTagMutation,
  useListPipelinesQuery,
  useLazyListPipelinesQuery,
  useGetPipelineQuery,
  useCreatePipelineMutation,
  useUpdatePipelineMutation,
  useDeletePipelineMutation,
  useListStagesQuery,
  useCreateStageMutation,
  useUpdateStageMutation,
  useDeleteStageMutation,
  useReorderStagesMutation,
  useListLeadSourcesQuery,
  useLazyListLeadSourcesQuery,
  useGetLeadSourceQuery,
  useCreateLeadSourceMutation,
  useUpdateLeadSourceMutation,
  useDeleteLeadSourceMutation,
  useListDealsQuery,
  useLazyListDealsQuery,
  useDealBoardQuery,
  useGetDealQuery,
  useCreateDealMutation,
  useUpdateDealMutation,
  useDeleteDealMutation,
  useMoveDealStageMutation,
  useMarkDealWonMutation,
  useMarkDealLostMutation,
  useAttachDealTagMutation,
  useDetachDealTagMutation,
  useListActivitiesQuery,
  useGetActivityQuery,
  useCreateActivityMutation,
  useUpdateActivityMutation,
  useDeleteActivityMutation,
  useMarkActivityDoneMutation,
  useListTagsQuery,
  useLazyListTagsQuery,
  useCreateTagMutation,
  useUpdateTagMutation,
  useDeleteTagMutation,
  usePatchMetadataMutation,
  useSearchQuery,
  useGetOverviewQuery,
  useListMembersQuery,
  useListWebFormsQuery,
  useLazyListWebFormsQuery,
  useGetWebFormQuery,
  useCreateWebFormMutation,
  useUpdateWebFormMutation,
  useDeleteWebFormMutation,
  useListWebFormSubmissionsQuery,
} = crmApi;

/** The platform's words for a failure, else `fallback`. */
export function errorMessage(err: unknown, fallback: string = messages.crm.failed): string {
  if (!err || typeof err !== "object") return fallback;
  const e = err as { detail?: unknown; error?: unknown; message?: unknown };
  const text = [e.detail, e.error, e.message].find((v) => typeof v === "string" && v);
  return typeof text === "string" ? text : fallback;
}

export function errorStatus(err: unknown): number | string | undefined {
  if (!err || typeof err !== "object") return undefined;
  return (err as Partial<CrmApiError>).status;
}
