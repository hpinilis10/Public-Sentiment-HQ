# Image Generator Handoff

- Reports to Lead Journalist, alongside the Market Scanner and Fact-Checker.
- Intake is the scanned market and the final reviewed article. It runs once after the revision loop for each article headed to WordPress.
- Returns a WordPress featured-media ID. The same market and scan date reuse an existing image on reruns.
- If generation or upload fails, the morning run logs the outcome and uses the publisher's existing category image.
- Images are uploaded with alt text and an AI-generated illustration label. The article also discloses generated featured art.
- Uses the existing `GEMINI_API_KEY` and WordPress deployment credentials. The WordPress account needs permission to upload media and the Gemini project needs image model access.
- Default: `gemini-3.1-flash-image`. To override it, set the GitHub Actions repository variable `GEMINI_IMAGE_MODEL` to a compatible Gemini image model.
- Local tests should mock Gemini and WordPress fetches. A live morning run is the production smoke test after review and merge.
