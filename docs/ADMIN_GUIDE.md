# Admin guide: managing who can edit CST sessions

This guide is for GWEP admins (Max Zubatsky and Marla Berg-Weger). It explains how to give people access to the content editor, and how to take it away. For editing itself, see the [staff guide](STAFF_GUIDE.md).

Checked against the content editor version 0.273.1 and its sign-in service, Sveltia CMS Additions 1.0.2.

**Where to start:** open the CST site, choose **GWEP staff: sign in to edit content** at the bottom of the home page, and sign in. On staging, that is <https://gwep-cst.gwepcst.workers.dev/>. Then choose **Administration**, the last of the four buttons at the top left (the gear). The **Users** list shows everyone, with their role, status and last sign-in. Each person's actions are behind the **⋮** button at the end of their row.

![The Users list in Administration: columns Username, Name, Role, Sign-In, Status and Last Sign-In, with an Add User button at the top right. Only test accounts are shown in this picture.](images/guides/admin-01-users.png)

Contents:

1. [The three roles](#1-the-three-roles)
2. [Add a person](#2-add-a-person)
3. [Change someone's role](#3-change-someones-role)
4. [Reset a password](#4-reset-a-password)
5. [Sign someone out everywhere](#5-sign-someone-out-everywhere)
6. [Disable someone](#6-disable-someone)
7. [When someone leaves](#7-when-someone-leaves)
8. [The setup code](#8-the-setup-code)
9. [What to leave alone](#9-what-to-leave-alone)
10. [Who to contact](#10-who-to-contact)

## 1. The three roles

| Role | Can do |
|---|---|
| **Editor** | Change and publish session content. Most staff need this. |
| **Viewer** | Read content in the editor, but change nothing. |
| **Admin** | Everything an editor can do, plus this Administration area. |

Give each person the smallest role they need. Keep at least two admins, so one can help if the other is away.

## 2. Add a person

1. In **Users**, choose **Add User**.
2. Fill in, in the window that opens:
   - **Name:** first name and "(GWEP)", for example "Max (GWEP)". This name is shown publicly next to every change the person publishes, so never use an email address or a full name the person does not want public.
   - **Username:** 3 to 30 lower-case letters, digits, dots, hyphens or underscores, for example `jordan.lee`. It cannot be changed later.
   - **Email:** leave it empty.
   - **GitHub username:** leave it empty. Staff sign in with a password, not GitHub.
   - **Role:** usually **Editor**. See [The three roles](#1-the-three-roles).

   ![The Add User form with Name, Username, an empty Email, an empty GitHub username, and Role set to Editor.](images/guides/admin-02-add-user.png)

3. Choose **Add**.
4. The editor shows a **Temporary Password**, once only. Give the username and the temporary password to the person **in person or by phone**. Do not use **Email to**, email, chat or a shared document.

   ![The Temporary Password window, with the username and password, each with a copy button, and an OK button. The password is hidden in this picture.](images/guides/admin-03-temporary-password.png)

5. The person signs in and chooses their own password (see the [staff guide](STAFF_GUIDE.md#1-sign-in-for-the-first-time)). Until then, their status is **Waiting for first sign-in** or **Temporary password**.

## 3. Change someone's role

1. In **Users**, choose **⋮** at the end of the person's row, then **Edit User**.
2. Change **Role** and save.

The change works at once: if you lower someone's role, their editor loses the old access straight away, even if it is open.

## 4. Reset a password

Use this when someone forgot their password, or when a password may have been seen by someone else.

1. In **Users**, choose **⋮** at the end of the person's row, then **Reset Password**, and confirm.
2. The person is signed out everywhere. The editor shows a new **Temporary Password**, once only.
3. Give it to the person in person or by phone. They choose a new password when they sign in.

   ![The confirmation that asks whether to give the person a new temporary password.](images/guides/admin-04-reset-password.png)

## 5. Sign someone out everywhere

Use this when someone left the editor open on a shared or lost computer.

1. In **Users**, choose **⋮** at the end of the person's row, then **Sign Out Everywhere**, and confirm.
2. Every open editor of theirs stops working. Their password stays the same: they can sign in again.

If the computer may be in someone else's hands, also [reset the password](#4-reset-a-password).

## 6. Disable someone

Use this to stop someone's access at once.

1. In **Users**, choose **⋮** at the end of the person's row, then **Disable User**, and confirm.
2. Their status becomes **Disabled**. Anything they had open stops working, and they cannot sign in.

   ![The Users list with test accounts shown as Disabled.](images/guides/admin-05-disabled.png)

To give access back, choose **⋮** and then **Enable User**. You cannot disable your own account.

## 7. When someone leaves

On their last day:

1. [Disable](#6-disable-someone) their account. Do not delete it straight away: the list keeps a record of who had access.
2. If they had unpublished changes, open **Editorial Workflow** and publish or discard them (see the [staff guide](STAFF_GUIDE.md#6-save-wait-check-and-publish)).
3. If they were an admin, make sure at least two admins remain. Tell OSS if they ever held the setup code (see below).

You can choose **Delete User** later, once nobody needs the record. Deleting cannot be undone.

## 8. The setup code

The sign-in service has one master code, the **setup code**. It is only needed to repair the service or connect it to GitHub again. **You do not need it for anything in this guide**, and GWEP admins do not hold it.

- **Who holds it:** the OSS-SLU project maintainer.
- **How it is shared:** only when a repair needs it, in person or by phone, never by email, chat or a document.
- **How it is changed:** the maintainer changes it the same day it was shared with anyone, and whenever someone who knew it leaves. The steps are in the project README ("Staff sign-in", "One-time setup", step 6).
- If you think someone has seen it, tell the OSS-SLU project maintainer the same day.

## 9. What to leave alone

Administration also has **Sign-In**, **Domains**, **GitHub** and **Credentials** on the left. They connect the editor to the site and to GitHub. Do not change them; a wrong change can stop everyone from signing in. If one of them shows a warning, or a message such as "Sveltia CMS Additions … is available", tell the OSS-SLU project maintainer.

## 10. Who to contact

| What | Who |
|---|---|
| What a session should say or show; whether a change may be published | The GWEP CST program lead, currently Max Zubatsky |
| Staff accounts and roles | The GWEP admins (you) |
| Anything that is not content: sign-in problems you cannot fix here, Publish keeps failing, the setup code, the editor or site does not work | The OSS-SLU project maintainer, currently Mathew Shereni |

Never send a password or the setup code to anyone, and never put one in an email, a chat or a document.
