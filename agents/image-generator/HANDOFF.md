# Image Generator Handoff

- Reports to Lead Journalist, alongside the Market Scanner and Fact-Checker.
- Intake is the scanned market and the final reviewed article. It runs once after the revision loop for each article headed to WordPress.
- Returns a WordPress featured-media ID. The same market and scan date reuse an existing image on reruns.
- If generation or upload fails, the morning run logs the outcome and uses the publisher's existing category image.
- Images are uploaded with alt text and an AI-generated illustration label. The article also discloses generated featured art.
- Uses Cloudflare Workers AI's FLUX.1 Schnell model at four steps. Configure the repository Actions secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
- WordPress upload still uses the existing deployment credentials. Gemini Flash-Lite uses the existing `GEMINI_API_KEY` to write a story-specific brief and check the rendered image. The review supplies descriptive alt text. Unapproved images fall back to category art.
- The Cloudflare Free plan enforces a daily allowance. If a request fails, the publisher uses category art.
- Art direction favors one grounded object or setting, generous negative space, and a muted palette. The market subject takes precedence over figurative headline language. Shared examples stay out of the render prompt.
- The image-only GitHub Actions check generates samples for recent reported stories and uploads them as an Actions artifact. It does not call the WordPress publisher.
