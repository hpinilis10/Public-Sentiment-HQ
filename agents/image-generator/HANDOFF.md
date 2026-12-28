# Image Generator Handoff

- Reports to Lead Journalist, alongside the Market Scanner and Fact-Checker.
- Intake is the scanned market and the final reviewed article. It runs once after the revision loop for each article headed to WordPress.
- The same selection code runs in the morning workflow and the image-only check. It tries Wikimedia Commons file photos first using article-specific search terms, license metadata, minimum landscape dimensions, and a visual review. Look for wide photos with a recognizable setting and try a second article subject where appropriate. Commons requires no additional secret.
- Accepts CC0 and supported CC BY or CC BY-SA versions with traceable credits. File photos are labeled and credited in both WordPress Media and the article. When no suitable photo is available, the agent attempts an editorial illustration.
- Returns a WordPress featured-media ID. The same market and scan date reuse an existing image on reruns.
- Category default art is abolished: if a real photo cannot be pulled, the agent always uses an AI-generated illustration (falling back to the best rendered AI image if all 3 review retries are exhausted).
- The image review supplies alt text. Generated art is labeled as AI illustration in WordPress Media and in the article.
- Uses Cloudflare Workers AI's FLUX.2 Klein 4B model with a 1280 × 768 landscape canvas. Configure the repository Actions secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
- WordPress upload still uses the existing deployment credentials. Gemini Flash-Lite uses the existing `GEMINI_API_KEY` to write a story-specific brief and check the rendered image. The review supplies descriptive alt text.
- The Cloudflare Free plan enforces a daily allowance. If a request fails, no category default is used.
- Art direction pairs an identifiable subject with a graphic composition or conceptual device that communicates the article angle. Each composition uses one coherent medium: cut paper, ink and gouache, or a studio still life. The main idea must read at thumbnail size, with a quieter story-specific detail to reward a closer look. Every brief must quote a supporting detail from the article or summary. The review checks that the image conveys that detail without suggesting unsupported causes or completed outcomes. The market subject takes precedence over figurative headline language. Shared examples stay out of the render prompt.
- The image-only GitHub Actions check generates samples for recent reported stories and uploads them as an Actions artifact. It does not call the WordPress publisher.
- Illustration review sees the finished image and the article passage without the composition brief. Unclear props and unsupported-looking objects trigger a revision.

## Editorial feedback to carry forward

- The wide Adelaide Oval file photo was the user's strongest preference. It gives readers a real view of the exact setting. For named venues and people, look for authentic photos that show the subject in context.
- The user found the early drafts repetitive, even across unrelated articles. Keep story examples out of shared render prompts and ground each brief in the finished article.
- The cracked pitch implied a playing condition the article did not establish. The apparently floating black paperweight left readers guessing what it was and how it supported the coin. Reject unsupported conditions, invented causes, and unreadable props.
- The revised round was closer to the user's desired style. Treat that as directional feedback. Compare new examples against these lessons as more editorial feedback comes in.
- The morning JSON report records candidate decisions and reasons in `featuredImageReviews`. The sample artifact includes them in `reviews.json` and `failures.json`. Use those records to review patterns and update these notes when there is new editorial feedback.
- For product stories, the user also prefers genuine screenshots of the feature itself. Check the source and reuse license and label the credit as a product screenshot.
