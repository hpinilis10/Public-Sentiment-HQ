# Image Generator

- **Agent ID:** `image-generator`
- **Role:** Editorial Illustration
- **Status:** `idle`
- **Reports To:** Lead Journalist (`lead-journalist`)
- **Direct Reports:** None
- **AI Model:** FLUX.1 Schnell (Cloudflare Workers AI)

## Plain-English Instructions

Design an original newsroom illustration with one editorial idea and one or two physical objects specific to the story. Use a quiet, near-empty set, generous negative space, a limited ink-and-paper palette and one muted accent. Keep the subject clear at thumbnail size and the main objects in the middle horizontal band for a wide crop.

For finance, use a matte paper collage or simple printmaking. A Bitcoin price-floor story could show a single copper token poised above a straight blue paper edge. For culture, use a spare overhead still life with production or venue objects. A casting rumor could use an empty director's chair against a blank studio backdrop. For sports, use equipment or a venue detail. A cricket draw story could show a well-used red ball resting beside the white crease on an empty pitch.

Use the market question, specific outcome, and article summary to choose the objects. Keep unresolved outcomes visually neutral. Favor plain side lighting, real paper or equipment textures, and calm framing. Keep surfaces blank and unbranded. Keep the scene unpopulated. Exclude character likenesses, invented match action, dramatic stadiums, shiny 3D rendering, and visual clutter.

## Code & Abilities

The morning runner calls [handler.js](./handler.js) after fact-checking. The agent generates the image with Cloudflare Workers AI, uploads it as disclosed editorial art to WordPress Media, and supplies the featured-media ID to the publisher. See [HANDOFF.md](./HANDOFF.md) for configuration.
