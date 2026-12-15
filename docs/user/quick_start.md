# Quick start

This page explains how to open AREA, create an account or sign in, and reach the dashboard. It covers the web client as it exists today; creating and editing workflows is still _(planned)_.

**Contents:**

- [Open AREA](#open-area)
- [Create an account](#create-an-account)
- [Sign in](#sign-in)
- [Use the dashboard](#use-the-dashboard)
- [Sign out](#sign-out)

---

## Open AREA

Start the stack by following [Setup](../technical/setup.md). When the web client is running, open <http://localhost:5173> in your browser. The home page redirects you to the dashboard. If you are not signed in, AREA redirects you to the sign-in page.

---

## Create an account

1. On the sign-in page, select **Create an account**.
2. Enter a username, an email address and a password, then select **Sign up**.
3. Open the confirmation email and use its link to confirm your address.
4. Return to the sign-in page and sign in with your username and password.

> **Note:** a new account cannot sign in until its email address is confirmed. During local development, confirmation emails are available in Mailpit at <http://127.0.0.1:8025> when it is running.

If Google sign-in has been configured by the administrator, you can select **Sign up with Google** instead. AREA returns you to the dashboard after Google confirms the sign-in.

---

## Sign in

1. Open <http://localhost:5173/signin>, or let AREA redirect you there.
2. Enter your username and password.
3. Select **Sign in**.

You can also select **Sign in with Google** when Google sign-in is available. A successful sign-in opens `/dashboard`.

---

## Use the dashboard

The dashboard is available at <http://localhost:5173/dashboard>. It is protected: only signed-in users can open it. The page currently contains the **Your workflows** section and will show your workflows when workflow management is implemented. _(planned)_

---

## Sign out

1. Select the profile button in the top-right corner of the dashboard.
2. Select **Log out**.

AREA ends your session and sends you back to the sign-in page when you next open a protected page.
