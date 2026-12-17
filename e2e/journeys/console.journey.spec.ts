/**
 * Journey 21 — Console errors (US16): every page, as an admin and as a member, logs no console or
 * page error. The fixture fails a test on any error a page logs; this journey opens every page.
 */
import { test } from "../fixtures/test";
import { ADMIN_PAGES, APP_HOST, PAGES, home, landOnHome, visit } from "../fixtures/session";

const ERRORS = ["/error/400", "/error/403", "/error/404", "/error/500"];

test.describe("Journey 21: Console errors", () => {
  test("con-01: every page renders with no console error, as an admin and as a member", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(420_000);
    const org = await landOnHome(page);
    for (const path of [...PAGES, ...ADMIN_PAGES])
      await visit(page, `${APP_HOST}${home(org)}${path}`);
    for (const path of ERRORS) await visit(page, `${APP_HOST}${path}`);
    const member = await pageAs("member");
    const own = await landOnHome(member);
    for (const path of PAGES) await visit(member, `${APP_HOST}${home(own)}${path}`);
  });
});
