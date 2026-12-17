import { test } from "@playwright/test";
import { ACCOUNTS, SIGN_IN_TIME, sessionOf, type Account } from "./fixtures/sign-in";

// pnpm e2e:sign-in [-g <account>]: the accounts signed in ahead of a run, one at a time; an account
// whose kept session lasts a run is left as it is.
for (const account of Object.keys(ACCOUNTS) as Account[])
  test(`sign ${account} in`, async ({ browser }) => {
    test.setTimeout(SIGN_IN_TIME);
    await sessionOf(browser, account);
  });
