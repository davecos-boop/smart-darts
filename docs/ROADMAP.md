# Development roadmap

## Milestone 1 – playable MVP (implemented)
- Interface and game engine.
- Perspective-calibrated photo-assisted scoring.
- Tap-to-score and manual verification.
- Local unique players, stats, archive, backup/restore.
- GitHub Pages and iPhone home-screen installation support.

## Milestone 2 – real iPhone validation
- Play a few matches and capture straight-on and angled photographs with permission.
- Use manually confirmed dart-tip locations as ground truth, including doubles, triples, bull, misses, overlapping darts and shadows.
- Verify manual photo scoring accuracy before enabling further automation.
- Evaluate empty-board differencing and replace with a trained keypoint model if necessary. Track exact segment accuracy, detection recall, false positives and uncertainty on held-out photos. Do not silently score a suggestion.
- Assess perspective calibration drift and implement board/wire recognition; keep manual calibration fallback.
- Add a zoom/crop review workflow, onboarding and optional board templates.
- Test PWA camera capture, Safari image handling, service worker updates and storage in the installed app on iOS.

## Milestone 3 – permanent player accounts and shared data
GitHub Pages is static, so persistent cross-device profiles need a backend. Suggested: Supabase or equivalent managed database.
- User sign-in and private groups/venues.
- Player UUID plus normalized unique handle within the chosen group.
- Database unique constraint on normalized handle to prevent collisions.
- Match, turn and dart records with stable UUIDs and timestamps; statistics calculated from actual match results.
- Row-level authorization: users may read/write matches only in their permitted group; no service-role key in the browser or repository.
- Local offline cache, append-only sync and deduplication by match UUID.
- Confirm hosting account, authentication model, scope of handle uniqueness, privacy policy and cost before connecting a live backend.

## Milestone 4 – extended stats
- Checkout attempts (requires flagging intentional attempts; do not infer them from hits).
- Trends by date and game, accuracy heatmap from consented coordinates, leaderboards and comparisons.
- Configurable rule variants, teams/sets, tiebreakers, accessibility, localization.
