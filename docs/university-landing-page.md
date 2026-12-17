# Make a landing page for a university

A landing page is a public page with an inquiry form. Every submission becomes a prospect in your CRM and, if you want, an application in one of your funnels. This guide builds a real one step by step: **[Fall 2027 Undergraduate Admissions at Knowledge University](https://recruit.iblai.me/p/searchcraft/fall-2027-undergraduate-admissions)**, live on recruit.iblai.me.

![The finished page](images/university-landing-page/11-public-top.jpg)

## Before you start

- Sign in as an admin of the platform and keep **Admin** on in the top bar. In User mode the editor is read-only.
- The platform needs a funnel for the applications. If **Applications** has none yet, press **Set up admissions** there first; otherwise creating the page fails with "routing: This Platform has no default pipeline."

## 1. Brand the public pages

Open **Settings → Branding** and fill in **Institution name**. Add a logo (an https URL), an accent color and an admissions contact email if you have them. The preview shows the band every public page starts with, and the chat uses it too. Press **Save branding**.

The name field may already hold the platform's own name: select all of it before you type, or the new name is added to the old one.

![Settings → Branding with the institution name](images/university-landing-page/01-branding.jpg)

## 2. Create the page

Open **Pages** and press **New landing page**.

- **Title**: what the browser tab and the page list show.
- **URL slug**: follows the title until you type your own; the dialog says if another page has it.
- **Program** and **Entry term**: optional; the example leaves the program empty and picks Fall 2027.
- **Funnel** and **Starting stage**: where each application starts; the default funnel is preselected.

Once Recruit is set up, **From a brief** can draft the whole page from your sources instead; you review it before anything is published.

Press **Create page**.

![The New landing page dialog](images/university-landing-page/02-new-landing-page.jpg)

The page opens in its editor as a draft, with the standard questions and copy. The live preview on the right follows every keystroke.

![The new draft in the editor](images/university-landing-page/03-draft-created.jpg)

## 3. Write the content

On the **Content** tab:

- **Headline** and **Subheadline**: the large title and the sentence under it.
- **Highlights**: one per line, shown as a checklist.
- **Paragraphs**: one paragraph per line, under the headline.
- **Hero image URL**: an https image you have the rights to; it shows under the copy and in link previews.
- **Button label**, **Thank-you title** and **Thank-you message**: the form's button and what a visitor sees after sending it.
- **Event**, for an open house or a visit day: the page shows the date and closes sign-ups on time. **Lessons** turn the page into a short taster course.

Keep the claims to what your school publishes. The example's copy:

- **Headline:** Find your place at Knowledge University
- **Subheadline:** Planning to start in Fall 2027? Tell us what you’d like to study, and an admissions counselor will send you program details, entry requirements and your next steps.
- **Highlights**, one per line:
  - A dedicated admissions counselor from inquiry to enrollment
  - Program details, entry requirements and application deadlines
  - Scholarship and financial-aid guidance for your situation
  - Invitations to campus tours, open days and virtual info sessions
- **Paragraphs**, one per line:
  1. Whether you’re finishing high school, returning to study or transferring from another college, our admissions team will help you choose the right program, put together a strong application and plan how to pay for your degree.
  2. Every applicant works with a counselor who answers questions by email, phone or text, from your first inquiry to your first day on campus.
- **Hero image URL:** [a CC0 photo of a university library](https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/University_Library_TUHH_interior_rotunda.jpg/1280px-University_Library_TUHH_interior_rotunda.jpg), 1280 px wide
- **Thank-you title:** Thank you — we’ll be in touch soon
- **Thank-you message:** An admissions counselor will contact you with program details and next steps for Fall 2027. Keep an eye on your inbox, and check your spam folder just in case.

![Content: headline, subheadline, highlights and paragraphs](images/university-landing-page/04-content-copy.jpg)

![Content: hero image and thank-you message](images/university-landing-page/05-content-hero-thank-you.jpg)

Press **Save**. The editor lists any problem above the tabs, and holds Save while the platform would refuse one.

![Page saved](images/university-landing-page/06-saved.jpg)

## 4. Review the form

The **Form** tab lists the questions in order. Each has a label, a type, where its answer is stored, an optional placeholder and a **Required** switch. An email and a name are required, so a prospect can be made. The standard questions already fit a university inquiry: name, email, mobile phone, current school, graduation year, program of interest, start term, a message and consent to texts.

The example only adds two placeholders: "e.g. Business, Computer Science, Nursing" for the program and "Questions about programs, scholarships or visiting campus" for the message. Press **Save** again.

![The Form tab](images/university-landing-page/07-form.jpg)

## 5. Choose where submissions go

On the **Routing** tab:

- **Open an application for each submission**: off, a submission makes the prospect and a note only.
- **Funnel** and **Starting stage**.
- **Default program**, used when the form has no program question, and **Default entry term**. Both show as chips on the page.
- **Source code**: recorded on each application, `landing-<slug>` by default.
- **Tags**: put on the prospect and the application.
- **Prospect stage** and the **Counselor who owns submissions**.

The example keeps the defaults: the Admissions funnel's first stage, Fall 2027, the tag "Web inquiry", the stage Inquiry and no counselor yet.

![The Routing tab](images/university-landing-page/08-routing.jpg)

## 6. Publish

Switch **Draft** to **Live** in the top bar. A published page needs a headline, an Email question and a Name or First name question; anything missing is named in a message and the page stays a draft. Switch back to Draft at any time to take the page down.

![Page is live](images/university-landing-page/09-live.jpg)

## 7. Share it

The **Share** tab holds the public link, `https://recruit.iblai.me/p/<platform>/<slug>`. Add `?utm_source=…&utm_campaign=…` to see where inquiries come from: a link behind a QR code on a college-fair flyer can say so. **Embed on your website** gives an iframe for the school's own site, and **Submissions** counts what has come in.

![The Share tab](images/university-landing-page/10-share.jpg)

## 8. Check the public page

Press **Open** to see what visitors see: the institution's band, the copy, the chat with Recruit once it is set up, the hero image, the highlights, the term, the form and the footer.

![The public page: chat and hero image](images/university-landing-page/12-public-chat-hero.jpg)

![The public page: highlights, form and footer](images/university-landing-page/13-public-bottom.jpg)

Back in **Pages**, the list shows each page's funnel, submissions and whether it is live.

![The Pages list](images/university-landing-page/14-pages-list.jpg)
