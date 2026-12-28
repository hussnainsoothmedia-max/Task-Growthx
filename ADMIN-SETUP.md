# Admin panel (projects + blog): one-time setup

The admin panel lives at **https://hussnainahmad.com/admin/**. You log in with
GitHub, edit a project or a blog post, and
press **Publish**. That saves a commit to the `Task-Growthx` repo, GitHub Actions
rebuilds the site, and the new version is uploaded to Hostinger a few minutes later.

Three things need setting up once.

## 1. Create a GitHub OAuth App (for the login)

1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Fill in:
   - Application name: `Hussnain Ahmad admin`
   - Homepage URL: `https://hussnainahmad.com`
   - Authorization callback URL: `https://hussnainahmad.com/oauth/callback/`
     (keep the slash at the end)
3. Click **Register application**, then **Generate a new client secret**.
4. Keep the **Client ID** and **Client secret** for the next step. Don't paste the
   secret into chat, email or the repo.

## 2. Put the login keys on Hostinger

1. Open **Hostinger → Files → File Manager**.
2. Go to the folder **above** `public_html` (the one that contains `public_html`).
3. Create a file named `decap-oauth.php` with this content, using your own values:

   ```php
   <?php
   return [
     'client_id'     => 'PASTE CLIENT ID',
     'client_secret' => 'PASTE CLIENT SECRET',
   ];
   ```

Because it sits outside `public_html`, nobody can open it from the web, and it is
never part of the GitHub repo.

## 3. Turn on automatic deploys

1. In **Hostinger → Files → FTP Accounts**, note the FTP host, username and password.
2. In **GitHub → the Task-Growthx repo → Settings → Secrets and variables → Actions**:
   - Add three **secrets**: `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`
   - If your FTP account does not open straight into the website folder, add a
     **variable** `FTP_SERVER_DIR` with the folder path, e.g. `public_html/`
3. Push a change (or run **Actions → Build and deploy → Run workflow**) and check
   that the run goes green.

## Using the admin

### Projects

- **Edit a project:** Projects → pick one → change fields → Publish.
- **Add a project:** Projects → New Project. The URL comes from the title
  (e.g. "Website booking" becomes `/work/website-booking/`).
- **Order:** lower number first. The homepage shows the first six projects.
- **Homepage example:** the two sample cards beside the X-ray. Use sample data only.
  Put `*stars*` around the words the workflow reads, and `[[double brackets]]` around
  a personal detail that is hidden from the AI. Without an example, the homepage shows
  the short problem and solution instead. Five or six workflow steps look best.
- **Images:** upload a wide screenshot (about 1200 × 560). It is saved to
  `public/images/work/`.
- Changes show on the live site after the GitHub Action finishes (usually 2–4 minutes).

### Blog posts

- **Write a post:** Blog posts → New Blog post. Fill in title, summary and date,
  write the post, then Publish. The URL comes from the title
  (e.g. "WhatsApp booking for clinics" becomes `/blog/whatsapp-booking-for-clinics/`).
- **Sections:** use Heading 2 for each section. They become the "On this page" list.
- **Cover image:** 1200 × 630 px PNG or JPG. It is saved to `public/images/blog/` and
  is also the preview image when the post is shared on LinkedIn or WhatsApp.
  Without one, the post still works, just with no cover.
- **Hide a post:** switch on "Draft". It disappears from the site but stays saved.
- Newest date shows first on `/blog/`. New posts also go into the sitemap and llms.txt
  automatically.

## Who can log in

Only GitHub accounts with write access to the `Task-Growthx` repo can save
anything. Anyone else who logs in can't change the repo.
