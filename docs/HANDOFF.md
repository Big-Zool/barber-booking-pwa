# Hand-off checklist

For the business owner and the person deploying the site. The full steps are in [DEPLOY.md](DEPLOY.md).

## Owner: before handing over

- [ ] **Repository:** public on GitHub, with the deployer added as a collaborator (**Settings → Collaborators**) if they will push changes. To only deploy, they can use the repository as it is.
- [ ] **Protect the live site:** the live site deploys from the `main` branch, so nothing should reach `main` without your approval. In **Settings → Rules → Rulesets → New branch ruleset**, target `main` and turn on **Restrict deletions**, **Block force pushes** and **Require a pull request before merging** with at least 1 approval. Add **Repository admin** to the bypass list so you can still merge your own changes. Other people can still copy the repository and suggest changes, but only changes you approve and merge go live. Cloudflare Pages builds branches of your repository, not other people's copies.
- [ ] **Accounts in the business's name:** create the Supabase organisation and the Cloudflare account yourself (or have them created under a business email) and invite the deployer as a member. Whoever owns these accounts controls the live site and the customer data.
- [ ] **Billing:** both services have free tiers that are enough to start. If you add a card, it should be the business's.

## Owner: give the deployer

| Item | Example | Used for |
| --- | --- | --- |
| The barber's email address | `barber@…` | The owner account (DEPLOY.md, Part 5) |
| Domain name, if any, and access to its DNS | `ambarber.com` | Custom domain (Part 8) |
| Studio address, phone, Instagram handle | | Dashboard settings (Part 6) |
| Barber name, short bio, portrait photo | | Home screen (Part 6) |
| Services with prices and durations, opening hours, home-visit travel fee | | Dashboard (Part 6) |
| Logo, if there is a final one | SVG preferred | Replaces the placeholder |
| An email address to send password-reset emails from, and its SMTP details | `no-reply@…` | Part 4, step 3 |

Do not send passwords or keys by chat or email. Invite the deployer to the accounts instead.

## Deployer: give back

- [ ] The live address (and the custom domain once connected).
- [ ] The smoke test in DEPLOY.md, Part 7, with each item marked as passed or failed.
- [ ] Confirmation that the barber can sign in and open `/admin`.
- [ ] Where the Turnstile widget and the SMTP sender live, so the owner can find them later.
- [ ] Confirmation that the test accounts were deleted.

## After launch

- Prices, services, hours and contact details: the barber changes them in the dashboard. No developer needed.
- Photos, logo and text in the app: a change in the repository, which Cloudflare redeploys automatically once it is merged into `main`.
- Backups: check what your Supabase plan includes under **Database → Backups**. The free tier offers little or none, so once real bookings come in, consider the paid tier or a regular export.
