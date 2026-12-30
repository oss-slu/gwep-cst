# Staff guide: editing CST sessions

This guide is for GWEP staff who change the words, pictures and sounds in CST sessions. You do not need a developer, and you never need to open GitHub.

Checked against the content editor version 0.273.1.

**Where to start:** open the CST site and choose **GWEP staff: sign in to edit content** at the bottom of the home page. On staging, that is <https://gwep-cst.gwepcst.workers.dev/>.

**How a change goes live, in short:** you change a slide, choose **Save**, wait about 10 minutes while the site checks your change, then choose **Publish**. A few minutes later the change is on the site.

Contents:

1. [Sign in for the first time](#1-sign-in-for-the-first-time)
2. [Find a session and a slide](#2-find-a-session-and-a-slide)
3. [Change words](#3-change-words)
4. [Change a picture](#4-change-a-picture)
5. [Change a sound](#5-change-a-sound)
6. [Save, wait, check and publish](#6-save-wait-check-and-publish)
7. [Throw away a change you do not want](#7-throw-away-a-change-you-do-not-want)
8. [When Publish does not work](#8-when-publish-does-not-work)
9. [Forgot your password](#9-forgot-your-password)
10. [Who to contact](#10-who-to-contact)

## 1. Sign in for the first time

An admin gives you a username and a temporary password.

1. Open the CST site and choose **GWEP staff: sign in to edit content**.
2. Type your **Username** and **Password**, then choose **Sign In**. Ignore the **Use Admin Secret** button: it is only for repairs by OSS.

   ![The sign-in screen, with boxes for the username and the password and a Sign In button.](images/guides/staff-01-sign-in.png)

3. The editor asks you to **Choose a New Password**. Type a new password of at least 12 characters, then confirm.

   ![The Choose a New Password screen, which says you signed in with a temporary password and must choose a new one.](images/guides/staff-02-new-password.png)

4. You now see the list of sessions.

Keep your password to yourself. Never send it by email or chat, not even to OSS or GWEP admins: nobody who helps you needs it.

To change your password later, open the account menu (the round button at the top right) and choose **Change Password**. Your other devices are signed out.

To sign out, open the same menu and choose **Sign Out**. Always sign out on a shared computer.

## 2. Find a session and a slide

1. Choose **Sessions**, then the session, for example **Orientation**.

   ![The list of sessions, with Orientation selected.](images/guides/staff-03-sessions.png)

2. The session opens. At the top are its **Web address name**, **Session number** and **Session title**. You can read them but not change them: the developers set them so the home page and the session always match.
3. Below them is **Slides**, one item per slide, in the order the group sees them. Choose a slide to open it.

   ![A session open in the editor, with the locked session details at the top and the list of slides below.](images/guides/staff-04-slides.png)

Each slide has:

- a **Slide id**, a short name such as `landmark-1`. Keep it the same once the slide is published.
- a **Level**: **Every level** for a slide every group sees, such as the welcome, the calendar and the closing, or **Level 1: Basic**, **Level 2: Intermediate** or **Level 3: Advanced** for a slide that belongs to one level.
- **Facilitator notes**, shown to the facilitator only, never to the group.
- the slide's own words, pictures or sounds. Every box has a short help text under it.

Keep the slides in this order: the **Every level** slides that open the session, then the Level 1 slides, then Level 2, then Level 3, then the **Every level** slides that close it. If a slide is out of order, the checks stop **Publish** and say which slide to fix. On the site, a session with levels first asks which level to start with, then shows the opening slides, that level's slides and the closing slides. On every level slide, buttons go to the other levels.

## 3. Change words

1. Open the slide.
2. Choose the box, for example **Question**, **Heading** or **Answer**, and type.
3. Use short, plain sentences. The group reads them on a large screen.
4. Go to [Save, wait, check and publish](#6-save-wait-check-and-publish).

## 4. Change a picture

1. Open the slide. Under **Picture**, choose **Replace**, or **Upload** if the slide has no picture yet.
2. Pick a photo from your computer. JPEG, PNG, WebP and iPhone photos all work. The editor shrinks it and makes it ready for the web. A picture that is still larger than 2 MB after that is refused: choose a smaller photo.

   ![The Picture part of a slide: the photo with a Replace button, the Picture description box, and the Decorative picture switch.](images/guides/staff-05-picture.png)

3. Fill in **Picture description**. Describe the picture for someone who cannot see it, in one or two sentences. Say what matters for the slide. For example: "The Gateway Arch in St. Louis, a tall silver arch beside the river."
4. Switch on **Decorative picture** only if the picture adds nothing to the meaning of the slide. A decorative picture has no description.
5. Use only pictures GWEP has the right to use. Note where each one came from and send that to OSS.
6. Go to [Save, wait, check and publish](#6-save-wait-check-and-publish).

The editor refuses to save a picture without a description, unless it is marked decorative. It tells you which slide to fix.

## 5. Change a sound

Upload a sound as it is. You do not need to adjust its volume: the site makes every sound the same loudness, so no clip is much louder or quieter than the others. Each sound must:

- be an MP3, M4A or OGG file,
- be at most 5 MB and 1 minute long,
- have sound in it (not be silent).

A sound that breaks a rule stops Publish, and the message says which slide to fix (see [When Publish does not work](#8-when-publish-does-not-work)).

1. Open the slide. Under **Sounds**, open the sound. Under **Sound file**, choose **Replace File**, or **Upload** for a new sound.
2. Fill in **Sound description**. Say in words what the sound is, for people who cannot hear it. For example: "A dog barking twice."
3. Go to [Save, wait, check and publish](#6-save-wait-check-and-publish).

## 6. Save, wait, check and publish

Publishing is in two steps on purpose: first the site checks your change, then you publish it.

1. When you are done, choose **Save** at the top right. Use plain **Save**, not **Save and Publish**: publishing straight away fails, because the checks have not run yet.

   ![The editor after a change: the Save button at the top right has turned blue.](images/guides/staff-06-save.png)

2. The editor says your changes have been saved as a draft and asks whether to **Send for Review**. Choose **Send for Review**.

   ![The Send for Review question, with the buttons Send for Review and Later.](images/guides/staff-07-send-for-review.png)

3. Open the **Status** menu at the top and choose **Ready**. The blue **Publish** button appears at the top right. (If you chose **Later** in step 2, do the same: **Status**, then **Ready**.)
4. **Wait about 10 minutes.** The site now checks your change: the words, the pictures and sounds, and that every slide still works. You can close the editor while you wait; your saved change stays there.
5. Check what you wrote. The editor's preview shows your words, but not the finished slide. Read every box you changed once more.
6. Open the session again. At the top it shows **Status: Ready**. Choose **Publish** at the top right. A window titled **Publish Entry** asks whether you are sure; choose **Publish** in it.

   **Publish puts your change on the site straight away** once the checks have passed. The Publish button sits right next to the Status menu, so choose it only when you mean to publish.

7. The editor says **Entry published.** A few minutes later the change is on the site. Open the session on the site and look at the slide you changed.

If you change your mind before publishing, see [Throw away a change you do not want](#7-throw-away-a-change-you-do-not-want). If you find a mistake after publishing, change the slide again and publish again.

To see all changes that are saved but not yet published, choose **Editorial Workflow** in the editor's menu.

## 7. Throw away a change you do not want

1. Open the session with the change.
2. Choose the **⋮** button next to **Publish** at the top right, then **Discard**.

   ![The ⋮ menu open next to the Publish button, with Discard at the top.](images/guides/staff-09-discard-menu.png)

3. The editor asks whether to discard the changes. Choose **Discard**.

   ![The Discard Changes question, which says discarding restores the published version, with Discard and Cancel buttons.](images/guides/staff-09-discard-confirm.png)

4. The editor puts back the published version. Nothing on the site changes.

Leave the other choices in that menu alone, such as **Edit Slug**, **Restore Default** and **Clear All**.

## 8. When Publish does not work

**"Couldn't publish the entry. Please try again."**

This almost always means the checks are not finished yet.

1. Wait 5 more minutes, then choose **Publish** again.
2. If it still does not work 15 minutes after you saved, open the page **Why can't I publish?** in the same browser, where you are signed in to the editor: <https://gwep-cst.gwepcst.workers.dev/admin/publishing-help/>. It lists each change you saved that is not published yet, and says what to do. For example:
   - "The site is checking this change." Wait, then choose **Check again**.
   - "Publish is blocked. Fix the following…", with one line per problem, such as "Slide 6 (sounds): the sound is longer than 1 minute. Use a shorter clip and upload it again." Fix each one in the editor, choose **Save**, wait about 10 minutes, then choose **Check again** on the page.
   - "This is not caused by your change. Try again later or contact OSS." Nothing is wrong with what you did. Try again later.
   - "All checks passed." Go back to the editor and choose **Publish**.
3. If the page does not help, contact OSS (see [Who to contact](#10-who-to-contact)). Say which session you changed and when you saved. Your saved change stays in the editor until it is fixed.

**"The entry has errors. Please correct them before publishing it."**

A box is filled in wrongly. The editor marks the box in red with what to fix. Fix it, choose **Save**, and wait again.

**"This account is disabled. Ask your admin for help."**

Ask a GWEP admin to turn your account back on.

## 9. Forgot your password

Nobody can look up your password, not even an admin.

1. Ask a GWEP admin to reset it.
2. The admin gives you a new temporary password, in person or by phone.
3. Sign in with it and choose a new password, as in [Sign in for the first time](#1-sign-in-for-the-first-time).

## 10. Who to contact

| What | Who |
|---|---|
| What a session should say or show; whether a change may be published | The GWEP CST program lead, currently Max Zubatsky |
| Your account: a new account, a reset password, a disabled account | A GWEP admin (see the [admin guide](ADMIN_GUIDE.md)) |
| Anything that is not content: Publish keeps failing, the editor or the site does not work, a sound that needs preparing | The OSS-SLU project maintainer, currently Mathew Shereni |

Never send a password to anyone, and never put one in an email, a chat or a document.
